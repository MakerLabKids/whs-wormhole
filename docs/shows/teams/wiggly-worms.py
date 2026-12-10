# Wiggly Worms: two shows for the bin's screen. Copy anything you like!
# Name: a sine wave travels through the letters, big at first, then calms down to flat.
# Art:  a four-worm wiggle race to the checkered line; the winner celebrates.
import math
from showkit import *

TEAM = "Wiggly Worms"


class Name:
  name = "Wiggly Worms: the wave"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # every letter: (letter, x, y of its top). Two lines, 16 wide and 24 tall each
    self.letters = []
    for i, ch in enumerate("WIGGLY"):
      self.letters.append((ch, 16 + i * 16, 8))
    for i, ch in enumerate("WORMS"):
      self.letters.append((ch, 24 + i * 16, 36))

  def draw(self, o, t):
    # how big the wave is: full for a while, then it calms down to nothing
    size = 6 * (1 - ease(progress(t, 25, 35)))
    # first the letters slide in from the sides so the show starts with something
    slide = 1 - ease_out(progress(t, 0, 12))
    for k, (ch, x, y) in enumerate(self.letters):
      wave = size * math.sin(x * 0.09 - t * 0.55)     # the wave moves right as t grows
      line = 0 if y < 20 else 1
      dx = slide * (-80 if line == 0 else 80)
      big_text(o, ch, x + dx, y + wave, 2, 2.5)


class Art:
  name = "Wiggly Worms: the race"
  frames = 90
  fps = 15

  def __init__(self):
    self.lanes = [8, 24, 40, 56]                    # y of each worm
    self.length = [62, 56, 50, 66]                  # frames each worm needs to finish: worm 3 wins

  def draw(self, o, t):
    # the finish line: two columns of black and white squares
    for y in range(0, 64, 4):
      o.fill_rect(113 + (y // 4 % 2) * 3, y, 3, 4, 1)
      o.fill_rect(116 - (y // 4 % 2) * 3, y, 3, 4, 0)
    for i, y in enumerate(self.lanes):
      p = progress(t, 6, self.length[i])             # how far along the race
      p = p + 0.03 * math.sin(t * 0.4 + i * 2)       # a little speeding up and slowing down
      p = clamp(p)
      x = 40 + 64 * p
      racing = p < 1
      amp = 3 if racing else 1
      wiggle_worm(o, x, y, 8, 5, amp, t * 0.9 + i, 3)
    # the winner (worm 3, in lane 3) gets WIN! and stars in the empty space on its left
    done = t - (6 + self.length[2])
    if done > 0:
      if done % 8 < 6:
        center_big(o, "WIN!", 40, 2, cx=30)
      jump = abs(math.sin(done * 0.35)) * 3
      star(o, 10, 22 - jump, 5)
      star(o, 50, 22 - jump, 5)

SHOWS = [Name, Art]
