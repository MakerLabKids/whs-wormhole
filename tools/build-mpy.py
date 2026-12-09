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
"""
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


def build(dest):
    mc = compiler()
    os.makedirs(dest, exist_ok=True)
    files = {}
    for mod in sources():
        src = "lib/%s.py" % mod
        mpy = os.path.join(dest, mod + ".mpy")
        subprocess.run([mc, "-o", mpy, "-s", src, src], cwd=REPO, check=True)
        files[mod + ".mpy"] = {"source": src, "source_sha256": sha(os.path.join(REPO, src)), "sha256": sha(mpy)}
    with open(os.path.join(dest, "manifest.json"), "w") as f:
        json.dump({"compiler": WANT, "files": files}, f, indent=1, sort_keys=True)
        f.write("\n")
    return files


def main():
    if "--check" in sys.argv:
        with tempfile.TemporaryDirectory() as tmp:
            files = build(tmp)
            bad = []
            for name in sorted(set(files) | set(n for n in os.listdir(OUT) if n.endswith(".mpy")) if os.path.isdir(OUT) else files):
                a, b = os.path.join(tmp, name), os.path.join(OUT, name)
                if not os.path.exists(a) or not os.path.exists(b) or sha(a) != sha(b):
                    bad.append(name)
            if not bad and sha(os.path.join(tmp, "manifest.json")) != sha(os.path.join(OUT, "manifest.json")):
                bad.append("manifest.json")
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
