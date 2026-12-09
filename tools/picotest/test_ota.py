"""Code updates over Wi-Fi: micropython tools/picotest/test_ota.py (lib/ota.py + projects/worm-bin/boot.py)"""
import sys, os
HERE = os.getcwd()
sys.path.insert(0, HERE + "/tools/picotest/stubs"); sys.path.insert(0, HERE + "/lib"); sys.path.insert(0, HERE + "/projects/worm-bin")
import hashlib, binascii
import ota
import boot

# ---- carry_config ----
OLD = """# ===== config =====
MOIST_PIN = 26      # on this board
MIC_PIN = None          # not fitted
ELEVATION_M = 330   # Roswell
TEACHER_PIN = "4321"
# ===== end of config ==================================================
ELEVATION_M = 1   # after the config: not a setting
PARTS = [
    bme("in", 0x76),
    # analog_bank(),   # not fitted on this bin
    distance(),
    # lux_meter(),   # not fitted on this bin
]
"""
NEW = """# ===== config =====
MOIST_PIN = None      # capacitive probe AOUT
MIC_PIN = 27          # MAX9814
LIGHT_PIN = 28        # new in this version
ELEVATION_M = 305
TEACHER_PIN = ""
# ===== end of config ==================================================
ELEVATION_M = 2
PARTS = [
    bme("in", 0x76),
    analog_bank(),
    distance(),
    lux_meter(),
    new_sensor(1, (2, 3)),
]
"""
m = ota.carry_config(OLD, NEW)
assert "MOIST_PIN = 26      # on this board" in m
assert "MIC_PIN = None          # not fitted" in m
assert "LIGHT_PIN = 28        # new in this version" in m      # a new setting keeps its default
assert "ELEVATION_M = 330   # Roswell" in m and "ELEVATION_M = 2" in m   # only the config section carries
assert 'TEACHER_PIN = "4321"' in m
assert "    # analog_bank(),   # not fitted on this bin" in m
assert "    # lux_meter(),   # not fitted on this bin" in m
assert "    bme(\"in\", 0x76)," in m and "    distance()," in m and "    new_sensor(1, (2, 3))," in m
assert ota.carry_config(NEW, NEW) == NEW                         # nothing to carry: unchanged

# the same through files, a line at a time (what the board does: it cannot hold a main.py in memory)
with open("/tmp/ota_old_main.py", "w") as f:
  f.write(OLD)
with open("/tmp/ota_new_main.py", "w") as f:
  f.write(NEW)
ota.carry_files("/tmp/ota_old_main.py", "/tmp/ota_new_main.py", "/tmp/ota_carried_main.py")
with open("/tmp/ota_carried_main.py") as f:
  assert f.read() == m, "carry_files must give what carry_config gives"
# and with the real main.py, both ways round
with open("projects/worm-bin/main.py") as f:
  REAL = f.read()
MINE = REAL.replace("PARTS = [", "PARTS = [", 1)
ota.carry_files("projects/worm-bin/main.py", "projects/worm-bin/main.py", "/tmp/ota_carried_main.py")
with open("/tmp/ota_carried_main.py") as f:
  assert f.read() == REAL, "a main.py carried into itself is unchanged, to the last byte"
assert ota.carry_config(REAL, REAL) == REAL

# ---- path rules ----
for p in ("main.py", "index.html", "cal.js", "msg.js", "toc.txt", "lib/picolab.py"):
  assert ota.code_path_ok(p), p
for p in ("boot.py", "bin.json", "wifi.json", "name.txt", "msg.json", "cal.json", "shows/x.pbm", "shows.txt",
          "lib/../bin.json", "/main.py", "lib/sub/x.py", "ota.json", "buf/0.bin"):
  assert not ota.code_path_ok(p), p
# the library compiled (tools/build-mpy.py): <name>.mpy in the top folder, nothing else that ends so
for p in ("picolab.mpy", "ota.mpy", "vl53l0x.mpy"):
  assert ota.code_path_ok(p), p
for p in ("lib/picolab.mpy", ".mpy", "x-y.mpy", "../x.mpy", "shows/x.mpy", "a.b.mpy"):
  assert not ota.code_path_ok(p), p

# ---- the whole flow, in a temp folder ----
T = "/tmp/ota-test"


def rm(d):
  try:
    for n in os.listdir(d):
      p = d + "/" + n
      if os.stat(p)[0] & 0x4000:
        rm(p)
      else:
        os.remove(p)
    os.rmdir(d)
  except OSError:
    pass


