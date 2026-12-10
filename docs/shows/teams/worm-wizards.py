# Worm Wizards: two shows for the bin's screen. Copy anything you like!
# Name: every dot of the name flies in from a magic sparkle, then the name glows and twinkles.
# Art:  a worm in a wizard hat waves its wand, and stars burst out of it.
import math
from showkit import *

TEAM = "Worm Wizards"


class Name:
  name = "Worm Wizards: spell it out"
  frames = 70
  fps = 15
  hold = 1500                                    # the last frame stays 1.5 s

  def __init__(self):
    r = Rand(7)
    # where each dot ends up: two lines, big letters
    self.dots = text_dots("WORM", 32, 6, 2) + text_dots("WIZARDS", 8, 36, 2)
    # where each dot starts: all from one sparkle point at the wand tip, with a random delay
    self.delay = [r.int(0, 25) for _ in self.dots]

  def draw(self, o, t):
    sx, sy = 120, 60                             # the sparkle the dots fly out of
    for (x, y), d in zip(self.dots, self.delay):
      u = ease_out(progress(t, d, 18))
      if u <= 0:
        continue
      px, py = lerp(sx, x, u), lerp(sy, y, u)
      o.fill_rect(int(px), int(py), 2, 2, 1)
    if t < 40:                                   # the sparkle itself, spinning
      a = t * 0.6
      for k in range(4):
        o.line(sx, sy, int(sx + 6 * math.cos(a + k * 1.57)), int(sy + 6 * math.sin(a + k * 1.57)), 1)
    if t >= 48:                                  # done: twinkles over the letters
      r = Rand(t)
      for _ in range(4):
        x, y = r.int(4, 123), r.int(2, 61)
        o.pixel(x, y, 1); o.pixel(x - 1, y, 1); o.pixel(x + 1, y, 1); o.pixel(x, y - 1, 1); o.pixel(x, y + 1, 1)


class Art:
  name = "Worm Wizards: the wand"
  frames = 80
  fps = 15

  def draw(self, o, t):
    # the worm, standing up and swaying
    sway = 3 * math.sin(t * 0.25)
    pts = [(40 + sway * (1 - i / 7.0), 30 + i * 4) for i in range(8)]
    worm(o, pts, 4)
    hx, hy = pts[0]
    # the wizard hat: a tall triangle with a brim and a star
    o.fill_rect(int(hx - 10), int(hy - 7), 21, 3, 1)
    for i in range(18):
      half = int(9 * (1 - i / 18.0))
      o.hline(int(hx - half), int(hy - 8 - i), half * 2 + 1, 1)
    o.pixel(int(hx), int(hy - 14), 0); o.pixel(int(hx) - 1, int(hy - 14), 0); o.pixel(int(hx) + 1, int(hy - 14), 0)
    o.pixel(int(hx), int(hy - 15), 0); o.pixel(int(hx), int(hy - 13), 0)
    # the wand swings up every 40 frames
    k = t % 40
    a = -0.3 - 1.0 * ease(progress(k, 0, 10)) + 1.0 * ease(progress(k, 25, 12))
    wx, wy = hx + 6, hy + 12
    tx, ty = wx + 22 * math.cos(a), wy + 22 * math.sin(a)
    o.line(int(wx), int(wy), int(tx), int(ty), 1)
    o.line(int(wx), int(wy) + 1, int(tx), int(ty) + 1, 1)
    # stars burst out of the tip in a ring while the wand is up
    if 8 <= k < 34:
      u = (k - 8) / 26.0
      d = 4 + 22 * ease_out(u)
      for s in range(7):
        ang = s * 0.9 + u
        star(o, tx + d * math.cos(ang), ty + d * math.sin(ang) * 0.7, 2 + 3 * (1 - u))
    # its face: two eyes and a smile under the brim
    o.fill_rect(int(hx) - 3, int(hy) - 2, 2, 2, 0)
    o.fill_rect(int(hx) + 2, int(hy) - 2, 2, 2, 0)
    o.hline(int(hx) - 2, int(hy) + 2, 5, 0)

SHOWS = [Name, Art]
