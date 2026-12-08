#!/usr/bin/env python3
"""Set the newspaper's sensor thresholds from what the bins have recorded, leaning on the care guides.

    python3 tools/newsroom/thresholds.py [--days 14] [--site https://whs.makerlabkids.com]

Writes web/dash/news/thresholds.json. Run it again as more data comes in, or after the sensors are
calibrated; commit the file and deploy. Nothing else needs changing.

How a reading is sorted (web/dash/news/engine.js uses the cut points written here):
  extreme low < xlo <= low < lo <= normal <= hi < high <= xhi < extreme high
Each cut point is a blend of the red-wiggler care guide (GUIDE below) and the recorded data (the
5th, 20th, 80th and 95th percentile across every bin, glitches left out). The extreme cuts lean on
the guide (a bin is "extremely" anything only when the worms would mind); the high / low cuts lean
on the data, so that some bins are always the warm ones and some the cool ones, which is what makes
a paper worth reading. The engine also ranks each bin within its class for the superlatives.
"""
import argparse, json, os, sys, time, urllib.request

# Red wigglers (Eisenia fetida). Sources: university extension vermicomposting guides (Cornell,
# Oregon State, NC State): bedding 15-25 C best, slow below 10, in danger above 30; bedding moist as
# a wrung-out sponge (60-80 %); bin air humid. Pressure, surface distance: no worm opinion, the
# data decides (weather and how full the bin is).
GUIDE = {
  "air_t":   {"xlo": 10,  "lo": 15,  "hi": 27,  "xhi": 30},
  "soil_t":  {"xlo": 10,  "lo": 15,  "hi": 25,  "xhi": 30},
  "air_h":   {"xlo": 35,  "lo": 55,  "hi": 95,  "xhi": 99},
  "moist":   {"xlo": 25,  "lo": 45,  "hi": 88,  "xhi": 96},
  "air_p":   None,
  "surface": None,
  "light":   {"xlo": 0,   "lo": 5,   "hi": 60,  "xhi": 85},
  "sound":   {"xlo": 0,   "lo": 3,   "hi": 50,  "xhi": 80},
}
UNITS = {"air_t": "°C", "soil_t": "°C", "air_h": "%", "moist": "%", "air_p": "hPa", "surface": "mm", "light": "%", "sound": "%"}
# how much each cut leans on the guide (the rest on the data)
LEAN = {"extreme": 0.75, "band": 0.25}
# readings that are not readings (left out of the percentiles; the engine calls them glitches)
GLITCH = {
  "moist":   lambda v: v >= 99.95 or v <= 0.5,          # a probe off the board reads the rail
  "soil_t":  lambda v: v <= -50 or v >= 45 or v == 85,  # DS18B20: -127 lost, 85 power-on value
  "air_t":   lambda v: v <= -30 or v >= 55,
  "air_h":   lambda v: v < 0 or v > 100,
  "air_p":   lambda v: v < 850 or v > 1090,
  "surface": lambda v: v <= 0 or v >= 2000,
  "light":   lambda v: v < 0 or v > 100,
  "sound":   lambda v: v < 0 or v > 100,
}
KEYS = {"out_temp_c": "air_t", "in_temp_c": "air_t", "out_hum_pct": "air_h", "in_hum_pct": "air_h",
        "out_press_hpa": "air_p", "in_press_hpa": "air_p", "probe_temps_c_0": "soil_t", "probe_temps_c_1": "soil_t",
        "moist1_pct": "moist", "moist2_pct": "moist", "surface_mm": "surface", "light_pct": "light", "sound_pct": "sound"}


def get(site, path):
  req = urllib.request.Request(site + path, headers={"user-agent": "wormhole-newsroom"})
  return json.load(urllib.request.urlopen(req, timeout=25))


def pct(xs, p):
  xs = sorted(xs)
  i = (len(xs) - 1) * p / 100.0
  lo = int(i); hi = min(lo + 1, len(xs) - 1)
  return xs[lo] + (xs[hi] - xs[lo]) * (i - lo)


def main():
  ap = argparse.ArgumentParser()
  ap.add_argument("--days", type=int, default=14)
  ap.add_argument("--site", default="https://whs.makerlabkids.com")
  ap.add_argument("--from-file", help="recorded values (json {metric: [values]}) instead of the site")
  a = ap.parse_args()
  if a.from_file:
    vals = json.load(open(a.from_file))["vals"]
  else:
    vals, now = {}, int(time.time())
    for uid in get(a.site, "/api/bins"):
      try:
        h = get(a.site, "/api/history?uid=%s&from=%d&to=%d&step=5m" % (uid, now - a.days * 86400, now))
      except Exception as e:
        print("skip", uid, e, file=sys.stderr); continue
      for _, d in h.get("points", []):
        for k, m in KEYS.items():
          v = d.get(k)
          if isinstance(v, list) and len(v) >= 2: v = v[1]      # a 5-minute bucket: [min, avg, max, n]
          if isinstance(v, (int, float)): vals.setdefault(m, []).append(float(v))
  out = {"made": time.strftime("%Y-%m-%d %H:%M"), "lean": LEAN, "metrics": {}}
  for m, guide in GUIDE.items():
    xs = [v for v in vals.get(m, []) if not GLITCH[m](v)]
    data = {"n": len(xs)}
    if len(xs) >= 50:
      data.update(p5=round(pct(xs, 5), 2), p20=round(pct(xs, 20), 2), p50=round(pct(xs, 50), 2), p80=round(pct(xs, 80), 2), p95=round(pct(xs, 95), 2))
    cuts = None
    if "p5" in data and guide:
      b = lambda g, d, w: round(w * g + (1 - w) * d, 2)
      cuts = {"xlo": b(guide["xlo"], data["p5"], LEAN["extreme"]), "lo": b(guide["lo"], data["p20"], LEAN["band"]),
              "hi": b(guide["hi"], data["p80"], LEAN["band"]), "xhi": b(guide["xhi"], data["p95"], LEAN["extreme"])}
    elif "p5" in data:              # no guide: the data alone
      cuts = {"xlo": data["p5"], "lo": data["p20"], "hi": data["p80"], "xhi": data["p95"]}
    elif guide:                     # no data yet: the guide alone
      cuts = dict(guide)
    if cuts:                        # keep them in order
      cuts["lo"] = max(cuts["lo"], cuts["xlo"]); cuts["hi"] = max(cuts["hi"], cuts["lo"]); cuts["xhi"] = max(cuts["xhi"], cuts["hi"])
    out["metrics"][m] = {"unit": UNITS[m], "guide": guide, "data": data, "cuts": cuts}
  dest = os.path.join(os.path.dirname(__file__), "..", "..", "web", "dash", "news", "thresholds.json")
  with open(dest, "w") as f:
    json.dump(out, f, indent=1, ensure_ascii=False)
  for m, x in out["metrics"].items():
    print("%-8s n=%-6s cuts=%s" % (m, x["data"]["n"], x["cuts"]))


if __name__ == "__main__":
  main()
