# The Casting Pros: two shows for the bin's screen. Copy anything you like!
# Name: a fishing line reels the letters in one by one from off-screen right, then the name sits on the waves.
# Art:  a worm in a fishing hat casts a line, the bobber dips, and it reels in... an old boot.
import math
from showkit import *

TEAM = "The Casting Pros"


def waves(o, t, y0, rows):
  """Rows of little rolling waves across the bottom."""
  for r in range(rows):
    for x in range(0, 128, 2):
      y = y0 + r * 6 + int(1.6 * math.sin(x * 0.18 + t * 0.4 + r * 2))
      o.fill_rect(x, y, 2, 2, 1)


class Name:
  name = "The Casting Pros: reel it in"
  frames = 72
  fps = 15
  hold = 1800

  def __init__(self):
    # every letter with its final spot: three lines, big letters (scale 2)
    self.letters = []
    for row, line in enumerate(["THE", "CASTING", "PROS"]):
      x0 = (W - text_width(line, 2)) // 2
      for i, ch in enumerate(line):
        self.letters.append((ch, x0 + i * 16, 3 + row * 18))

  def draw(self, o, t):
    for n, (ch, fx, fy) in enumerate(self.letters):
      start = 4 + n * 4                          # each letter is reeled in 4 frames after the last
      u = progress(t, start, 9)
      if u <= 0:
        continue
      x = lerp(135, fx, ease(u))                 # slides in from off-screen right
      big_text(o, ch, x, fy, 2)
      if u < 1:
        # the fishing line runs from the letter off to the right, with a little hook
        hx = int(x) + 14
        o.hline(hx, fy + 8, 128 - hx, 1)
        o.vline(hx, fy + 8, 5, 1)
        o.hline(hx - 2, fy + 12, 3, 1)
    waves(o, t, 58, 1)


class Art:
  name = "The Casting Pros: the big catch"
  frames = 90
  fps = 15
  hold = 1200

  def draw(self, o, t):
    wx, wy = 96, 44                              # where the bobber lands in the water
    # the worm stands on the dock and fishes
    o.fill_rect(0, 44, 34, 3, 1)
    o.vline(4, 47, 17, 1)
    o.vline(28, 47, 17, 1)
    pts = [(14 + int(3 * math.sin(t * 0.25 + i * 1.1)), 41 - i * 5) for i in range(7)]
    worm(o, pts, 3, eyes=False)
    hx, hy = pts[0]
    # fisherman's hat: a dark patch, then the crown and the brim
    o.fill_rect(hx - 8, hy - 8, 17, 8, 0)
    o.fill_rect(hx - 4, hy - 8, 9, 4, 1)
    o.fill_rect(hx - 8, hy - 4, 17, 2, 1)
    o.fill_rect(hx + 1, hy, 2, 2, 0)             # eye
    o.hline(hx - 1, hy + 3, 4, 0)                # smile
    # the rod swings back and forward to cast
    a = lerp(-2.0, -0.7, ease(progress(t, 0, 10)))
    bx0, by0 = hx + 4, hy + 6
    tx, ty = int(bx0 + 30 * math.cos(a)), int(by0 + 30 * math.sin(a))
    o.line(bx0, by0, tx, ty, 1)
    o.line(bx0, by0 + 1, tx, ty + 1, 1)
    # the bobber: flies out in an arc, floats, dips twice, then is pulled home
    fly = progress(t, 8, 12)
    reel = ease(progress(t, 64, 24))
    if t < 20:
      bx = lerp(tx, wx, fly)
      by = lerp(ty, wy, fly) - 22 * math.sin(math.pi * fly)
    else:
      bx = lerp(wx, tx + 4, reel)
      by = wy + 1.5 * math.sin(t * 0.5)
      by += 7 * abs(math.sin(math.pi * progress(t, 50, 10) * 2))   # two dips: a bite!
      by = lerp(by, ty + 8, reel) - 14 * math.sin(math.pi * reel)
    bx, by = int(bx), int(by)
    o.line(tx, ty, bx, by - 3, 1)                # line from the rod to the bobber
    o.ellipse(bx, by, 3, 3, 1, True)
    o.vline(bx, by - 7, 4, 1)
    o.hline(bx - 2, by, 5, 0)
    # the catch: an old boot hangs under the bobber once it is yanked up
    if t >= 64:
      o.vline(bx, by + 3, 8, 1)
      o.fill_rect(bx - 3, by + 11, 7, 10, 1)       # the boot's leg
      o.fill_rect(bx - 3, by + 17, 14, 5, 1)       # and its foot
      o.hline(bx - 3, by + 11, 7, 0)               # the opening at the top
      o.hline(bx - 1, by + 14, 3, 0)               # laces
      o.hline(bx - 1, by + 16, 3, 0)
    # water and ripples
    waves(o, t, 50, 2)
    if 18 <= t < 34 or 50 <= t < 62:
      r = (t - 18) if t < 34 else (t - 50)
      o.ellipse(wx, wy + 3, 3 + r, 1 + r // 3, 1)

SHOWS = [Name, Art]
