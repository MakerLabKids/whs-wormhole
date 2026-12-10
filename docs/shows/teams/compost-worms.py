# Compost Worms: two shows for the bin's screen. Copy anything you like!
# Name: the name dissolves in dot by dot, like compost turning into soil.
# Art:  scraps drop into a compost bin, the pile steams, and worms munch it into soil.
import math
from showkit import *

TEAM = "Compost Worms"


class Name:
  name = "Compost Worms: dissolve"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    r = Rand(11)
    # every block of the letters: (x, y, size). COMPOST is scale 2, WORMS scale 3
    self.blocks = []
    for x, y in text_dots("COMPOST", 8, 10, 2):
      self.blocks.append((x, y, 2))
    for x, y in text_dots("WORMS", 4, 34, 3):
      self.blocks.append((x, y, 3))
    # each block gets a random moment to start filling in
    self.start = [r.int(0, 44) for _ in self.blocks]

  def draw(self, o, t):
    # the noise: random specks of "soil" that thin out as the name fills in
    r = Rand(t * 31 + 5)
    for _ in range(int(60 * (1 - progress(t, 0, 52)))):
      o.pixel(r.int(0, 127), r.int(0, 63), 1)
    for (x, y, size), s in zip(self.blocks, self.start):
      if t < s:
        continue
      if t < s + 6:
        o.fill_rect(x + size // 2, y + size // 2, 1, 1, 1)         # first just a dot in the middle
      else:
        o.fill_rect(x, y, size, size, 1)                          # then the whole block


class Art:
  name = "Compost Worms: the bin"
  frames = 90
  fps = 15

  def __init__(self):
    # three scraps fall in: (x, kind, frame it starts falling)
    self.scraps = [(40, "apple", 4), (64, "peel", 24), (88, "leaf", 44)]

  def scrap(self, o, kind, x, y, r):
    """A scrap of food, r is how much is left (1 = whole, 0 = gone)."""
    k = max(1, int(5 * r))
    if kind == "apple":
      dot(o, x, y, k)
      o.pixel(x, y - k, 0)
    elif kind == "peel":
      o.ellipse(x, y, k + 3, k, 1, False)
      o.ellipse(x, y, max(1, k + 2), max(1, k - 1), 1, True)
    else:
      o.line(x - k - 1, y + k, x + k + 1, y - k, 1)
      o.line(x - k - 1, y + k - 1, x + k + 1, y - k - 1, 1)
      o.ellipse(x, y, k, max(1, k // 2 + 1), 1, True)

  def draw(self, o, t):
    top = 42 - 6 * progress(t, 4, 60)               # the pile slowly rises
    # the bin: two walls and a floor
    o.rect(14, 22, 100, 40, 1, False)
    o.rect(15, 22, 98, 39, 1, False)
    # the pile: a checkered fill, so worms can be seen on it
    for y in range(int(top), 60):
      for x in range(17, 112):
        if (x + y) % 2 == 0:
          o.pixel(x, y, 1)
    # scraps fall in, then sink and shrink as they are eaten
    for x, kind, start in self.scraps:
      u = progress(t, start, 14)
      if u <= 0:
        continue
      fall = ease_in(u)
      y = lerp(4, top - 2, fall)
      eaten = progress(t, start + 14, 24)
      if eaten < 1:
        self.scrap(o, kind, x, int(y + 6 * eaten), 1 - eaten)
    # two worms wiggle through the pile, with a dark outline
    for wx, wy, ph in ((44, 54, 0.0), (82, 50, 2.0)):
      pts = [(wx + i * 4, wy + 3 * math.sin(t * 0.5 + ph + i * 0.8)) for i in range(8)]
      for px, py in reversed(pts):
        dot(o, px, py, 4, 0)
      worm(o, pts, 2)
    # steam wobbles up out of the bin
    for k in range(5):
      sx = 30 + k * 17
      for j in range(4):
        y = 18 - j * 5 - (t % 10) * 0.5
        o.pixel(int(sx + 3 * math.sin(t * 0.3 + j + k)), int(y), 1)
        o.pixel(int(sx + 3 * math.sin(t * 0.3 + j + k)) + 1, int(y), 1)

SHOWS = [Name, Art]
