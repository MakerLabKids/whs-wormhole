"""READ ME FIRST: this board runs its library COMPILED, and the readable source is right here.

The files at the top of the board named <name>.mpy are the library compiled to MicroPython bytecode
(smaller, quicker to start, kinder to memory). MicroPython looks in the top folder before /lib, so
those are what run. The SAME code as readable Python is in /lib/<name>.py, next to this file: read
it, learn from it, change it.

Version 0.2.11, compiled with MicroPython v1.29.0 (Maker Lab Kids, github.com/MakerLabKids/whs-wormhole,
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

VERSION = "0.2.11"
# module: (sha256 of /lib/<module>.py, the date it was compiled)
MODULES = {
  "ads1115": ("e5bfabf42574597da3d4a70dfc576a55c30f3246bd0ae0380030e90a3581d649", "2026-12-09"),
  "bh1750": ("10a69e1355b25f4a39b422e87b8e904c1d4b70299ddf4f53c5100463a832b1a3", "2026-12-09"),
  "blelink": ("1cd8e749f926c229bdb66a301b42e6431703f53b3466f3d6e39f2880e88cfba1", "2026-12-09"),
  "bme280": ("2b151b073ffd4b00512a4db9bb6d8fe58c85d5154d9065a531cbef4a39e391f8", "2026-12-09"),
  "calmode": ("0b76ad028632ea032adc940f9761de51be28fd3391b86f5cf16a0739e2a2f462", "2026-12-09"),
  "logos": ("558ebdda896f3a6ea3be35a946e423f6300ab4ee041b9610c39fddf2b0db8328", "2026-12-09"),
  "ota": ("e1691d292c25fa3e44c075b417453f423a9370ce8ec4b0623070ed0719b2ac37", "2026-12-09"),
  "pbmshow": ("c73b552d3787afbe2b24b406161b510c893eee5988f705e5037202f2b41f96d3", "2026-12-09"),
  "picolab": ("02d30265ff36f5c727dffb7156e4c4f62c308df69b0de07aa296c96acd189671", "2026-12-09"),
  "settings": ("94a4ab05f3a26a3df495e5d692007cd3278a2c2b2ef7959b794e8604d8cefaeb", "2026-12-09"),
  "showsync": ("186a75fcb24a6891efb0469035b29a261736951671eccf853b6bd163cdcd149f", "2026-12-09"),
  "ssd1306": ("e8412a4eba3dc01451f142d1a05b25de4359feacf0431f9527165ad3b661db79", "2026-12-09"),
  "vl53l0x": ("bcf4293cce57ca6a7800deaa2bf52afb5fed8ebbac9f59a1ae78447a81fdab65", "2026-12-09"),
  "vl53l1x": ("b5e496c076371a72e6eeb4fbe228a0187785d5e59e7ec23fb1e530efb667b367", "2026-12-09"),
}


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
