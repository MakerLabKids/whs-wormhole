#!/usr/bin/env python3
"""Run the sensor jig (tools/jig/jig.py) on the USB Pico, keep every result,
and work out the batch trend.

    tools/jig/run.py                       hot-swap, both stations: works or not, then live
    tools/jig/run.py --targets 150,50      card test at known distances (for calibration)
    tools/jig/run.py --mode bath --bath-c 0 --minutes 5
                                           all temperature probes in ice water
    tools/jig/run.py --summary             summary of every saved result
    tools/jig/run.py --summary FILE...     summary of those files

Ctrl-C ends a run and prints the summary. Results are appended to
tools/jig/results/jig-DATE.jsonl, one JSON object per sensor.
"""
import argparse
import datetime
import glob
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
RESULTS = os.path.join(HERE, "results")


def configured(src, values):
  """jig.py with CONFIG constants replaced."""
  for name, value in values.items():
    src, n = re.subn(r"(?m)^%s = [^#\n]*" % name, lambda m: "%s = %r  " % (name, value), src, count=1)
    if n != 1:
      raise SystemExit("jig.py has no CONFIG line for %s" % name)
  return src


def fit_tof(rows):
  """Default distance calibration from the batch: true = raw * scale + offset
  (the form cal.json's "distance" entry uses). Units that FAILed are left out.
  Returns None with no usable rows."""
  per_target = {}
  lines = []
  for r in rows:
    if r.get("verdict") == "FAIL":
      continue
    pts = [(s["median"], s["target"]) for s in r.get("stats", []) if "err" in s]
    for raw, true in pts:
      per_target.setdefault(true, []).append(raw - true)
    if len(pts) >= 2:
      (r1, t1), (r2, t2) = pts[0], pts[-1]
      if r1 != r2:
        scale = (t1 - t2) / (r1 - r2)
        lines.append((scale, t1 - scale * r1))
  if not per_target:
    return None
  out = {"targets": {t: {"n": len(e), "median_err": statistics.median(e), "min": min(e), "max": max(e)}
                     for t, e in sorted(per_target.items())}}
  if lines:
    out["scale"] = round(statistics.median(s for s, _ in lines), 4)
    out["offset"] = round(statistics.median(o for _, o in lines), 1)
    out["units"] = len(lines)
  else:
    out["scale"] = 1.0
    out["offset"] = round(-statistics.median(e for errs in per_target.values() for e in errs), 1)
    out["units"] = sum(len(e) for e in per_target.values())
  # What the default leaves behind on each unit.
  left = [abs(raw * out["scale"] + out["offset"] - true)
          for r in rows if r.get("verdict") != "FAIL"
          for raw, true in [(s["median"], s["target"]) for s in r.get("stats", []) if "err" in s]]
  out["worst_left_mm"] = round(max(left), 1)
  return out


def summary(rows, out=sys.stdout):
  w = lambda s="": print(s, file=out)
  for kind, title in (("tof", "DISTANCE"), ("temp", "SOIL TEMPERATURE (hot-swap)"), ("bath", "SOIL TEMPERATURE (bath)")):
    mine = [r for r in rows if r.get("kind") == kind]
    if not mine:
      continue
    if kind != "tof":                       # a probe has an id: the last test of it counts
      last = {}
      for r in mine:
        last[r.get("rom") or "seq%s" % r.get("seq")] = r
      mine = list(last.values())
    counts = {v: sum(1 for r in mine if r.get("verdict") == v) for v in ("PASS", "WARN", "FAIL")}
    w()
    w("%s: %d tested, %d PASS, %d WARN, %d FAIL" % (title, len(mine), counts["PASS"], counts["WARN"], counts["FAIL"]))
    for r in mine:
      if r.get("verdict") != "PASS":
        who = r.get("rom") or "#%s" % r.get("seq")
        w("  %s %s: %s" % (r.get("verdict"), who, "; ".join(r.get("problems", [])) or "-"))
    if kind == "tof":
      fit = fit_tof(mine)
      if fit:
        for t, s in fit["targets"].items():
          w("  at %d mm: n=%d, median error %+.1f mm (from %+.1f to %+.1f)" % (t, s["n"], s["median_err"], s["min"], s["max"]))
        w("  default for every bin's cal.json (%d units):" % fit["units"])
        w('    "distance": {"scale": %s, "offset": %s}' % (fit["scale"], fit["offset"]))
        w("  with that default the worst unit is still %.1f mm off at a jig distance." % fit["worst_left_mm"])
    elif kind == "temp":
      d = [r["delta_c"] for r in mine if "delta_c" in r and r.get("verdict") != "FAIL"]
      if d:
        w("  vs the reference probe: median %+.2f C (from %+.2f to %+.2f), n=%d" % (statistics.median(d), min(d), max(d), len(d)))
      clones = sum(1 for r in mine if r.get("clone"))
      if clones:
        w("  %d of %d look like clone chips (they work; the +-0.5 C promise is Maxim's, not theirs)" % (clones, len(mine)))
    else:
      for r in sorted(mine, key=lambda r: r.get("offset_c", 0)):
        if "offset_c" in r:
          w("  %s  %+.2f C" % (r["rom"], r["offset_c"]))


