#!/usr/bin/env python3
"""Compile the Pico's library to bytecode (.mpy) for the boards:  python3 tools/build-mpy.py [--check]

Why: a board compiles every .py it imports, at every power-on, in its own RAM. lib/picolab.py is
112 KB of source; compiled ahead it is about 37 KB, starts faster, and never runs a board out of
memory while compiling. The boards run MicroPython 1.29.0 (firmware/), whose .mpy format is v6.3:
the compiler must be that version (pip install mpy-cross==1.29.0.post2; ~/venv-tools has it).

Out: build/mpy/<name>.mpy, one for each lib/<name>.py, and build/mpy/manifest.json, which names the
source each was compiled from and its fingerprint. Commit them with the source: a Pico release is
made from a commit's files (projects/worm-bin/package.json), and the Surface refuses a release whose
.mpy was not compiled from that commit's source (a stale .mpy would run old code on every bin).
A board keeps them in its top folder, which MicroPython searches before /lib: the .mpy is what runs,
the .py next to it in /lib stays for anyone reading the code.

Not compiled: a module with native code (@micropython.viper / native / asm_thumb, as wormshow.py
has): its .mpy would hold machine code for one exact chip; it stays source and the board compiles it.

--check: compile again into a temporary folder and fail if anything committed differs (a test runs it).
--package: list the compiled modules in projects/worm-bin/package.json (so releases carry them). Only
  once every bin runs an updater that knows .mpy (release A, TODO.md): today's refuses a whole release
  naming a path it does not know. --unpackage takes them out again.
"""
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(REPO, "build", "mpy")
WANT = "MicroPython v1.29.0"
NATIVE = re.compile(r"^\s*@micropython\.(viper|native|asm_thumb)", re.M)


def compiler():
    for c in (os.environ.get("MPY_CROSS"), os.path.expanduser("~/venv-tools/bin/mpy-cross"), shutil.which("mpy-cross")):
        if c and os.path.exists(c):
            v = subprocess.run([c, "--version"], capture_output=True, text=True).stdout
            if WANT in v:
                return c
            sys.exit("%s is %s; the boards need %s (pip install mpy-cross==1.29.0.post2)" % (c, v.strip(), WANT))
    sys.exit("no mpy-cross (pip install mpy-cross==1.29.0.post2)")


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def sources():
    out = []
    for name in sorted(os.listdir(os.path.join(REPO, "lib"))):
        if not name.endswith(".py"):
            continue
        with open(os.path.join(REPO, "lib", name)) as f:
            if NATIVE.search(f.read()):
                continue
        out.append(name[:-3])
    return out


def version():
    m = re.search(r'^VERSION = "([^"]+)"', open(os.path.join(REPO, "lib", "picolab.py")).read(), re.M)
    return m.group(1) if m else "?"


def old_dates():
    """The date each source was first compiled as it is now (so a build of unchanged source is
    byte for byte the same, and --check can tell)."""
    try:
        with open(os.path.join(OUT, "manifest.json")) as f:
            files = json.load(f)["files"]
        return {v["source"]: (v["source_sha256"], v.get("date")) for v in files.values()}
    except (OSError, ValueError, KeyError):
        return {}


def build(dest):
    mc = compiler()
    os.makedirs(dest, exist_ok=True)
    files, ver, was = {}, version(), old_dates()
    today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    with tempfile.TemporaryDirectory() as tmp:
        for mod in sources():
            src = "lib/%s.py" % mod
            ssha = sha(os.path.join(REPO, src))
            date = was[src][1] if src in was and was[src][0] == ssha and was[src][1] else today
            # the stamp: the compiled module knows which source it was made from (lib/SOURCE.py checks it).
            # Added after the last line, so every line number in a traceback is the source's own.
            with open(os.path.join(REPO, src)) as f:
                code = f.read()
            stamp = {"file": src, "sha256": ssha, "version": ver, "date": date}
            with open(os.path.join(tmp, mod + ".py"), "w") as f:
                f.write(code + ("" if code.endswith("\n") else "\n") + "__source__ = %r\n" % (stamp,))
            mpy = os.path.join(dest, mod + ".mpy")
            subprocess.run([mc, "-o", mpy, "-s", src, os.path.join(tmp, mod + ".py")], cwd=REPO, check=True)
            files[mod + ".mpy"] = {"source": src, "source_sha256": ssha, "sha256": sha(mpy), "date": date}
    with open(os.path.join(dest, "SOURCE.py"), "w") as f:
        f.write(source_py(files, ver))
    with open(os.path.join(dest, "manifest.json"), "w") as f:
        json.dump({"compiler": WANT, "version": ver, "files": files, "SOURCE.py": sha(os.path.join(dest, "SOURCE.py"))}, f, indent=1, sort_keys=True)
        f.write("\n")
    return files


def source_py(files, ver):
    mods = "".join('  "%s": ("%s", "%s"),\n' % (n[:-4], v["source_sha256"], v["date"]) for n, v in sorted(files.items()))
    return SOURCE_TEMPLATE.replace("@VERSION@", ver).replace("@COMPILER@", WANT).replace("@MODULES@", mods)