def put(p, data):
  if "/" in p:
    ota._makedirs(p.rsplit("/", 1)[0])
  with open(p, "w") as f:
    f.write(data)


def read(p):
  with open(p) as f:
    return f.read()


def sha(s):
  return binascii.hexlify(hashlib.sha256(s.encode()).digest()).decode()


def setup():
  rm(T)
  os.mkdir(T)
  os.chdir(T)
  put("main.py", OLD)
  put("lib/picolab.py", "VERSION = 'old'\n")
  put("lib/old_only.py", "x = 1\n")
  KIDS = {"bin.json": '{"team": "Dirt Vader", "bin": 37}', "name.txt": "Dirt Vader", "msg.json": '{"slots": []}',
          "cal.json": '{"moist1": [1, 2]}', "wifi.json": '{"ssid": "WormHole"}', "shows/cat.pbm": "P4 cat",
          "shows.txt": "cat\n", "buf/0.bin": "readings", "clock.txt": "1793550000"}
  for p, v in KIDS.items():
    put(p, v)
  return KIDS


def kids_untouched(KIDS):
  for p, v in KIDS.items():
    assert read(p) == v, p


NEWFILES = {"main.py": NEW, "lib/picolab.py": "VERSION = 'new'\n", "lib/ota.py": "# ota\n", "index.html": "<h1>new</h1>",
            "lib/a.py": "a", "lib/b.py": "b"}
SERVED = {sha(v): v for v in NEWFILES.values()}
CALLS = []


def fetcher(host, port, path, dest, want):
  CALLS.append(path)
  with open(dest, "w") as f:
    f.write(SERVED[want])
  return True


RESETS = []
REPLY = {"code": {"version": "abc1234", "files": [{"path": p, "sha256": sha(v), "size": len(v)} for p, v in NEWFILES.items()]}}

KIDS = setup()
ALL_AT_ONCE = ota.FILES_PER_PUSH
assert ALL_AT_ONCE >= 40, "every file of an update is fetched on one push"
ota.FILES_PER_PUSH = 4          # first the split path (what the boards flashed 2026-12-01 do): it must still resume
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
assert o.version() == "unknown" and o.push_fields() == {"code": "unknown"}
assert o.on_reply(REPLY, ("10.0.0.1", 8080)) is False                    # 4 of 6 this push
assert len(CALLS) == ota.FILES_PER_PUSH and not RESETS
assert o.on_reply(REPLY, ("10.0.0.1", 8080)) is True and RESETS == [1]   # the last 2, staged, reset
assert len(CALLS) == 6
st = ota._load()
assert st["pending"]["version"] == "abc1234" and sorted(st["pending"]["files"]) == sorted(NEWFILES)
staged_main = read(".ota/new/main.py")
assert "MOIST_PIN = 26" in staged_main and "# analog_bank()" in staged_main and "LIGHT_PIN = 28" in staged_main
kids_untouched(KIDS)
# boot.py switches over and starts a trial
assert boot.boot(arm=False) == "swapped"
assert read("lib/picolab.py") == "VERSION = 'new'\n" and read("index.html") == "<h1>new</h1>"
assert read("lib/old_only.py") == "x = 1\n"                               # not part of the update: left alone
assert "MOIST_PIN = 26" in read("main.py")
assert read(".ota/prev/lib/picolab.py") == "VERSION = 'old'\n"
kids_untouched(KIDS)
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
assert o.version() == "abc1234" and o.push_fields()["code_trial"] is True
assert o.on_reply(REPLY, ("h", 1)) is False                                 # running it already
assert o.confirm() is True and o.confirm() is False
assert ota._load()["current"] == "abc1234" and "trial" not in ota._load()
assert ".ota" not in os.listdir(".") or "prev" not in os.listdir(".ota")
assert boot.boot(arm=False) == "ok"
kids_untouched(KIDS)
ota.FILES_PER_PUSH = ALL_AT_ONCE

# ---- every file on one push; the running code is not touched until all of them are here ----
KIDS = setup()
CALLS.clear(); RESETS.clear()
import picolab
del picolab._journal[:]
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
assert o.on_reply(REPLY, ("h", 1)) is True and len(CALLS) == 6 and RESETS == [1]
assert read("lib/picolab.py") == "VERSION = 'old'\n" and read("main.py") == OLD      # still the old code: boot.py switches
assert boot.boot(arm=False) == "swapped" and read("lib/picolab.py") == "VERSION = 'new'\n"