def load(paths):
  rows = []
  for p in paths:
    with open(p) as f:
      for line in f:
        line = line.strip()
        if line:
          rows.append(json.loads(line))
  return rows


def find_port():
  if os.environ.get("PICO_PORT"):
    return os.environ["PICO_PORT"]
  ports = sorted(glob.glob("/dev/host/ttyACM*") + glob.glob("/dev/ttyACM*"))
  if not ports:
    raise SystemExit("no Pico on USB (looked for /dev/host/ttyACM* and /dev/ttyACM*); set PICO_PORT")
  return ports[0]


def main():
  ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
  ap.add_argument("--summary", nargs="*", metavar="FILE", help="print the summary of saved results and exit")
  ap.add_argument("--mode", choices=("swap", "bath"), default="swap")
  ap.add_argument("--targets", help="card distances in mm, e.g. 150,50 or 150")
  ap.add_argument("--bath-c", type=float, help="true bath temperature (0 for ice water)")
  ap.add_argument("--minutes", type=int, help="bath length")
  ap.add_argument("--xshut", type=int, help="GP number wired to the socket's XSHUT")
  ap.add_argument("--gpio1", type=int, help="GP number wired to the socket's GPIO1")
  a = ap.parse_args()

  if a.summary is not None:
    paths = a.summary or sorted(glob.glob(os.path.join(RESULTS, "*.jsonl")))
    if not paths:
      raise SystemExit("no results yet in %s" % RESULTS)
    return summary(load(paths))

  values = {"MODE": a.mode}
  if a.targets:
    values["TOF_TARGETS_MM"] = tuple(int(x) for x in a.targets.split(","))
  if a.bath_c is not None:
    values["BATH_C"] = a.bath_c
  if a.minutes:
    values["BATH_MINUTES"] = a.minutes
  if a.xshut is not None:
    values["TOF_XSHUT"] = a.xshut
  if a.gpio1 is not None:
    values["TOF_GPIO1"] = a.gpio1
  with open(os.path.join(HERE, "jig.py")) as f:
    src = configured(f.read(), values)

  mp = os.environ.get("MPREMOTE") or os.path.expanduser("~/venv-tools/bin/mpremote")
  if not os.path.exists(mp):
    mp = "mpremote"
  os.makedirs(RESULTS, exist_ok=True)
  log = os.path.join(RESULTS, "jig-%s.jsonl" % datetime.date.today().isoformat())
  rows = []
  with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as tmp:
    tmp.write(src)
  proc = subprocess.Popen([mp, "connect", find_port(), "mount", os.path.join(REPO, "lib"), "run", tmp.name],
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
  try:
    for line in proc.stdout:
      line = line.rstrip("\n")
      if line.startswith("ROW "):
        try:
          row = json.loads(line[4:])
        except ValueError:
          print(line)
          continue
        row["at"] = datetime.datetime.now().isoformat(timespec="seconds")
        rows.append(row)
        with open(log, "a") as f:
          f.write(json.dumps(row) + "\n")
      elif "mounted at" not in line:
        print(line, flush=True)
  except KeyboardInterrupt:
    pass
  finally:
    proc.terminate()
    os.unlink(tmp.name)
  if rows:
    print("\n==== this run (%d results, saved in %s) ====" % (len(rows), os.path.relpath(log, REPO)))
    summary(rows)
  else:
    print("\nno results this run")


if __name__ == "__main__":
  main()
