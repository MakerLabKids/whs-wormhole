# Soil & Nutrients: two shows for the bin's screen. Copy anything you like!
# Name: venetian blinds open from the top down to show the name, then the "&" pulses.
# Art:  a worm in the soil sends N, P and K nutrients to the roots, and a seedling grows a flower.
import math
from showkit import *

TEAM = "Soil & Nutrients"


class Name:
  name = "Soil & Nutrients: open the blinds"
  frames = 80
  fps = 15
  hold = 1500

  def draw(self, o, t):
    # the name, drawn complete. The blinds are drawn over it afterwards.
    big_text(o, "SOIL", 2, 2, 3)
    big_text(o, "NUTRIENTS", 1, 34, 1.75, 3)
    # the "&" breathes bigger and smaller once the blinds are open
    s = 3.0
    if t >= 42:
      s = 3.0 + 0.5 * (0.5 - 0.5 * math.cos((t - 42) * 0.5))
    big_text(o, "&", 112 - 4 * s, 14 - 4 * s, s)
    # eight blinds, each 8 rows tall; each opens a little after the one above it
    for k in range(8):
      y = k * 8
      u = ease(progress(t, 4 + k * 2, 20))
      cover = int(8 * (1 - u) + 0.5)
      if cover > 0:
        o.fill_rect(0, y, 128, cover, 0)        # the slat hides what is behind it
        o.hline(0, y + cover - 1, 128, 1)       # the lit edge of the slat


class Art:
  name = "Soil & Nutrients: feed the roots"
  frames = 90
  fps = 15
  hold = 1200

  def draw(self, o, t):
    ground = 36
    # the sun, with rays that spin slowly
    o.ellipse(14, 13, 6, 6, 1, True)
    for k in range(8):
      a = k * 0.785 + t * 0.05
      o.line(int(14 + 9 * math.cos(a)), int(13 + 9 * math.sin(a)), int(14 + 13 * math.cos(a)), int(13 + 13 * math.sin(a)), 1)
    # the soil: a thick top line and scattered specks
    o.fill_rect(0, ground, 128, 2, 1)
    r = Rand(9)
    for _ in range(40):
      o.pixel(r.int(1, 126), r.int(ground + 4, 62), 1)
    # the seedling grows from frame 10 to 60
    px = 100
    h = int(20 * ease(progress(t, 10, 50)))
    o.fill_rect(px - 1, ground - h, 3, h, 1)    # stem
    if h > 10:
      o.ellipse(px - 6, ground - 10, 5, 2, 1, True)    # lower leaves
      o.ellipse(px + 6, ground - 10, 5, 2, 1, True)
    if h > 16:
      o.ellipse(px - 5, ground - 19, 4, 2, 1, True)
      o.ellipse(px + 5, ground - 19, 4, 2, 1, True)
    if t >= 62:
      # a flower on top: five petals around a dark middle
      fy = ground - h - 4
      big = min(1.0, (t - 62) / 6.0)
      for k in range(5):
        a = k * 1.2566 - 1.57 + t * 0.03
        o.ellipse(int(px + 6 * big * math.cos(a)), int(fy + 6 * big * math.sin(a)), 3, 3, 1, True)
      o.ellipse(px, fy, 3, 3, 0, True)
    # roots spread down under the plant
    o.line(px, ground + 1, px - 10, ground + 14, 1)
    o.line(px, ground + 1, px + 10, ground + 14, 1)
    o.line(px, ground + 1, px, ground + 18, 1)
    o.line(px - 10, ground + 14, px - 16, ground + 20, 1)
    # the worm crawls back and forth in the soil (dark outline first so it stands out)
    wx = 40 + 14 * math.sin(t * 0.1)
    pts = [(wx - i * 5, 56 + 2 * math.sin(t * 0.5 + i * 0.9)) for i in range(7)]
    worm(o, pts, 5, 0, eyes=False)
    worm(o, pts, 3)
    # nutrients N, P, K ride from the worm to the roots, one after another
    for k, letter in enumerate("NPK"):
      u = (t * 0.022 + k / 3.0) % 1.0
      x = lerp(wx + 12, px - 14, u)
      y = 39 + 2 * math.sin(u * 9)
      o.fill_rect(int(x) - 1, int(y) - 1, 10, 10, 0)
      o.text(letter, int(x), int(y), 1)

SHOWS = [Name, Art]
