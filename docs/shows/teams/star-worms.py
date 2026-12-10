# Star Worms: two shows for the bin's screen. Copy anything you like!
# Name: the name starts tiny in the distance and grows toward you over a streaming starfield (a space-movie crawl in reverse).
# Art:  a worm pilot in a bubble helmet blasts an asteroid with lasers: PEW PEW BOOM.
import math
from showkit import *

TEAM = "Star Worms"


class Name:
  name = "Star Worms: coming at you"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    r = Rand(21)
    # each star has its own direction and its own place in the cycle
    self.stars = [(r.range(0, 6.283), r.unit()) for _ in range(46)]

  def draw(self, o, t):
    # the starfield streams outward from the middle (it was a space-flight trick)
    count = 46 if t < 56 else 14
    for k in range(count):
      ang, phase = self.stars[k]
      p = (t * 0.03 + phase) % 1.0
      r = 3 + p * p * 80
      x1, y1 = 64 + r * math.cos(ang) * 1.6, 28 + r * math.sin(ang)
      r2 = r * (1 - 0.12 * p)
      x2, y2 = 64 + r2 * math.cos(ang) * 1.6, 28 + r2 * math.sin(ang)
      o.line(int(x1), int(y1), int(x2), int(y2), 1)
    # the name: how close it is goes from far (0.1) to here (1.0), like 1 / distance
    u = progress(t, 0, 54)
    f = 1.0 / (1 + 9 * (1 - u))
    for text, cy in (("STAR", 22), ("WORMS", 46)):
      sx = 3 * f
      # far away the lines sit near the top middle; close up they spread to their places
      y = lerp(8, cy, f) - 4 * sx
      x = 64 - text_width(text, sx) / 2.0
      if f > 0.45:
        # a dark halo so the stars do not cut through the letters
        for hx, hy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
          big_text(o, text, x + hx, y + hy, sx, c=0)
      big_text(o, text, x, y, sx)


class Art:
  name = "Star Worms: pew pew"
  frames = 90
  fps = 15

  def __init__(self):
    r = Rand(8)
    # stars: x, y, speed
    self.stars = [(r.int(0, 127), r.int(0, 63), r.int(1, 3)) for _ in range(30)]
    self.debris = [(r.range(0, 6.283), r.range(1.0, 2.2)) for _ in range(14)]

  def draw(self, o, t):
    for x, y, sp in self.stars:
      o.pixel((x - t * sp) % 128, y, 1)
    # the asteroid flies in, growing as it comes closer
    ax = lerp(124, 98, ease(progress(t, 0, 30)))
    ar = int(lerp(3, 11, ease(progress(t, 0, 30))))
    hits = 0
    for n in range(3):
      if t >= 32 + n * 5:
        hits += 1
    if t < 46:
      jx = 0
      if 32 <= t < 46:
        jx = (t % 2) * 2 - 1                       # it shakes when hit
      o.ellipse(int(ax) + jx, 30, ar, ar, 1, True)
      o.ellipse(int(ax) + jx - ar // 3, 28, max(1, ar // 4), max(1, ar // 4), 0, True)    # craters
      o.ellipse(int(ax) + jx + ar // 3, 34, max(1, ar // 5), max(1, ar // 5), 0, True)
    # the lasers: three short bolts that fly right
    for n in range(3):
      t0 = 26 + n * 5
      x = 58 + (t - t0) * 8
      if t >= t0 and x < ax - ar:
        o.line(int(x), 31, int(x) + 8, 31, 1)
        o.line(int(x), 32, int(x) + 8, 32, 1)
    # the ship: the worm's body streams out behind, the head sits in a glass bubble
    bob = int(2 * math.sin(t * 0.3))
    pts = [(46 - i * 4, 31 + bob + 3 * math.sin(t * 0.6 - i * 0.8)) for i in range(7)]
    worm(o, pts, 3, eyes=False)
    o.ellipse(46, 31 + bob, 10, 10, 1)
    o.ellipse(46, 31 + bob, 9, 9, 1)
    o.fill_rect(48, 29 + bob, 2, 2, 0)
    o.fill_rect(43, 29 + bob, 2, 2, 0)
    if t % 4 < 2:                                 # exhaust flicker
      o.line(8, 31 + bob, 0, 31 + bob, 1)
    # the explosion: rays and flying bits, then BOOM
    if t >= 46:
      k = t - 46
      r1 = 3 + k * 1.6
      for n in range(10):
        a = n * 0.628 + 0.2
        o.line(int(98 + r1 * math.cos(a)), int(30 + r1 * math.sin(a)),
               int(98 + (r1 + 8) * math.cos(a)), int(30 + (r1 + 8) * math.sin(a)), 1)
      for a, sp in self.debris:
        o.fill_rect(int(98 + k * sp * math.cos(a)), int(30 + k * sp * math.sin(a)), 2, 2, 1)
      if k < 24:
        center_big(o, "BOOM!", 56, 1)


SHOWS = [Name, Art]
