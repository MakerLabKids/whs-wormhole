# Soil Keepers: two shows for the bin's screen. Copy anything you like!
# Name: a magnifying glass sweeps over the hidden name, showing the letters big inside the lens; then the whole name appears.
# Art:  a worm waters a seedling in the soil; the sprout grows into a flower while the worm tunnels underneath.
import math
from showkit import *

TEAM = "Soil Keepers"


class Name:
  name = "Soil Keepers: magnifier"
  frames = 100
  fps = 15
  hold = 1800

  def __init__(self):
    # every dot of the name (two lines, scale 2)
    self.dots = text_dots("SOIL", 32, 8, 2) + text_dots("KEEPERS", 8, 38, 2)

  def lens_at(self, t):
    """Where the magnifying glass is at frame t: along the top line, down, back along the bottom line."""
    if t < 42:
      return lerp(14, 114, progress(t, 0, 42)), 17
    if t < 50:
      u = ease(progress(t, 42, 8))
      return 114 - 6 * u, lerp(17, 46, u)
    return lerp(108, 14, progress(t, 50, 40)), 46

  def draw(self, o, t):
    if t >= 92:
      # the big reveal: the whole name, steady
      for x, y in self.dots:
        o.fill_rect(x, y, 2, 2, 1)
      return
    lx, ly = self.lens_at(t)
    r = 17
    # inside the lens: dots pushed away from the centre twice as far, so the letters look big
    for x, y in self.dots:
      bx = lx + (x + 1 - lx) * 2
      by = ly + (y + 1 - ly) * 2
      if (bx - lx) * (bx - lx) + (by - ly) * (by - ly) < (r - 2) * (r - 2):
        o.fill_rect(int(bx) - 2, int(by) - 2, 4, 4, 1)
    # the lens ring and its handle
    o.ellipse(int(lx), int(ly), r, r, 1)
    o.ellipse(int(lx), int(ly), r - 1, r - 1, 1)
    o.line(int(lx + 12), int(ly + 12), int(lx + 23), int(ly + 23), 1)
    o.line(int(lx + 13), int(ly + 12), int(lx + 24), int(ly + 23), 1)
    o.line(int(lx + 12), int(ly + 13), int(lx + 23), int(ly + 24), 1)
    # a little shine on the glass
    o.pixel(int(lx - 8), int(ly - 8), 1)
    o.pixel(int(lx - 7), int(ly - 9), 1)


class Art:
  name = "Soil Keepers: grow, seedling"
  frames = 90
  fps = 15
  hold = 1000

  def draw(self, o, t):
    ground = 34
    # the soil: dotted with pebbles, underneath the grass line
    o.hline(0, ground, 128, 1)
    o.hline(0, ground + 1, 128, 1)
    r = Rand(3)
    for _ in range(90):
      o.pixel(r.int(0, 127), r.int(ground + 4, 63), 1)
    # a worm tunnelling through the soil: dark tunnel behind it, worm on top
    wx = lerp(-10, 140, progress(t, 0, 90))
    for i in range(16):
      px = wx - i * 4
      o.ellipse(int(px), 50 + int(2 * math.sin(px * 0.2)), 4, 4, 0, True)
    pts = [(int(wx - i * 4), 50 + int(2 * math.sin((wx - i * 4) * 0.2 + t * 0.4))) for i in range(9)]
    worm(o, pts, 3)
    # the watering can tips and the drops fall onto the seedling
    can_x = 22
    tilt = ease(progress(t, 5, 12))
    o.rect(can_x, 8, 18, 12, 1, True)                    # the can
    o.line(can_x + 18, 12, can_x + 28, int(12 + 8 * tilt), 1)  # the spout
    o.line(can_x + 18, 13, can_x + 28, int(13 + 8 * tilt), 1)
    o.rect(can_x + 3, 4, 10, 5, 1)                       # the handle
    if 17 <= t < 70:
      for k in range(4):
        dy = ((t * 3 + k * 7) % 22)
        o.fill_rect(can_x + 28 + (k % 2), 20 + dy, 2, 3, 1)
    # the seedling grows where the water falls
    grow = ease(progress(t, 22, 45))
    sx = can_x + 30
    top = int(ground - 24 * grow)
    o.line(sx, ground, sx, top, 1)
    o.line(sx + 1, ground, sx + 1, top, 1)
    if grow > 0.3:                                       # two leaves
      o.ellipse(sx - 5, int(ground - 10 * grow) - 1, 5, 2, 1, True)
      o.ellipse(sx + 6, int(ground - 14 * grow) - 1, 5, 2, 1, True)
    if grow > 0.9:                                       # a flower with petals and a dark middle
      for k in range(6):
        a = k * 1.047 + t * 0.05
        dot(o, sx + 1 + 6 * math.cos(a), top - 4 + 6 * math.sin(a), 3)
      dot(o, sx + 1, top - 4, 3, 0)
      dot(o, sx + 1, top - 4, 1, 1)
    if t >= 70:                                          # the tilting can is done; a heart for the keeper
      heart(o, 96, 18 + int(2 * math.sin(t * 0.3)), 6)


SHOWS = [Name, Art]
