# Tree Central: two shows for the bin's screen. Copy anything you like!
# Name: leaves drift down, swaying side to side, and land to make the letters of the name.
# Art:  a worm feeds the soil, a tree grows up and leafs out, and an apple falls and bounces.
import math
from showkit import *

TEAM = "Tree Central"


class Name:
  name = "Tree Central: falling leaves"
  frames = 85
  fps = 15
  hold = 1500

  def __init__(self):
    r = Rand(11)
    # where every leaf ends up: the dots of two big lines of letters
    self.spots = text_dots("TREE", 32, 6, 2) + text_dots("CENTRAL", 8, 38, 2)
    self.delay = [r.int(0, 35) for _ in self.spots]        # when each leaf lets go
    self.phase = [r.range(0, 6.28) for _ in self.spots]    # each leaf sways in its own rhythm

  def leaf(self, o, x, y, flip):
    """A tumbling leaf: a plus shape or an x shape, so it looks like it is turning."""
    if flip:
      o.pixel(x, y, 1); o.pixel(x - 1, y - 1, 1); o.pixel(x + 2, y - 1, 1); o.pixel(x - 1, y + 2, 1); o.pixel(x + 2, y + 2, 1)
      o.fill_rect(x, y, 2, 2, 1)
    else:
      o.fill_rect(x - 1, y, 4, 2, 1)
      o.fill_rect(x, y - 1, 2, 4, 1)

  def draw(self, o, t):
    for (tx, ty), d, ph in zip(self.spots, self.delay, self.phase):
      u = progress(t, d, 30)
      if u <= 0:
        continue
      if u >= 1:
        o.fill_rect(tx, ty, 2, 2, 1)                       # landed: part of a letter
      else:
        sway = 10 * (1 - u) * math.sin(t * 0.35 + ph)      # drifting side to side, calmer near the end
        y = lerp(-4, ty, ease(u * 0.8 + 0.2 * u * u))      # falling, a little faster at the end
        self.leaf(o, int(tx + sway), int(y), (t + int(ph * 3)) % 4 < 2)


class Art:
  name = "Tree Central: grow, tree, grow"
  frames = 95
  fps = 15

  def draw(self, o, t):
    ground = 58
    o.hline(0, ground, 128, 1)
    for x in range(2, 128, 6):                             # specks of soil
      o.pixel(x, ground + 3 + (x // 6) % 3, 1)
    # the worm on the left feeds the soil: it wiggles along and drops compost beside the tree
    if t < 60:
      wiggle_worm(o, 30 + int(10 * math.sin(t * 0.15)), ground - 4, 6, 5, 2, t * 0.6, 3, 1)
      if t % 12 < 3:
        dot(o, 40 + t % 12 * 2, ground - 8 + t % 12 * 2, 1)
    # the trunk grows up
    h = int(36 * ease(progress(t, 6, 34)))
    o.fill_rect(60, ground - h, 8, h, 1)
    if h > 8:                                              # roots
      o.line(60, ground, 52, ground + 4, 1); o.line(67, ground, 76, ground + 4, 1)
    # two branches
    if t > 28:
      b = ease(progress(t, 28, 12))
      o.line(64, 34, int(64 - 14 * b), int(34 - 10 * b), 1); o.line(65, 34, int(65 - 14 * b), int(34 - 10 * b), 1)
      o.line(64, 30, int(64 + 14 * b), int(30 - 10 * b), 1); o.line(65, 30, int(65 + 14 * b), int(30 - 10 * b), 1)
    # leafy crown: round bunches pop in one after another
    bunches = [(64, 14, 13), (47, 22, 10), (81, 20, 10), (55, 8, 8), (74, 6, 7)]
    for i in range(len(bunches)):
      x, y, r = bunches[i]
      s = overshoot(progress(t, 38 + i * 5, 12))
      if s > 0:
        dot(o, x, y, r * s)
    # apples hang in the crown (dark dots)
    if t > 68:
      dot(o, 54, 24, 2, 0)
      dot(o, 80, 24, 2, 0)
      if t < 76:
        dot(o, 70, 18, 2, 0)
    # one apple falls out and bounces on the ground
    if t >= 76:
      u = progress(t, 76, 16)
      y = 18 + (ground - 22 - 18) * bounce(u)
      dot(o, 70, y, 3)
      o.pixel(70, int(y) - 1, 0)
    # when it lands the worm pops up to look
    if t >= 88:
      wiggle_worm(o, 92, ground - 4, 5, 5, 1, 0, 3, -1)


SHOWS = [Name, Art]
