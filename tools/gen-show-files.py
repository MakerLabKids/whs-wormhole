"""The built-in screens as show files:  micropython tools/gen-show-files.py [outdir]

Runs lib/wormshow.py (the ten worm screens and the two logos) against the real OLED driver under
the MicroPython unix port and writes each as a .pbm show file, the same format a team makes on
docs/shows.html, so the lab guide can preview one, open it in Piskel and save an edited copy.
Also writes index.json: [{name, file, frames, fps, hold, of}] in the order the board plays them.

A show file has at most 100 frames (lib/pbmshow.py, cloud/surface/src/shows.js). A longer
built-in keeps 100 evenly spaced frames at a lower speed, so a play takes about as long
("of" is how many frames the board draws). The board plays built-ins at 20 fps, then holds the
last frame 600 ms (wormshow.play).
"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import json
import ssd1306, wormshow

OUT = (sys.argv[1] if len(sys.argv) > 1 else "docs/shows").rstrip("/")
MAX_FRAMES, FPS, HOLD_MS = 100, 20, 600


class FakeI2C:
  def writeto(self, *a): pass
  def writeto_mem(self, *a): pass


def slug(s):
  out = ""
  for c in s.lower():
    out += c if ("a" <= c <= "z" or "0" <= c <= "9") else "-"
  while "--" in out:
    out = out.replace("--", "-")
  return out.strip("-")


def frame_bytes(o):
  buf = bytearray(1024)
  for y in range(64):
    for x in range(128):
      if o.pixel(x, y):
        buf[y * 16 + (x >> 3)] |= 0x80 >> (x & 7)
  return buf


def main():
  import os
  try:
    os.mkdir(OUT)
  except OSError:
    pass
  o = ssd1306.SSD1306_I2C(128, 64, FakeI2C())
  index = []
  for cls in wormshow.SHOWS + wormshow.LOGOS:
    show = cls()
    n = show.frames
    keep = [i * n // MAX_FRAMES for i in range(MAX_FRAMES)] if n > MAX_FRAMES else list(range(n))
    fps = getattr(show, "fps", FPS)
    if n > MAX_FRAMES:
      fps = max(1, (fps * MAX_FRAMES + n // 2) // n)
    name = slug(cls.name)
    path = "%s/%s.pbm" % (OUT, name)
    with open(path, "wb") as f:
      for k, t in enumerate(keep):
        o.fill(0)
        show.draw(o, t)
        head = "P4\n"
        if k == 0:
          head += "# fps %d\n# hold %d\n# built-in: %s\n" % (fps, HOLD_MS, cls.name)
        f.write(head + "128 64\n")
        f.write(frame_bytes(o))
    index.append({"name": cls.name, "file": name + ".pbm", "frames": len(keep), "fps": fps,
                  "hold": HOLD_MS, "of": n, "logo": cls in wormshow.LOGOS})
    print("%-15s %3d of %3d frames, %2d fps -> %s" % (cls.name, len(keep), n, fps, path))
  with open(OUT + "/index.json", "w") as f:
    f.write(json.dumps(index))


main()
