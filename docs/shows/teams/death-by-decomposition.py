# Death by Decomposition: two shows for the bin's screen. Copy anything you like!
# Name: the name starts as a pile of crumbs on the floor, then every crumb hops up into place (decay played backwards).
# Art:  an apple gets nibbled by a happy worm, crumbles into soil, and a flower grows from it.
import math
from showkit import *

TEAM = "Death by Decomposition"


class Name:
  name = "Death by Decomposition: crumbs"
  frames = 80
  fps = 15
  hold = 1800

  def __init__(self):
    r = Rand(11)
    # where every crumb ends up: three lines of big letters
    self.dots = (text_dots("DEATH BY", 0, 1, 2) + text_dots("DECOM-", 16, 23, 2)
                 + text_dots("POSITION", 0, 45, 2))
    # where each crumb starts (on the floor), when it hops, and how high it jumps
    self.start = [(r.int(0, 126), r.int(58, 62)) for _ in self.dots]
    self.delay = [r.int(0, 32) for _ in self.dots]
    self.height = [r.int(8, 30) for _ in self.dots]

  def draw(self, o, t):
    for i in range(len(self.dots)):
      x, y = self.dots[i]
      sx, sy = self.start[i]
      u = progress(t, self.delay[i], 28)
      if u <= 0:
        # still crumbled: a tiny shiver on the floor
        o.fill_rect(sx + (t + i) % 2, sy, 2, 2, 1)
      else:
        e = ease_out(u)
        # fly in a curve: straight line to the spot, plus a hop that is highest in the middle
        px = lerp(sx, x, e)
        py = lerp(sy, y, e) - self.height[i] * math.sin(u * math.pi)
        o.fill_rect(int(px), int(py), 2, 2, 1)
    if t >= 58:                                    # all together: sparkles pop between the letters
      r = Rand(t // 2)
      for _ in range(3):
        x, y = r.int(6, 120), r.int(2, 60)
        o.pixel(x, y, 1); o.pixel(x - 1, y, 1); o.pixel(x + 1, y, 1)
        o.pixel(x, y - 1, 1); o.pixel(x, y + 1, 1)


class Art:
  name = "Death by Decomposition: apple to flower"
  frames = 100
  fps = 15
  hold = 1200

  def draw(self, o, t):
    # the apple shrinks as it is eaten (frames 10..60)
    eaten = ease(progress(t, 14, 46))
    rad = 20 * (1 - 0.75 * eaten)
    cx, cy = 64, 40 - 20 * (1 - 0.75 * eaten) + rad   # the apple sits on the ground
    if rad > 4:
      # the apple is a thick outline, so the worm can be seen eating into it
      o.ellipse(int(cx), int(cy), int(rad), int(rad), 1, True)
      o.ellipse(int(cx), int(cy), int(rad) - 3, int(rad) - 3, 0, True)
      o.ellipse(int(cx - rad / 2), int(cy - rad / 3), 2, 2, 1, True)     # a shine
      o.line(int(cx), int(cy - rad), int(cx + 2), int(cy - rad - 6), 1)   # stalk
      o.ellipse(int(cx + 6), int(cy - rad - 4), 5, 2, 1, True)            # leaf
      # bites: round holes cut out of the apple's edge, one more every 9 frames
      for k in range(5):
        if t >= 12 + k * 9:
          a = 2.6 - k * 0.7
          o.ellipse(int(cx + rad * math.cos(a)), int(cy + rad * math.sin(a)), 4, 4, 0, True)
    # the soil mound grows under the apple
    mound = ease(progress(t, 30, 40))
    o.ellipse(64, 62, int(8 + 20 * mound), int(2 + 6 * mound), 1, True)
    # the worm: its head is at the apple's left edge (it chomps), its body wiggles along the ground
    chomp = 2 * math.sin(t * 0.9) if 12 <= t < 62 else 0
    hx = max(30, cx - rad + 6) - 90 * ease_in(progress(t, 62, 24))   # at the end the worm wriggles off
    pts = []
    for i in range(10):
      pts.append((int(hx - i * 3 - 2), int(cy + 10 + chomp * (i == 0) - min(i, 3) * 0 + 3 * math.sin(t * 0.4 + i * 0.8))))
    pts = [(x, min(y, 58)) for x, y in pts]
    worm(o, pts, 4)
    if t % 10 < 5 and 12 <= t < 62:                  # crumbs fly from the bite
      r = Rand(t)
      for _ in range(3):
        o.fill_rect(int(hx) + r.int(-4, 10), int(cy) + r.int(-14, 6), 2, 2, 1)
    # the flower grows out of the soil when the apple is gone
    grow = ease(progress(t, 62, 28))
    if grow > 0:
      top = int(54 - 30 * grow)
      o.line(64, 54, 64, top, 1)
      o.line(65, 54, 65, top, 1)
      o.ellipse(58, int(54 - 12 * grow), 5, 2, 1, True)
      o.ellipse(71, int(54 - 18 * grow), 5, 2, 1, True)
      if grow > 0.85:
        for k in range(6):
          a = k * 1.047 + t * 0.06
          dot(o, 65 + 7 * math.cos(a), top - 4 + 7 * math.sin(a), 3)
        dot(o, 65, top - 4, 3, 0)
        dot(o, 65, top - 4, 1, 1)
      # the worm cheers: hearts float up
      if t > 85:
        heart(o, 20, 40 - (t - 85), 4)
        heart(o, 108, 44 - (t - 85), 4)


SHOWS = [Name, Art]
