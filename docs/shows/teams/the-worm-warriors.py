# The Worm Warriors: two shows for the bin's screen. Copy anything you like!
# Name: a diagonal sword slash flashes across, the name slides together in the cut, then a shine glints along the letters.
# Art:  a worm knight slices a falling apple in half with its sword.
import math
from showkit import *

TEAM = "The Worm Warriors"


def side(x, y):
  """Which side of the slash a dot is on. The slash runs from the top right (127, 0) to the bottom left (0, 63)."""
  return x + 2 * y - 127          # below 0: upper left piece, above 0: lower right piece


class Name:
  name = "The Worm Warriors: sword slash"
  frames = 75
  fps = 15
  hold = 1500

  def __init__(self):
    # every dot of the name: two lines of fat letters (each dot is 2 wide and 3 tall)
    self.dots = text_dots("THE WORM", 0, 3, 2, 3) + text_dots("WARRIORS", 0, 34, 2, 3)

  def draw(self, o, t):
    # 1. the slash: a thick line zips from the top right to the bottom left
    if t <= 9:
      u = ease_out(progress(t, 0, 6))
      hx, hy = 127 - 127 * u, 63 * u
      for k in range(3):
        o.line(127 - k, 0, int(hx) - k, int(hy), 1)
      if t >= 6:                                     # flash: the whole cut glows wide for a moment
        for k in range(-4, 6):
          o.line(127 - k, 0, 0 - k, 63, 1)
      return
    # 2. the two halves of the name slide together; a thin cut stays between them
    gap = 0 + 16 * (1 - ease_out(progress(t, 10, 16)))
    dx, dy = int(gap * 0.45), int(gap * 0.9)
    for x, y in self.dots:
      s = 1 if side(x + 1, y + 1) > 0 else -1
      o.fill_rect(x + s * dx, y + s * dy, 2, 3, 1)
    # 3. a shine: a narrow dark stripe sweeps along the letters, with a sparkle
    if 36 <= t <= 60:
      c = lerp(-130, 250, progress(t, 36, 24))      # where the stripe is (on the same slant as the cut)
      for y in range(64):
        x0 = int(c + 127 - 2 * y)
        for x in range(x0 - 3, x0 + 4):
          if 0 <= x < 128 and o.pixel(x, y):
            o.pixel(x, y, 0)
      sx, sy = int(c + 127 - 2 * 20), 20           # sparkle where the stripe crosses the top line
      if 6 < sx < 121:
        o.line(sx - 6, sy, sx + 6, sy, 1); o.line(sx, sy - 6, sx, sy + 6, 1)
        o.line(sx - 3, sy - 3, sx + 3, sy + 3, 1); o.line(sx - 3, sy + 3, sx + 3, sy - 3, 1)


def half_apple(o, cx, cy, r, which):
  """Half an apple (which = -1 the left half, +1 the right half), drawn one row at a time."""
  for dy in range(-r, r + 1):
    w = int(r * math.sqrt(1 - (dy / float(r)) ** 2))
    if which < 0:
      o.hline(cx - w, cy + dy, w + 1, 1)
    else:
      o.hline(cx, cy + dy, w + 1, 1)


class Art:
  name = "The Worm Warriors: apple slice"
  frames = 80
  fps = 15

  def draw(self, o, t):
    k = t % 40                                       # the scene repeats every 40 frames
    o.hline(0, 58, 128, 1)                           # the ground
    for gx in range(4, 128, 12):
      o.line(gx, 58, gx - 1, 55, 1); o.line(gx, 58, gx + 1, 55, 1)
    # the knight worm: lunges forward at the moment of the slash
    lunge = 10 * ease(progress(k, 16, 6)) - 10 * ease(progress(k, 26, 10))
    hx, hy = 38 + lunge, 32
    pts = [(hx - i * 4, hy + 0.35 * i * i + 1.5 * math.sin(t * 0.3 + i)) for i in range(9)]
    worm(o, pts, 4)
    # helmet with a plume, and a dark slit for the eyes
    o.fill_rect(int(hx) - 6, int(hy) - 9, 13, 6, 1)
    o.line(int(hx), int(hy) - 8, int(hx) - 6, int(hy) - 15, 1)
    o.line(int(hx) + 1, int(hy) - 8, int(hx) - 5, int(hy) - 15, 1)
    o.hline(int(hx) - 2, int(hy) - 6, 8, 0)
    # the apple falls, waits, and gets sliced at frame 22
    cx, cy = 80, 30
    ay = lerp(-10, cy, ease_in(progress(k, 0, 16)))
    if k < 22:
      ay = int(ay)
      o.ellipse(cx, ay, 8, 8, 1, True)
      o.vline(cx, ay - 12, 5, 1)                      # the stem
      o.hline(cx + 1, ay - 11, 4, 1)                  # a leaf
    else:
      j = k - 22
      fall = int(0.15 * j * j)
      half_apple(o, cx - 1 - j, cy + fall, 8, -1)
      half_apple(o, cx + 1 + j, cy + fall, 8, 1)
    # the sword swings down from straight up, across the apple
    a = -1.6 + 1.9 * ease(progress(k, 16, 8)) - 1.0 * ease(progress(k, 28, 10))
    bx, by = hx + 6, hy + 4
    tx, ty = bx + 30 * math.cos(a), by + 30 * math.sin(a)
    o.line(int(bx), int(by), int(tx), int(ty), 1)
    o.line(int(bx), int(by) + 1, int(tx), int(ty) + 1, 1)
    o.line(int(bx - 3 * math.sin(a)), int(by + 3 * math.cos(a)), int(bx + 3 * math.sin(a)), int(by - 3 * math.cos(a)), 1)  # the guard
    # little lines flash where the sword cuts
    if 21 <= k <= 25:
      for s in range(5):
        ang = s * 1.26
        o.line(cx + int(10 * math.cos(ang)), cy + int(10 * math.sin(ang)), cx + int(16 * math.cos(ang)), cy + int(16 * math.sin(ang)), 1)


SHOWS = [Name, Art]