# what it logged, in order: sees the update, fetches, has them all, restarts (and keeps the lines for after)
said = [x[1] for x in picolab._journal]
idx = [next(i for i, x in enumerate(said) if key in x) for key in ("update abc1234 offered", "fetched main.py", "all 6 files of abc1234 here and checked", "settings carried", "restarting to switch over")]
assert idx == sorted(idx), said
assert sum(1 for x in said[idx[0]:] if "code: fetched " in x) == 6
assert "restarting to switch over" in read(picolab.JOURNAL_FILE), "the lines are saved before the restart"
os.remove(picolab.JOURNAL_FILE)
del picolab._journal[:]
o = ota.Ota(fetcher=fetcher, reset=lambda: None)
assert "started on abc1234, on trial" in picolab._journal[-1][1], picolab._journal[-1]

# ---- a file that does not arrive: nothing is switched, the next push fetches only what is missing ----
KIDS = setup()
CALLS.clear(); RESETS.clear()
FAIL = [sha(NEWFILES["index.html"])]


def flaky(host, port, path, dest, want):
  if want in FAIL:
    raise OSError("timed out")
  return fetcher(host, port, path, dest, want)


o = ota.Ota(fetcher=flaky, reset=lambda: RESETS.append(1))
assert o.on_reply(REPLY, ("h", 1)) is False and not RESETS
assert any("index.html not fetched (timed out)" in x[1] and "the rest on the next push" in x[1] for x in picolab._journal), picolab._journal[-1]
assert "pending" not in ota._load() and read("lib/picolab.py") == "VERSION = 'old'\n" and read("main.py") == OLD
kids_untouched(KIDS)
got = len(CALLS)
FAIL.clear()
assert o.on_reply(REPLY, ("h", 1)) is True and RESETS == [1]
assert 1 <= len(CALLS) - got <= 6 - got, "only the files still missing are fetched again"
assert sorted(ota._load()["pending"]["files"]) == sorted(NEWFILES)

# ---- an update that names only the changed file (what the website sends): only that file moves ----
KIDS = setup()
CALLS.clear(); RESETS.clear()
ONE = {"code": {"version": "def5678", "files": [{"path": "lib/picolab.py", "sha256": sha(NEWFILES["lib/picolab.py"]), "size": 16}]}}
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
assert o.on_reply(ONE, ("h", 1)) is True and len(CALLS) == 1 and RESETS == [1]
assert ota._load()["pending"] == {"version": "def5678", "files": ["lib/picolab.py"]}
assert boot.boot(arm=False) == "swapped"
assert read("lib/picolab.py") == "VERSION = 'new'\n" and read("main.py") == OLD and read("lib/old_only.py") == "x = 1\n"
kids_untouched(KIDS)
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
assert o.version() == "def5678" and o.confirm() is True and ota._load()["current"] == "def5678"
# and it rolls back to exactly what was there
KIDS = setup()
o = ota.Ota(fetcher=fetcher, reset=lambda: None)
o.on_reply(ONE, ("h", 1))
boot.boot(arm=False); boot.boot(arm=False)
assert boot.boot(arm=False) == "rolled back" and read("lib/picolab.py") == "VERSION = 'old'\n" and read("main.py") == OLD
kids_untouched(KIDS)

# ---- a version that never confirms rolls back, and is never tried again ----
KIDS = setup()
CALLS.clear(); RESETS.clear()
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
o.on_reply(REPLY, ("h", 1)); o.on_reply(REPLY, ("h", 1))
assert boot.boot(arm=False) == "swapped"              # start 1
assert boot.boot(arm=False) == "trial"                # start 2 (it crashed, or the power blinked)
assert boot.boot(arm=False) == "rolled back"          # start 3: put the old files back
assert read("lib/picolab.py") == "VERSION = 'old'\n" and read("main.py") == OLD
assert "lib/ota.py" not in [("lib/" + n) for n in os.listdir("lib")] or not True
assert "ota.py" not in os.listdir("lib")               # a file the update added is gone again
st = ota._load()
assert "abc1234" in st["failed"] and "did not confirm" in st["last_error"]
kids_untouched(KIDS)
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append(1))
n = len(CALLS)
assert o.on_reply(REPLY, ("h", 1)) is False and len(CALLS) == n     # never again
assert "did not confirm" in o.push_fields()["code_error"]

