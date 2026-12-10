# Worm Masters: two shows for the bin's screen. Copy anything you like!
# Name: each word SLAMS down from huge to normal size, with a shaking screen and an impact burst, word by word.
# Art:  a worm master graduates: it tosses its cap in the air, confetti falls, and the diploma shines.
import math
from showkit import *

TEAM = "Worm Masters"


class Name:
  name = "Worm Masters: slam!"
  frames = 70
  fps = 15
  hold = 1500

  def slam(self, o, word, cy, final, t, start, shake):
    """Draw one word that slams down at frame 'start': huge at first, shrinking to 'final'."""
    if t < start:
      return
    u = progress(t, start, 7)
    scale = lerp(9.0, final, ease_in(u))
    k = t - (start + 7)                         # frames since it hit (negative while falling)
    cx, cy = 64 + shake[0], cy + shake[1]
    if 0 <= k < 9:
      # the impact burst: rays shooting out from the word
      r1 = 14 + k * 5
      for n in range(14):
        a = n * 0.449
        o.line(int(cx + r1 * math.cos(a) * 1.6), int(cy + r1 * math.sin(a)),
               int(cx + (r1 + 9) * math.cos(a) * 1.6), int(cy + (r1 + 9) * math.sin(a)), 1)
      # a dark halo so the rays do not touch the letters
      for hx, hy in ((-2, 0), (2, 0), (0, -2), (0, 2), (-1, -1), (1, 1)):
        center_big(o, word, cy + hy, scale, cx=cx + hx, c=0)
    center_big(o, word, cy, scale, cx=cx)

  def draw(self, o, t):
    # the whole screen shakes for a few frames after each slam
    shake = (0, 0)
    for hit in (11, 33):
      k = t - hit
      if 0 <= k < 7:
        amp = 3 - k * 0.4
        r = Rand(t)
        shake = (int(r.range(-amp, amp)), int(r.range(-amp, amp)))
    self.slam(o, "WORM", 20, 3.5, t, 4, shake)
    self.slam(o, "MASTERS", 48, 2, t, 26, shake)


class Art:
  name = "Worm Masters: graduation day"
  frames = 80
  fps = 15

  def __init__(self):
    r = Rand(17)
    # confetti: start x, start y, fall speed
    self.confetti = [(r.int(4, 124), r.int(-30, 0), r.range(1.0, 2.2)) for _ in range(20)]

  def cap(self, o, cx, cy, spin):
    """The graduation cap: a flat diamond board (it turns like a coin) and a tassel."""
    w = 14 * abs(math.cos(spin))
    for j in range(-4, 5):
      half = int(w * (1 - abs(j) / 5.0))
      o.hline(int(cx - half), int(cy + j), half * 2 + 1, 1)
    o.line(int(cx), int(cy), int(cx + 10 * math.cos(spin)), int(cy + 6), 1)
    o.fill_rect(int(cx + 10 * math.cos(spin)) - 1, int(cy + 6), 3, 3, 1)

  def draw(self, o, t):
    o.hline(0, 61, 128, 1)
    # the worm master stands tall, swaying a little
    sway = 2 * math.sin(t * 0.2)
    pts = [(36 + sway * (1 - i / 8.0), 34 + i * 3.5) for i in range(9)]
    worm(o, pts, 5, eyes=False)
    hx, hy = int(pts[0][0]), int(pts[0][1])
    o.fill_rect(hx - 4, hy - 1, 2, 2, 0)
    o.fill_rect(hx + 2, hy - 1, 2, 2, 0)
    o.hline(hx - 2, hy + 3, 5, 0)
    # the cap sits on its head, flies up at frame 20 and comes back down at frame 56
    if t < 20 or t >= 56:
      self.cap(o, hx, hy - 7, 0)
    else:
      u = progress(t, 20, 36)
      cy = (hy - 7) - 24 * math.sin(u * math.pi)
      cx = hx + 14 * math.sin(u * math.pi * 2)
      self.cap(o, cx, cy, u * 9)
    # confetti falls after the toss
    if t >= 26:
      for x, y, sp in self.confetti:
        yy = y + (t - 26) * sp * 1.3
        if 0 <= yy < 60:
          o.fill_rect(int(x + 3 * math.sin(yy * 0.2)), int(yy), 2, 2, 1)
    # the diploma: a rolled paper with lines of writing and a shining seal
    o.rect(82, 30, 36, 24, 1)
    o.ellipse(82, 42, 3, 12, 1, True)
    o.ellipse(118, 42, 3, 12, 1, True)
    o.hline(88, 36, 24, 1)
    o.hline(88, 41, 24, 1)
    o.hline(88, 46, 12, 1)
    o.ellipse(108, 48, 3, 3, 1, True)
    if (t // 4) % 2 == 0:
      star(o, 108, 48, 7)


SHOWS = [Name, Art]
