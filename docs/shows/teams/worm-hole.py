# Worm Hole: two shows for the bin's screen. Copy anything you like!
# Name: a whirlpool opens in the middle and the letters spiral out of it, spinning, to their places.
# Art:  a worm pokes out of its hole, looks around, follows a butterfly, then ducks back down.
import math
from showkit import *

TEAM = "Worm Hole"


class Name:
  name = "Worm Hole: spiral in"
  frames = 70
  fps = 15
  hold = 1500

  def __init__(self):
    # (letter, centre x, centre y) for WORM above HOLE, letters 24 wide
    self.letters = []
    for text, cy in (("WORM", 19), ("HOLE", 47)):
      for i in range(4):
        self.letters.append((text[i], 16 + i * 24 + 12, cy))

  def draw(self, o, t):
    # the vortex: three arms of dots that turn, shrinking away at the end
    size = 1 - progress(t, 40, 14)
    if size > 0:
      for arm in range(3):
        for k in range(18):
          a = arm * 2.09 + k * 0.33 - t * 0.35
          r = (3 + k * 3.4) * size
          o.fill_rect(int(64 + r * math.cos(a) * 1.5), int(32 + r * math.sin(a)), 2, 2, 1)
    # each letter swirls out from the centre, a bit later than the one before
    for i in range(len(self.letters)):
      ch, cx, cy = self.letters[i]
      u = ease_out(progress(t, 2 + i * 3, 34))
      if u <= 0:
        continue
      # turn the letter's place around the centre by an angle that shrinks to zero
      ang = (1 - u) * 6.0
      dx, dy = (cx - 64) * u, (cy - 32) * u
      px = 64 + dx * math.cos(ang) - dy * math.sin(ang)
      py = 32 + dx * math.sin(ang) + dy * math.cos(ang)
      center_big(o, ch, py, 0.7 + 2.3 * u, cx=px)


class Art:
  name = "Worm Hole: peek-a-boo"
  frames = 90
  fps = 15

  def __init__(self):
    # soil dots on the ground
    r = Rand(5)
    self.soil = [(r.int(0, 127), r.int(47, 63)) for _ in range(70)]

  def draw(self, o, t):
    # the sun, turning its rays
    o.ellipse(18, 12, 6, 6, 1, True)
    for k in range(8):
      a = k * 0.785 + t * 0.1
      o.line(int(18 + 9 * math.cos(a)), int(12 + 9 * math.sin(a)),
             int(18 + 13 * math.cos(a)), int(12 + 13 * math.sin(a)), 1)
    # the ground, with a dark hole in it
    o.hline(0, 44, 128, 1)
    for x, y in self.soil:
      o.pixel(x, y, 1)
    o.ellipse(64, 46, 18, 5, 0, True)
    o.ellipse(64, 46, 18, 5, 1)
    # the butterfly flies by from frame 28 to 62
    bx, by = 150 - (t - 28) * 3.6, 16 + 5 * math.sin(t * 0.3)
    if 28 <= t < 62:
      flap = 1 + 3 * abs(math.sin(t * 1.2))
      o.ellipse(int(bx - 3), int(by), int(flap), 3, 1, True)
      o.ellipse(int(bx + 3), int(by), int(flap), 3, 1, True)
      o.fill_rect(int(bx) - 1, int(by) - 3, 2, 7, 1)
    # the worm rises, looks around, then dives back down
    rise = 36 * ease(progress(t, 0, 18)) * (1 - ease(progress(t, 70, 14)))
    if rise >= 4:
      hy = int(44 - rise)
      sway = 3 * math.sin(t * 0.2)
      pts = []
      for i in range(9):
        y = hy + i * 5
        if y <= 44:
          pts.append((64 + sway * (1 - i / 9.0), y))
      worm(o, pts, 5, eyes=False)
      hx = int(pts[0][0])
      # eyes: dark circles with a lit dot that looks toward the butterfly (or left and right)
      if 28 <= t < 62:
        look = 1 if bx > hx else -1
      else:
        look = 1 if (t // 12) % 2 == 0 else -1
      for ex in (-3, 3):
        o.ellipse(hx + ex, hy - 1, 2, 2, 0, True)
        o.pixel(hx + ex + look, hy - 1, 1)
      o.hline(hx - 1, hy + 3, 3, 0)            # a tiny smile
    # rings spread out of the hole when the worm dives
    if 82 <= t < 90:
      o.ellipse(64, 46, 18 + (t - 82) * 3, 5 + (t - 82), 1)


SHOWS = [Name, Art]
