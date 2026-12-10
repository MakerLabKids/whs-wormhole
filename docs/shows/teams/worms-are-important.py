# Worms are Important: two shows for the bin's screen. Copy anything you like!
# Name: breaking-news style: the name flashes, a banner slides in, IMPORTANT is underlined and gets a "!" bounce.
# Art:  a king worm with a sparkling crown, sunburst rays behind it, and little worms bowing.
import math
from showkit import *

TEAM = "Worms are Important"


class Name:
  name = "Worms are Important: breaking news"
  frames = 70
  fps = 15
  hold = 1800

  def draw(self, o, t):
    # the name flashes on and off for the first 16 frames, then stays lit
    if t >= 16 or (t // 2) % 2 == 0:
      big_text(o, "WORMS ARE", 8, 4, 1.5, 2)
      big_text(o, "IMPORTANT", 8, 24, 1.5, 2)
    # the underline draws itself under IMPORTANT, left to right
    w = int(110 * ease(progress(t, 26, 12)))
    o.fill_rect(10, 43, w, 3, 1)
    # the exclamation mark drops in and bounces
    if t >= 34:
      hop = abs(math.sin(progress(t, 34, 30) * 9.42)) * (1 - progress(t, 34, 30))   # three hops, each smaller
      big_text(o, "!", 111, 24 - 7 * hop, 2)
    # the banner slides in from the left: lit bar, dark letters
    slide = int(-128 * (1 - ease(progress(t, 8, 12))))
    if slide > -120:
      o.fill_rect(slide, 50, 128, 14, 1)
      o.text("BREAKING NEWS", slide + 12, 53, 0)
    # little blinking lights at the banner's ends, like a news alert
    if t >= 20 and slide == 0 and (t // 3) % 2 == 0:
      o.fill_rect(slide + 3, 54, 4, 6, 0)
      o.fill_rect(slide + 121, 54, 4, 6, 0)


class Art:
  name = "Worms are Important: the king"
  frames = 80
  fps = 15
  hold = 800

  def draw(self, o, t):
    cx, cy = 64, 30                              # the king's head
    # sunburst rays turning slowly behind the king
    for k in range(12):
      a = k * 0.5236 + t * 0.04
      o.line(int(cx + 22 * math.cos(a)), int(cy + 22 * math.sin(a)), int(cx + 40 * math.cos(a)), int(cy + 40 * math.sin(a)), 1)
      o.line(int(cx + 22 * math.cos(a)) + 1, int(cy + 22 * math.sin(a)), int(cx + 40 * math.cos(a)) + 1, int(cy + 40 * math.sin(a)), 1)
    # the king worm, rising from the bottom, swaying a little (a dark outline first)
    pts = [(cx + 3 * math.sin(t * 0.2) * (1 - i / 7.0), cy + i * 5) for i in range(8)]
    worm(o, pts, 7, 0, eyes=False)
    worm(o, pts, 5, eyes=False)
    hx, hy = int(pts[0][0]), int(pts[0][1])
    o.fill_rect(hx - 3, hy - 1, 2, 3, 0)         # eyes
    o.fill_rect(hx + 2, hy - 1, 2, 3, 0)
    o.hline(hx - 2, hy + 4, 5, 0)                # smile
    # the crown: a dark patch, a band, and three points with little jewels
    o.fill_rect(hx - 9, hy - 14, 19, 12, 0)
    o.fill_rect(hx - 7, hy - 8, 15, 5, 1)
    for k in range(3):
      mid = hx - 6 + k * 6                       # the middle of each point
      for r in range(6):
        half = (5 - r) // 2
        o.hline(mid - half, hy - 8 - r, half * 2 + 1, 1)
    o.pixel(hx - 5, hy - 6, 0)
    o.pixel(hx, hy - 6, 0)
    o.pixel(hx + 5, hy - 6, 0)
    # sparkles twinkle around the crown
    r = Rand(t // 3)
    for _ in range(3):
      sx, sy = r.int(hx - 24, hx + 24), r.int(hy - 24, hy - 6)
      o.hline(sx - 2, sy, 5, 1)
      o.vline(sx, sy - 2, 5, 1)
    # little worms on both sides bow to the king, in turn
    for side in (-1, 1):
      bow = max(0, math.sin(t * 0.3 + (0 if side < 0 else 2)))
      base = cx + side * 42
      sp = [(base - side * int(8 * bow * (1 - i / 4.0)), 60 - i * 5) for i in range(5)]
      worm(o, sp, 3, 0, eyes=False)
      worm(o, sp, 2)

SHOWS = [Name, Art]
