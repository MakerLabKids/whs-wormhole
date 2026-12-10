"""showkit: helpers for making shows for the bin's 128x64 screen in MicroPython.

A show is a class with a name, a number of frames, a speed, and draw(o, t), which draws frame t
(0 .. frames-1) into o, a framebuf (the screen; it has been cleared). Everything the screen can do:
  o.pixel(x, y, 1)            one dot           o.line(x1, y1, x2, y2, 1)   a line
  o.rect(x, y, w, h, 1, True) a box (filled)    o.ellipse(x, y, rx, ry, 1, True)  a circle/oval
  o.text("HI", x, y, 1)       8x8 letters       o.fill_rect(...), o.hline(...), o.vline(...)
Colour 1 = lit dot, 0 = dark dot (draw with 0 to cut holes). x goes right 0..127, y goes down 0..63.

    class MyShow:
      name = "My Show"
      frames = 60          # up to 100
      fps = 15             # frames a second, 1 to 20
      def draw(self, o, t):
        big_text(o, "HI", 64 - t, 20, 4)

The helpers here make big letters out of the 8x8 font, ease motion, and give every dot of a word
(to explode it, scatter it, or fly it in). Copy any of it into your own show.
"""
import framebuf
import math

W, H = 128, 64


# ---- motion: u goes 0 -> 1 ------------------------------------------------
def clamp(u):
  return 0.0 if u < 0 else 1.0 if u > 1 else u


def progress(t, start, length):
  """0 before frame start, 1 after start+length, in between a straight line."""
  return clamp((t - start) / float(length))


def ease(u):
  """Smooth at both ends (slow, fast, slow)."""
  u = clamp(u)
  return u * u * (3 - 2 * u)


def ease_out(u):
  """Fast then slows to a stop."""
  u = clamp(u)
  return 1 - (1 - u) * (1 - u) * (1 - u)


def ease_in(u):
  """Slow start, then fast."""
  u = clamp(u)
  return u * u * u


def bounce(u):
  """Drops in and bounces to rest at 1."""
  u = clamp(u)
  if u < 1 / 2.75:
    return 7.5625 * u * u
  if u < 2 / 2.75:
    u -= 1.5 / 2.75
    return 7.5625 * u * u + 0.75
  if u < 2.5 / 2.75:
    u -= 2.25 / 2.75
    return 7.5625 * u * u + 0.9375
  u -= 2.625 / 2.75
  return 7.5625 * u * u + 0.984375


def overshoot(u):
  """Goes a little past 1 and settles back (a springy arrival)."""
  u = clamp(u) - 1
  return u * u * (2.7 * u + 1.7) + 1


def lerp(a, b, u):
  """The point u of the way from a to b."""
  return a + (b - a) * u


class Rand:
  """Random numbers that come out the same every time (so a show plays the same each time)."""

  def __init__(self, seed=1):
    self.s = seed & 0x7FFFFFFF or 1

  def next(self):
    self.s = (self.s * 1103515245 + 12345) & 0x7FFFFFFF
    return self.s

  def unit(self):
    return (self.next() >> 8) / float(0x7FFFFF)

  def range(self, a, b):
    return a + (b - a) * self.unit()

  def int(self, a, b):
    return a + (self.next() >> 12) % (b - a + 1)     # the high bits: the low ones repeat quickly


# ---- letters -------------------------------------------------------------
_fb_cache = {}


