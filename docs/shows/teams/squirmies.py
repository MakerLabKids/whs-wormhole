# Squirmies: two shows for the bin's screen. Copy anything you like!
# Name: every dot of every letter is a tiny worm that squirms along a wavy path and crawls into place.
# Art:  a worm race! Five squirmies wriggle toward the finish line and the winner gets a star.
import math
from showkit import *

TEAM = "Squirmies"


class Name:
  name = "Squirmies: squirm in"
  frames = 85
  fps = 15
  hold = 1800

  def __init__(self):
    r = Rand(5)
    self.dots = []      # (x, y, which letter, where it starts from, wave offset)
    # one line: 9 letters, each 14 px wide (scale 1.75 across, 3.5 down), centred on the screen
    letters = [(ch, 1 + n * 14, 18) for n, ch in enumerate("SQUIRMIES")]
    for n, (ch, lx, ly) in enumerate(letters):
      side = -1 if n % 2 == 0 else 1             # letters come from the left or the right, taking turns
      for x, y in text_dots(ch, lx, ly, 1.75, 3.5):
        self.dots.append((int(x), int(y), n, side * r.int(40, 80), r.range(0, 6.28)))

  def draw(self, o, t):
    for x, y, n, far, wave in self.dots:
      u = progress(t, n * 4, 34)                 # each letter starts a little later than the one before
      e = ease_out(u)
      px = x + far * (1 - e)                     # slide in from far away
      # squirm: a wave up and down that gets smaller as the dot arrives
      py = y + 7 * math.sin(u * 14 + wave + px * 0.1) * (1 - e)
      if u >= 1:
        o.fill_rect(x, y, 2, 4, 1)
      elif u > 0:
        # a tiny worm dot jitters as it crawls (one pixel this way or that)
        j = (t + x + y) % 3 - 1
        o.fill_rect(int(px) + j, int(py), 2, 3, 1)
    if t >= 72:                                  # settled: one letter shimmies at a time
      n = (t - 72) % 9
      for x, y, m, far, wave in self.dots:
        if m == n:
          o.fill_rect(x, y, 2, 4, 0)
          o.fill_rect(x, y + (1 if t % 2 else -1), 2, 4, 1)


class Art:
  name = "Squirmies: the big race"
  frames = 95
  fps = 15
  hold = 1000

  def draw(self, o, t):
    # the finish line: a checkered strip at the right
    for k in range(8):
      o.fill_rect(118, k * 8 + (k % 2) * 4, 4, 4, 1)
      o.fill_rect(122, k * 8 + 4 - (k % 2) * 4, 4, 4, 1)
    speeds = [1.35, 1.0, 1.15, 0.9, 1.05]      # the first worm is the fast one
    for i in range(5):
      y = 7 + i * 12
      x = 12 + speeds[i] * t * 1.1
      stop = 112 if i == 0 else 104              # the others run out of puff before the line
      x = min(x, stop)
      # worm: its body is a wave that travels along it
      wiggle_worm(o, x, y, 8, 4, 2.5, -t * 0.9 + i, 2)
    # the winner is the top worm: WIN! pops up with stars in the empty space on the left
    if t >= 70:
      grow = overshoot(progress(t, 70, 10))
      center_big(o, "WIN!", 36, 2 * grow, cx=38)
      star(o, 14, 16 + 3 * math.sin(t * 0.6), 7)
      star(o, 62, 54 - 3 * math.sin(t * 0.6), 7)


SHOWS = [Name, Art]
