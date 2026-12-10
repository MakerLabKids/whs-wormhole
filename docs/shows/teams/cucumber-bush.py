# Cucumber Bush: two shows for the bin's screen. Copy anything you like!
# Name: every letter sprouts out of a soil line and grows tall like a vine, then settles.
# Art:  a leafy cucumber bush; the cucumbers swell while a worm peeks out of the soil.
import math
from showkit import *

TEAM = "Cucumber Bush"


class Name:
  name = "Cucumber Bush: sprouting"
  frames = 75
  fps = 15
  hold = 1500

  def __init__(self):
    # every letter: (letter, left edge x, baseline y). Two lines, scale 2 (letters are 16 dots tall)
    self.letters = []
    for i, ch in enumerate("CUCUMBER"):
      self.letters.append((ch, i * 16, 27))
    for i, ch in enumerate("BUSH"):
      self.letters.append((ch, 32 + i * 16, 58))

  def draw(self, o, t):
    # the soil lines the letters grow out of
    for base in (28, 59):
      for x in range(0, 128, 4):
        o.pixel(x, base, 1)
        o.pixel(x + 2, base + 1, 1)
    for k, (ch, x, base) in enumerate(self.letters):
      start = k * 3                                  # each letter starts a little after the last
      u = progress(t, start, 24)
      if u <= 0:
        continue
      grow = overshoot(u)                            # shoots up a bit too far, then settles
      # the letter gets taller (sy) while its feet stay on the soil line
      height = 16 * grow
      big_text(o, ch, x, base - height, 2, 2 * grow)
      if u < 1:                                      # a tiny leaf on top while it is still growing
        top = int(base - height)
        o.line(x + 8, top, x + 13, top - 3, 1)
        o.line(x + 13, top - 3, x + 13, top, 1)


class Art:
  name = "Cucumber Bush: bush"
  frames = 90
  fps = 15

  def draw(self, o, t):
    grow = ease(progress(t, 0, 55))                  # the cucumbers swell from 0 to 1
    # a sun in the corner with turning rays
    o.ellipse(112, 10, 5, 5, 1, True)
    for k in range(8):
      a = t * 0.1 + k * math.pi / 4
      o.line(int(112 + 8 * math.cos(a)), int(10 + 8 * math.sin(a)), int(112 + 11 * math.cos(a)), int(10 + 11 * math.sin(a)), 1)
    # the worm peeks out of the soil on the left, sways, and ducks
    k = t % 45
    peek = ease(progress(k, 0, 10)) - ease(progress(k, 32, 10))
    pts = []
    for i in range(6):
      py = 57 - peek * 16 + i * 3
      if py <= 57:
        pts.append((14 + 3 * math.sin(t * 0.3 + i * 0.7) * (1 - i / 6.0), py))
    if peek > 0.05 and len(pts) > 1:
      worm(o, pts, 3)
    # the bush: a heap of round leaves with dark veins, sitting on the soil
    leaves = [(64, 22, 15), (44, 28, 11), (84, 28, 11), (54, 14, 10), (74, 14, 10), (30, 31, 8), (98, 31, 8)]
    sway = 1.5 * math.sin(t * 0.2)
    for lx, ly, r in leaves:
      o.ellipse(int(lx + sway * (1 - ly / 40.0)), ly, r, r, 1, True)
    for lx, ly, r in leaves:
      x = int(lx + sway * (1 - ly / 40.0))
      o.line(x - r // 2, ly + r // 2, x + r // 2, ly - r // 2, 0)
    o.rect(62, 30, 4, 28, 1, True)                   # the main stem
    # the cucumbers hang below: dark outline, lit body, dark stripes
    for cx in (30, 47, 81, 98):
      length = 4 + 15 * grow
      cy = 38 + length / 2
      o.ellipse(cx, int(cy), 6, int(length / 2) + 2, 0, True)
      o.ellipse(cx, int(cy), 4, int(length / 2), 1, True)
      if length > 12:
        o.vline(cx - 1, int(cy - length / 4), int(length / 2), 0)
        o.vline(cx + 2, int(cy - length / 4), int(length / 2), 0)
    # the soil along the bottom
    o.hline(0, 58, 128, 1)
    o.hline(0, 59, 128, 1)
    r = Rand(5)
    for _ in range(26):
      o.pixel(r.int(0, 127), r.int(61, 63), 1)
    # a sparkle when the cucumbers are done
    if t >= 58 and (t // 4) % 2 == 0:
      for sx, sy in ((38, 50), (90, 50)):
        o.hline(sx - 3, sy, 7, 1)
        o.vline(sx, sy - 3, 7, 1)

SHOWS = [Name, Art]