# the 5-minute timer path does the same
KIDS = setup()
o = ota.Ota(fetcher=fetcher, reset=lambda: None)
o.on_reply(REPLY, ("h", 1)); o.on_reply(REPLY, ("h", 1))
boot.boot(arm=False)
boot.rollback(boot._load(), "not confirmed within 5 min")
assert read("lib/picolab.py") == "VERSION = 'old'\n"
kids_untouched(KIDS)

# ---- an update that names a data file is refused outright ----
KIDS = setup()
bad = {"code": {"version": "evil", "files": [{"path": "main.py", "sha256": sha(NEW)}, {"path": "bin.json", "sha256": "0" * 64}]}}
o = ota.Ota(fetcher=fetcher, reset=lambda: RESETS.append("evil"))
assert o.on_reply(bad, ("h", 1)) is False
assert "refused" in ota._load()["last_error"] and "evil" not in RESETS
kids_untouched(KIDS)
os.chdir(HERE)

# ---- the library compiled: <name>.mpy arrives in the top folder (MicroPython looks there before
# /lib); a later release that brings lib/<name>.py without it (one from before compiling) takes the
# .mpy away, or the board would go on running the code it was compiled from ----
def release(version, files):
  for v in files.values():
    SERVED[sha(v)] = v
  return {"code": {"version": version, "files": [{"path": p, "sha256": sha(v), "size": len(v)} for p, v in files.items()]}}
KIDS = setup()
o = ota.Ota(fetcher=fetcher, reset=lambda: None)
assert o.on_reply(release("mpy0001", {"main.py": NEW, "lib/picolab.py": "V = 'c'\n", "picolab.mpy": "M\x06compiled c"}), ("h", 1)) is True
assert boot.boot(arm=False) == "swapped"
assert read("picolab.mpy") == "M\x06compiled c" and read("lib/picolab.py") == "V = 'c'\n"
ota.Ota(fetcher=fetcher, reset=lambda: None).confirm()
assert ota.stale_mpy(["lib/picolab.py", "picolab.mpy"]) == [] and ota.stale_mpy(["lib/other.py"]) == []
assert ota.stale_mpy(["lib/picolab.py", "main.py"]) == ["picolab.mpy"]
o = ota.Ota(fetcher=fetcher, reset=lambda: None)
assert o.on_reply(release("old0001", {"main.py": OLD, "lib/picolab.py": "V = 'old'\n"}), ("h", 1)) is True
assert not ota._exists("picolab.mpy"), "the compiled one goes: its source came without it"
assert boot.boot(arm=False) == "swapped" and read("lib/picolab.py") == "V = 'old'\n"
# and that trial failing puts the previous source back (it runs from source: the same code, slower)
boot.rollback(ota._load(), "test")
assert read("lib/picolab.py") == "V = 'c'\n" and not ota._exists("picolab.mpy")
kids_untouched(KIDS)
os.chdir(HERE)

# ---- sizes: a board must be able to fetch every code file ----
# The updater gives the fetcher its own limit (a fetcher that takes one), far above a show's.
LIMITS = []
def fetcher_with_limit(host, port, path, dest, want, max_bytes=None):
  LIMITS.append(max_bytes)
  with open(dest, "w") as f:
    f.write(SERVED[want])
  return True
KIDS = setup()
o = ota.Ota(fetcher=fetcher_with_limit, reset=lambda: None)
o.on_reply(REPLY, ("10.0.0.1", 8080))
assert LIMITS and all(x == ota.MAX_CODE_FILE for x in LIMITS), LIMITS
assert ota.MAX_CODE_FILE >= 400 * 1024
# every file of the real code is under the updater's limit...
import showsync
SIZES = {}
for d, names in ((HERE + "/lib", os.listdir(HERE + "/lib")), (HERE + "/projects/worm-bin", ["main.py", "index.html"])):
  for n in names:
    if n.endswith(".py") or n.endswith(".html"):
      SIZES[n] = os.stat(d + "/" + n)[6]
assert max(SIZES.values()) < ota.MAX_CODE_FILE, SIZES
# ...and, until every board runs 0.2.10 or later, under the OLD limit too (a show's, 110 KB): the
# boards on 0.2.8 fetch with it. lib/picolab.py at 113,172 bytes stalled the fleet's update on
# 2026-12-07 ("not fetched (too big)" once a minute). Drop this check once the fleet has moved.
over = {n: s for n, s in SIZES.items() if s > showsync.MAX_FILE}
assert not over, "too big for boards on 0.2.8 and before: %r (limit %d)" % (over, showsync.MAX_FILE)
print("ota OK")
