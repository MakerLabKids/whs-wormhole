# The Wigglers: two shows for the bin's screen. Copy anything you like!
# Name: every letter wiggles side to side on its own rhythm, then calms down until it is still.
# Art:  four worms dance in a row, bobbing and swaying, with music notes floating up.
import math
from showkit import *

TEAM = "The Wigglers"


class Name:
  name = "The Wigglers: wiggle wiggle"
  frames = 80
  fps = 15
  hold = 1500

  def draw(self, o, t):
    # how big the wiggle is: full size at the start, calming to zero around frame 62
    amount = 5 * (1 - ease(progress(t, 34, 28)))
    lines = [("THE", 1, 1, 0), ("WIGG", 3, 10, 3), ("LERS", 3, 36, 7)]   # (letters, size, y, first letter number)
    for word, size, y, first in lines:
      x0 = 64 - len(word) * 8 * size // 2
      for i in range(len(word)):
        n = first + i
        sway = amount * math.sin(t * 0.55 + n * 1.1)          # each letter has its own timing
        bob = amount * 0.4 * math.cos(t * 0.55 + n * 1.1)     # and a tiny up and down
        big_text(o, word[i], x0 + i * 8 * size + sway, y + bob, size)


class Art:
  name = "The Wigglers: worm dance party"
  frames = 90
  fps = 15

  def note(self, o, x, y):
    """A music note: a round head and a stem."""
    o.ellipse(int(x), int(y), 3, 2, 1, True)
    o.vline(int(x) + 2, int(y) - 9, 10, 1)
    o.hline(int(x) + 2, int(y) - 9, 4, 1)

  def draw(self, o, t):
    ground = 62
    o.hline(0, ground, 128, 1)
    for k in range(4):
      cx = 18 + k * 30
      bob = abs(math.sin(t * 0.3 + k * 0.9)) * 6       # the worms hop one after another
      tall = 9 + (k % 2)                               # two heights
      pts = []
      for i in range(tall):
        sway = 6 * math.sin(t * 0.45 + k * 1.3 + i * 0.6) * (i / float(tall))   # more sway near the head
        pts.append((cx + sway, ground - 3 - i * 4 - bob * (i / float(tall))))
      pts.reverse()                                    # worm() wants the head first
      worm(o, pts, 3)
    # three notes float up between the dancers and wrap around
    for k in range(3):
      u = ((t + k * 30) % 90) / 90.0
      self.note(o, 36 + k * 30 + 5 * math.sin(u * 12), 52 - 46 * u)


SHOWS = [Name, Art]
