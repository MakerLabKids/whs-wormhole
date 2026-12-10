# The Worm Pro Bros: two shows for the bin's screen. Copy anything you like!
# Name: flip cards! Each letter is a card that flips over (blank back, then the letter), domino style.
# Art:  two worm bros in shades and headbands lift dumbbells, taking turns, and shout PRO.
import math
from showkit import *

TEAM = "The Worm Pro Bros"


class Name:
  name = "Worm Pro Bros: flip cards"
  frames = 70
  fps = 15
  hold = 1800

  def __init__(self):
    # one card per letter: (character, centre x, top y, when it flips)
    self.cards = []
    n = 0
    for row, line in enumerate(["THE WORM", "PRO BROS"]):
      for i, ch in enumerate(line):
        if ch != " ":
          self.cards.append((ch, i * 16 + 8, 8 + row * 29, 4 + n * 2.5))
          n += 1

  def draw(self, o, t):
    for ch, cx, y, start in self.cards:
      u = progress(t, start, 14)                  # 0 = back showing, 1 = flipped
      width = abs(math.cos(u * math.pi))          # 1 -> 0 -> 1 as the card turns over
      if u < 0.5:
        # the blank back of the card: a box with a dotted middle
        w = int(14 * width)
        if w >= 1:
          o.fill_rect(cx - w // 2, y, w, 18, 1)
          if w > 6:
            o.fill_rect(cx - w // 2 + 2, y + 2, w - 4, 14, 0)
            o.fill_rect(cx - 1, y + 8, 2, 2, 1)
      else:
        # the front: the letter, squeezed to the same width
        sx = max(0.3, 2 * width)
        big_text(o, ch, cx - 8 * sx / 2, y + 1, sx, 2)


class Art:
  name = "Worm Pro Bros: gym time"
  frames = 90
  fps = 15
  hold = 800

  def bro(self, o, x, lift, phase):
    """One worm bro standing at x, pushing a dumbbell up by lift (0..1)."""
    hy = int(44 - 14 * lift)                       # the head goes up when he lifts
    pts = []
    for i in range(8):
      pts.append((int(x + 3 * math.sin(phase + i * 0.7) * i / 7.0), hy + i * 3))
    worm(o, pts, 5, eyes=False)
    hx = pts[0][0]
    # cool shades (dark box with a shine) and a headband (dark stripe)
    o.fill_rect(hx - 5, hy - 1, 11, 4, 0)
    o.pixel(hx - 4, hy, 1)
    o.hline(hx - 5, hy - 4, 11, 0)
    # the dumbbell above his head: a bar with a heavy plate at each end
    by = hy - 9 - int(4 * lift)
    o.fill_rect(hx - 14, by, 29, 2, 1)
    o.fill_rect(hx - 17, by - 5, 6, 12, 1)
    o.fill_rect(hx + 12, by - 5, 6, 12, 1)
    # sweat flies off when he strains
    if lift > 0.8:
      o.fill_rect(hx + 9, hy + 2, 2, 2, 1)
      o.fill_rect(hx - 10, hy + 5, 2, 2, 1)

  def draw(self, o, t):
    a = 0.5 - 0.5 * math.cos(t * 0.35)             # one bro's lift, 0..1
    b = 0.5 - 0.5 * math.cos(t * 0.35 + math.pi)   # the other lifts when this one rests
    self.bro(o, 22, a, t * 0.3)
    self.bro(o, 106, b, t * 0.3 + 2)
    # the floor
    o.hline(0, 63, 128, 1)
    # the middle: a star blinks, then the word PRO pops in between the bros
    if t < 40:
      star(o, 64, 30, 6 + 2 * math.sin(t * 0.5))
    else:
      grow = ease_out(progress(t, 40, 8))
      center_big(o, "PRO", 30, 2 * grow)


SHOWS = [Name, Art]