SOURCE_TEMPLATE = '''"""READ ME FIRST: this board runs its library COMPILED, and the readable source is right here.

The files at the top of the board named <name>.mpy are the library compiled to MicroPython bytecode
(smaller, quicker to start, kinder to memory). MicroPython looks in the top folder before /lib, so
those are what run. The SAME code as readable Python is in /lib/<name>.py, next to this file: read
it, learn from it, change it.

Version @VERSION@, compiled with @COMPILER@ (Maker Lab Kids, github.com/MakerLabKids/whs-wormhole,
tools/build-mpy.py). Each compiled module carries a stamp, __source__ (its source file, the source's
fingerprint, the version and the date it was compiled), and MODULES below lists them all.

Are the two in step? In the REPL (Viper IDE's terminal):
    import SOURCE
    SOURCE.check()
It fingerprints every /lib/<name>.py on this board and compares it with the stamp in the code that is
actually running: "in step", or how they differ, with the dates, so you can tell how far apart they are.

To run YOUR changes to a /lib/<name>.py: delete the matching /<name>.mpy at the top of the board (or
rename it), then restart. The board then runs the .py (compiled on the board, a little slower to start).
A code update over Wi-Fi brings both back in step.
"""

VERSION = "@VERSION@"
# module: (sha256 of /lib/<module>.py, the date it was compiled)
MODULES = {
@MODULES@}


def _sha(path):
  import hashlib
  import binascii
  h = hashlib.sha256()
  with open(path, "rb") as f:
    while True:
      b = f.read(512)
      if not b:
        break
      h.update(b)
  return binascii.hexlify(h.digest()).decode()


def check(root=""):
  """Print, for each module, whether the code running matches the source in /lib. True if all do."""
  import sys
  all_ok = True
  for name in sorted(MODULES):
    want, date = MODULES[name]
    try:
      have = _sha(root + "lib/" + name + ".py")
    except OSError:
      have = None
    mod = sys.modules.get(name)
    if mod is None:
      try:
        mod = __import__(name)
      except Exception as e:
        print("%-10s does not load: %s" % (name, e))
        all_ok = False
        continue
    st = getattr(mod, "__source__", None)
    if not st:
      print("%-10s runs from the source in /lib (no compiled copy)" % name)
    elif have is None:
      print("%-10s compiled %s (%s); its source /lib/%s.py is missing" % (name, st["date"], st["version"], name))
      all_ok = False
    elif st["sha256"] == have:
      print("%-10s in step: compiled %s from this very /lib/%s.py (%s)" % (name, st["date"], name, st["version"]))
    else:
      print("%-10s DIFFERS: the running code was compiled %s (%s) from other source than /lib/%s.py%s"
            % (name, st["date"], st["version"], name, "" if have == want else " (and /lib's copy was changed on this board)"))
      all_ok = False
  return all_ok
'''


PKG = os.path.join(REPO, "projects", "worm-bin", "package.json")
GH = "github:MakerLabKids/whs-wormhole/"


def package(add):
    with open(PKG) as f:
        pkg = json.load(f)
    urls = [u for u in pkg["urls"] if not (u[0].startswith("fs:") and u[0].endswith(".mpy")) and u[0] != "fs:lib/SOURCE.py"]
    if add:
        urls.append(["fs:lib/SOURCE.py", GH + "build/mpy/SOURCE.py"])
        for dest, _src in list(urls):
            mod = dest[7:-3] if dest.startswith("fs:lib/") and dest.endswith(".py") else None
            if mod and os.path.exists(os.path.join(OUT, mod + ".mpy")):
                urls.append(["fs:%s.mpy" % mod, GH + "build/mpy/%s.mpy" % mod])
    pkg["urls"] = urls
    with open(PKG, "w") as f:
        f.write(json.dumps(pkg, indent=2) + "\n")
    print("package.json: %d compiled modules listed" % sum(1 for u in urls if u[0].endswith(".mpy")))


def main():
    if "--package" in sys.argv or "--unpackage" in sys.argv:
        package("--package" in sys.argv)
        return
    if "--check" in sys.argv:
        with tempfile.TemporaryDirectory() as tmp:
            files = build(tmp)
            bad = []
            for name in sorted(set(files) | set(n for n in os.listdir(OUT) if n.endswith(".mpy")) if os.path.isdir(OUT) else files):
                a, b = os.path.join(tmp, name), os.path.join(OUT, name)
                if not os.path.exists(a) or not os.path.exists(b) or sha(a) != sha(b):
                    bad.append(name)
            for extra in ("manifest.json", "SOURCE.py"):
                if not bad and (not os.path.exists(os.path.join(OUT, extra)) or sha(os.path.join(tmp, extra)) != sha(os.path.join(OUT, extra))):
                    bad.append(extra)
        if bad:
            sys.exit("build/mpy is stale (%s): run python3 tools/build-mpy.py and commit" % ", ".join(bad))
        print("build/mpy matches lib/ (%d modules)" % len(files))
        return
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    files = build(OUT)
    total = sum(os.path.getsize(os.path.join(OUT, n)) for n in files)
    print("%d modules compiled into build/mpy (%d bytes)" % (len(files), total))


if __name__ == "__main__":
    main()
