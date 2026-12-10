# Worm Angels: two shows for the bin's screen. Copy anything you like!
# Name: each letter floats down from the sky on flapping wings and lands gently, then a halo glows over the name.
# Art:  an angel worm with a halo and big flapping wings drifts upward past clouds and twinkling stars.
import math
from showkit import *

TEAM = "Worm Angels"


def wings(o, cx, cy, flap, size, spread=3, feathers=7):
  """A pair of wings, each a fan of thick feather lines. cx, cy: the middle; spread: how far apart the wing roots are.
  flap goes 0..1 (wings down..up)."""
  for side in (-1, 1):
    rx = cx + side * spread                      # where this wing is attached
    for f in range(feathers):
      a = 0.2 + flap * 0.9 - f * 0.15            # the angle of this feather (up from sideways)
      ex, ey = int(rx + side * size * math.cos(a)), int(cy - size * math.sin(a))
      o.line(rx, cy, ex, ey, 1)
      o.line(rx, cy + 1, ex, ey + 1, 1)


class Name:
  name = "Worm Angels: heaven sent"
  frames = 92
  fps = 15
  hold = 1500

  def __init__(self):
    self.letters = []                              # (character, final x, final y, start frame)
    # ANGELS (the bottom line) lands first, then WORM falls in above it, so nobody falls through a letter
    for word, y, first, gap in (("ANGELS", 38, 0, 3), ("WORM", 18, 36, 4)):
      x0 = 64 - len(word) * 8
      for i, ch in enumerate(word):
        self.letters.append((ch, x0 + i * 16, y, first + i * gap))

  def draw(self, o, t):
    for i, (ch, x, y, start) in enumerate(self.letters):
      u = progress(t, start, 28)
      if u <= 0:
        continue
      py = lerp(-18, y, ease_out(u))                # falls fast, then slows to land softly
      px = x + 4 * math.sin(u * 7 + i) * (1 - u)    # sways side to side less and less
      if u < 1:                                     # wings flap while it flies
        flap = 0.5 + 0.5 * math.sin(t * 1.3 + i)
        wings(o, int(px) + 8, int(py) + 7, flap, 9, 7, 3)
      big_text(o, ch, int(px), int(py), 2)
    # a halo glows over the name once everyone has landed
    if t >= 78:
      glow = 0.5 + 0.5 * math.sin((t - 78) * 0.5)
      o.ellipse(64, 8, 22, 5, 1, False)
      o.ellipse(64, 8, 23, 6, 1, False)
      if glow > 0.5:                                # a second ring flickers around it
        o.ellipse(64, 8, 27, 7, 1, False)
      for k in range(4):                            # little glints
        a = (t - 78) * 0.2 + k * 1.57
        gx, gy = int(64 + 28 * math.cos(a)), int(8 + 8 * math.sin(a))
        o.pixel(gx, gy, 1); o.pixel(gx + 1, gy, 1); o.pixel(gx - 1, gy, 1); o.pixel(gx, gy - 1, 1); o.pixel(gx, gy + 1, 1)


def small_cloud(o, x, y):
  o.ellipse(x, y, 8, 4, 1, True)
  o.ellipse(x - 6, y + 2, 5, 3, 1, True)
  o.ellipse(x + 7, y + 2, 5, 3, 1, True)


class Art:
  name = "Worm Angels: flying high"
  frames = 70
  fps = 15

  def draw(self, o, t):
    # twinkling stars in the background (the same ones every time)
    r = Rand(11)
    for i in range(10):
      sx, sy = r.int(2, 125), r.int(2, 60)
      if abs(sx - 64) > 26 and (t // 3 + i) % 3:
        o.pixel(sx, sy, 1); o.pixel(sx - 1, sy, 1); o.pixel(sx + 1, sy, 1); o.pixel(sx, sy - 1, 1); o.pixel(sx, sy + 1, 1)
    # clouds drift down past the angel (so it seems to rise)
    for i in range(3):
      cy = (i * 30 + t * 1.5) % 90 - 14
      cx = 18 + i * 44 if i != 1 else 110
      small_cloud(o, int(cx) if i != 1 else 14, int(cy))
    # the angel worm: halo, head, body hanging down and swaying, wings flapping
    bob = 2 * math.sin(t * 0.3)
    hx, hy = 64, 26 + bob
    flap = 0.5 + 0.5 * math.sin(t * 0.7)
    wings(o, hx, int(hy + 8), flap, 26, 4, 7)
    pts = [(hx + 3 * math.sin(t * 0.3 - i * 0.7), hy + i * 4.5) for i in range(7)]
    worm(o, pts, 4)
    o.ellipse(hx, int(hy) - 11, 8, 3, 1, False)             # the halo
    o.ellipse(hx, int(hy) - 11, 9, 4, 1, False)
    o.pixel(hx - 3, int(hy), 0); o.pixel(hx + 3, int(hy), 0)  # a calm face
    o.hline(hx - 2, int(hy) + 3, 5, 0)


SHOWS = [Name, Art]
