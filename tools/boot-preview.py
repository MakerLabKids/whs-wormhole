"""The worm bin's power-on screens, off-board:  micropython tools/boot-preview.py out.json

Runs the real Display (lib/picolab.py) and the power-on show (lib/wormshow.py SchoolBoot) against
the real OLED driver on a fake clock, with the steps main.py gives: the show, then the first
readings; a 4 s Wi-Fi join (no ticks) right after the show's moving part. Writes every frame the screen got, with when: {"frames": [[ms, "hex of 1024 bytes"], ...]}.
tools/boot-preview.html plays it at the board's size and speed.
"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import faketime
sys.modules["time"] = faketime
import ssd1306, picolab, wormshow


class FakeI2C:
  def writeto(self, *a): pass
  def writeto_mem(self, *a): pass


frames = []


class Oled(ssd1306.SSD1306_I2C):
  def show(self):
    buf = bytearray(1024)
    for y in range(64):
      for x in range(128):
        if self.pixel(x, y):
          buf[y * 16 + (x >> 3)] |= 0x80 >> (x & 7)
    t = faketime.ticks_diff(faketime.ticks_ms(), T0)
    h = "".join("%02x" % b for b in buf)
    if not frames or frames[-1][1] != h:
      frames.append([t, h])


T0 = faketime.ticks_ms()
d = picolab.Display()
d.oled = Oled(128, 64, FakeI2C())
d.show(["Dirt Nerds", "SOIL: --", "MOIST: --", "DIST: --"])
class MakerLabFlash(wormshow.MakerLabStill):   # as main.py makes it (BOOT_MLK_MS = 1500)
  frames = 1
  hold_ms = 1500


d.boot([("show", wormshow.SchoolBoot), ("show", MakerLabFlash), ("data", 10000)])
faketime.advance(4)                   # then the board joins Wi-Fi: 4 s with no ticks (it can be more)
for i in range(2000):                 # 20 s in 10 ms ticks; the first readings come in
  faketime.advance(0.01)
  if i == 200:
    d.show(["Dirt Nerds", "SOIL: 18.4C", "MOIST: 62%", "DIST: 118 mm", "FAN: off 48%"])
  d.tick()
  if d._boot is None:
    break
end = faketime.ticks_diff(faketime.ticks_ms(), T0)
for i in range(200):                  # and on through the readings screen
  faketime.advance(0.01)
  d.tick()
with open(sys.argv[1] if len(sys.argv) > 1 else "boot-preview.json", "w") as f:     # a frame at a time (the unix port's heap is small)
  f.write('{"end": %d, "frames": [' % faketime.ticks_diff(faketime.ticks_ms(), T0))
  for i, (t, h) in enumerate(frames):
    f.write('%s[%d, "%s"]' % ("," if i else "", t, h))
  f.write("]}")
print("%d frames, %d ms" % (len(frames), end))
