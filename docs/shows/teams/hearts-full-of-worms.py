# Hearts Full of Worms: two shows for the bin's screen. Copy anything you like!
# Name: a heart floats up for every letter, pops, and leaves the letter behind.
# Art:  a big pulsing heart with worms wriggling around inside it.
import math
from showkit import *

TEAM = "Hearts Full of Worms"

LINES = (("HEARTS", 3), ("FULL OF", 22), ("WORMS", 41))     # each line of the name and its top y


class Name:
  name = "Hearts Full of Worms: pop!"
  frames = 85
  fps = 15
  hold = 1500

  def __init__(self):
    # make a list of letters: the letter, where it ends up (its centre), when its heart leaves
    self.letters = []
    n = 0
    for word, y in LINES:
      x0 = 64 - len(word) * 8
      for i, ch in enumerate(word):
        if ch != " ":
          self.letters.append((ch, x0 + i * 16, y, 2 + n * 3))
          n += 1
    self.rand = Rand(5)
    self.sway = [self.rand.range(0, 6.28) for _ in self.letters]

  def draw(self, o, t):
    for (ch, x, y, start), phase in zip(self.letters, self.sway):
      fly = 22                                    # frames a heart takes to float up
      pop = start + fly                           # the frame it pops
      if t >= pop:
        big_text(o, ch, x, y, 2)                  # the letter stays
      if t < pop and t >= start:
        u = ease(progress(t, start, fly))
        hx = x + 8 + 6 * math.sin(phase + u * 7)  # the heart sways side to side as it rises
        hy = lerp(72, y + 8, u)
        heart(o, hx, hy, 4)
      elif pop <= t < pop + 5:                    # the pop: little lines fly outward
        u = (t - pop) / 4.0
        for k in range(8):
          a = k * 0.785
          r1, r2 = 4 + 8 * u, 8 + 9 * u
          o.line(x + 8 + int(r1 * math.cos(a)), y + 8 + int(r1 * math.sin(a)),
                 x + 8 + int(r2 * math.cos(a)), y + 8 + int(r2 * math.sin(a)), 1)


class Art:
  name = "Hearts Full of Worms: heartbeat"
  frames = 60
  fps = 15

  def draw(self, o, t):
    beat = max(0, math.sin(t * 0.52))                          # the heart swells on every beat
    s = 28 + int(2 * beat)
    heart(o, 64, 27, s)                                        # a big lit heart...
    heart(o, 64, 26, s - 6, 0)                                 # ...with a dark hole inside it
    # worms wriggle in the hole (drawn lit, so they show up in the dark)
    for k in range(3):
      y = 19 + k * 8 + (k == 2) * 1
      x = 66 + 2 * math.sin(t * 0.25 + k * 2) - (k == 2) * 2
      wiggle_worm(o, x, y, 4, 4, 2, t * 0.5 + k, 2, 1 if k % 2 == 0 else -1)
    # two small hearts float up beside it
    for k in range(2):
      u = ((t + k * 30) % 60) / 60.0
      heart(o, 14 + k * 100, int(60 - 56 * u), 3)


SHOWS = [Name, Art]
