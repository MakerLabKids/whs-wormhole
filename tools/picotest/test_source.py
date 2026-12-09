"""lib/SOURCE.py on a board (made by tools/build-mpy.py): check() tells whether the compiled code that runs
was made from the /lib/<name>.py beside it.   micropython tools/picotest/test_source.py"""
import os
import sys
T = "/tmp/source-test/"
for d in ("/tmp/source-test", "/tmp/source-test/lib"):
  try:
    os.mkdir(d)
  except OSError:
    pass
SRC = open("build/mpy/SOURCE.py").read()
ns = {}
exec(SRC, ns)
MODULES = ns["MODULES"]
assert "picolab" in MODULES and "wormshow" not in MODULES, "the compiled ones, not the viper one"
assert "READ ME FIRST" in SRC and "SOURCE.check()" in SRC and "/lib/<name>.py" in SRC
# a board where picolab's source is the very one it was compiled from, and ota's was changed by hand
real = open("lib/picolab.py").read()
with open(T + "lib/picolab.py", "w") as f:
  f.write(real)
with open(T + "lib/ota.py", "w") as f:
  f.write("# changed on the board\n")
class Mod:
  pass
pl, ot = Mod(), Mod()
pl.__source__ = {"file": "lib/picolab.py", "sha256": MODULES["picolab"][0], "version": ns["VERSION"], "date": MODULES["picolab"][1]}
ot.__source__ = {"file": "lib/ota.py", "sha256": MODULES["ota"][0], "version": ns["VERSION"], "date": MODULES["ota"][1]}
src_only = Mod()                                  # running from /lib, no compiled copy
sys.modules["picolab"], sys.modules["ota"], sys.modules["settings"] = pl, ot, src_only
ns["MODULES"] = {k: MODULES[k] for k in ("picolab", "ota", "settings")}
with open(T + "lib/settings.py", "w") as f:
  f.write("x = 1\n")
import io
out = []
ns["print"] = lambda *a: out.append(" ".join(str(x) for x in a))
assert ns["check"](T) is False
said = "\n".join(out)
assert "picolab    in step" in said, said
assert "ota        DIFFERS" in said and "changed on this board" in said, said
assert "settings   runs from the source" in said, said
assert ns["_sha"](T + "lib/picolab.py") == MODULES["picolab"][0]
print("SOURCE.check OK")
