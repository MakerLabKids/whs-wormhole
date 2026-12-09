"""The bin's screen, for the website's simulator (docs/screensim.js):  micropython tools/gen-screenkit.py

Runs the board's own code under the MicroPython unix port and writes:
  docs/screenkit.js                      the screen's 8x8 font (the board's framebuf font, ASCII 32-126)
                                         and the "connected" dot, as the board draws them
  tools/e2e/fixtures/screensim-ref.json  a recording of the real Display (lib/picolab.py) playing the
                                         worm bin's cycle on a fake clock: readings with the name, the
                                         marquee crossing, a show file, readings again. The browser test
                                         (tools/e2e/screensim-e2e.mjs) checks the simulator against it.
Run it again after changing how the board draws its screen.
"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import faketime
sys.modules["time"] = faketime
import framebuf
import picolab


def hexbuf(fb_bytes):
  return "".join("%02x" % b for b in fb_bytes)


# ---- the font: each character drawn by framebuf.text into an 8x8 box (rows top to bottom, MSB left)
buf = bytearray(8)
fb = framebuf.FrameBuffer(buf, 8, 8, framebuf.MONO_HLSB)
font = []
for c in range(32, 127):
  fb.fill(0)
  fb.text(chr(c), 0, 0, 1)
  font.append(hexbuf(buf))
# ---- the link dot (bottom right, Display._draw_icon "ok"), as an 8x8 patch at (120, 56)
big = bytearray(1024)
o = framebuf.FrameBuffer(big, 128, 64, framebuf.MONO_HLSB)
o.fill_rect(120, 56, 8, 8, 0)
o.ellipse(124, 60, 3, 3, 1, True)
dot = bytearray(8)
for y in range(8):
  dot[y] = big[(56 + y) * 16 + 15]
with open("docs/screenkit.js", "w") as f:
  f.write("/* The bin's screen font and link dot, made by tools/gen-screenkit.py from the board's own framebuf: do not edit. */\n")
  f.write("window.SCREENKIT = {font: [%s],\n dot: \"%s\"};\n" % (",".join('"%s"' % x for x in font), hexbuf(dot)))


# ---- a recording of the real cycle
class Oled:
  def __init__(self):
    self.buf = bytearray(1024)
    self.fb = framebuf.FrameBuffer(self.buf, 128, 64, framebuf.MONO_HLSB)
    self.frames = []
  def __getattr__(self, k):
    return getattr(self.fb, k)
  def show(self):
    h = hexbuf(self.buf)
    t = faketime.ticks_diff(faketime.ticks_ms(), T0)
    if not self.frames or self.frames[-1][1] != h:
      self.frames.append([t, h])


# a 3-frame show file: a bar that grows (fps 5, last frame 1 s)
import os
try:
  os.mkdir("/tmp/screenkit")
except OSError:
  pass
SHOW = "/tmp/screenkit/bars.pbm"
with open(SHOW, "wb") as f:
  for i in range(3):
    f.write(b"P4\n" + (b"# fps 5\n# hold 1000\n" if i == 0 else b"") + b"40 16\n")
    for y in range(16):
      row = bytearray(5)
      for x in range(40):
        if x < (i + 1) * 13:
          row[x >> 3] |= 0x80 >> (x & 7)
      f.write(row)
import pbmshow
CFG = {"name": "Dirt Nerds", "rows": ["SOIL: 21.3C", "MOIST: 62%", "DIST: 118 mm", "FAN: off 48%"],
       "marquee": "Hello from bin 42!", "data_s": 6, "show": [40, 16, 5, 1000]}
T0 = faketime.ticks_ms()
d = picolab.Display()
d.oled = Oled()
d.MOSTLY_DATA = True
d.HOLD_MS = CFG["data_s"] * 1000
d.marquee = CFG["marquee"]
d.icon = "ok"
d.shows = [pbmshow.ShowFile(SHOW)]
d.show([CFG["name"]] + CFG["rows"])
for i in range(2400):                  # 24 s in 10 ms ticks
  faketime.advance(0.01)
  d.tick()
try:
  os.mkdir("tools/e2e/fixtures")
except OSError:
  pass
with open("tools/e2e/fixtures/screensim-ref.json", "w") as f:
  f.write('{"cfg": {"name": "%s", "rows": [%s], "marquee": "%s", "data_s": %d}, "frames": [' % (
    CFG["name"], ",".join('"%s"' % r for r in CFG["rows"]), CFG["marquee"], CFG["data_s"]))
  for i, (t, h) in enumerate(d.oled.frames):
    f.write('%s[%d, "%s"]' % ("," if i else "", t, h))
  f.write("]}\n")
print("font %d chars; %d frames recorded" % (len(font), len(d.oled.frames)))