def _glyphs(s):
  """The word in the 8x8 font, as a little framebuf (8 dots per letter)."""
  fb = _fb_cache.get(s)
  if fb is None:
    w = max(1, len(s) * 8)
    fb = framebuf.FrameBuffer(bytearray(((w + 7) // 8) * 8), w, 8, framebuf.MONO_HLSB)
    fb.text(s, 0, 0, 1)
    if len(_fb_cache) > 40:
      _fb_cache.clear()
    _fb_cache[s] = fb
  return fb


def text_width(s, sx=1):
  return len(s) * 8 * sx


def big_text(o, s, x, y, sx, sy=None, c=1):
  """s with its top-left at (x, y), each dot of the 8x8 font a sx-by-sy block."""
  sy = sx if sy is None else sy
  sxi, syi = max(1, int(sx + 0.999)), max(1, int(sy + 0.999))
  g = _glyphs(s)
  for gy in range(8):
    for gx in range(len(s) * 8):
      if g.pixel(gx, gy):
        o.fill_rect(int(x + gx * sx), int(y + gy * sy), sxi, syi, c)


def center_big(o, s, cy, sx, sy=None, cx=W // 2, c=1):
  """s centred on (cx, cy) at scale sx (sy: a different height)."""
  sy = sx if sy is None else sy
  big_text(o, s, cx - text_width(s, sx) / 2, cy - 4 * sy, sx, sy, c)


def text_dots(s, x=0, y=0, sx=1, sy=None):
  """Every lit dot of s drawn at (x, y), scale sx: a list of (x, y). Explode it, scatter it, fly it in."""
  sy = sx if sy is None else sy
  g = _glyphs(s)
  out = []
  for gy in range(8):
    for gx in range(len(s) * 8):
      if g.pixel(gx, gy):
        out.append((x + gx * sx, y + gy * sy))
  return out


def fit_scale(s, width=W - 4, most=4):
  """The biggest whole scale at which s fits across the screen."""
  return max(1, min(most, width // max(1, len(s) * 8)))


def lines_for(name, width=W - 4, sx=1):
  """Split a name into lines that fit across at scale sx (on spaces)."""
  per = max(1, width // (8 * sx))
  out, cur = [], ""
  for word in name.split(" "):
    if not cur:
      cur = word
    elif len(cur) + 1 + len(word) <= per:
      cur += " " + word
    else:
      out.append(cur)
      cur = word
  if cur:
    out.append(cur)
  return [l[:per] for l in out]


# ---- shapes ---------------------------------------------------------------
def dot(o, x, y, r, c=1):
  """A filled circle. (A circle of radius 0 hangs MicroPython's ellipse, so 0 draws one dot.)"""
  r = int(r)
  if r < 1:
    o.pixel(int(x), int(y), c)
  else:
    o.ellipse(int(x), int(y), r, r, c, True)


def worm(o, pts, r, c=1, eyes=True):
  """A worm along pts (head first): round segments, the head a little bigger, two eyes."""
  for i in range(len(pts) - 1, -1, -1):
    x, y = pts[i]
    dot(o, x, y, r + 1 if i == 0 else r, c)
  if eyes and len(pts) > 1 and r >= 2:
    hx, hy = pts[0]
    dx = 1 if hx >= pts[1][0] else -1
    ex = int(hx + dx * (r // 2))
    o.pixel(ex, int(hy - r // 2) - 1, 1 - c)
    o.pixel(ex, int(hy + r // 2) - 1, 1 - c)


def wiggle_worm(o, x, y, segs, step, amp, phase, r, heading=1, c=1):
  """A worm whose body is a sine wave, head at (x, y), tail behind it."""
  pts = [(x - heading * i * step, y + amp * math.sin(phase + i * 0.9)) for i in range(segs)]
  worm(o, pts, r, c)
  return pts


def star(o, cx, cy, r, c=1):
  """A five-pointed star outline."""
  pts = []
  for k in range(10):
    a = -math.pi / 2 + k * math.pi / 5
    rr = r if k % 2 == 0 else r * 0.45
    pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
  for k in range(10):
    x1, y1 = pts[k]
    x2, y2 = pts[(k + 1) % 10]
    o.line(int(x1), int(y1), int(x2), int(y2), c)


def heart(o, cx, cy, s, c=1):
  """A filled heart, s about its half-width."""
  r = max(1, int(s / 2))
  o.ellipse(int(cx - r), int(cy - r // 2), r, r, c, True)
  o.ellipse(int(cx + r), int(cy - r // 2), r, r, c, True)
  for i in range(int(s * 1.3)):
    half = int(s * 2 * (1 - i / (s * 1.3)) / 2 + 0.5)
    o.hline(int(cx - half), int(cy - r // 2 + i + 1), half * 2 + 1, c)
