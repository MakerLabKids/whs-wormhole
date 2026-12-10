# Worm Guys: two shows for the bin's screen. Copy anything you like!
# Name: the name is typed one letter at a time with a blinking cursor; a typo (WORN) gets backspaced and fixed.
# Art:  two cool worm guys in sunglasses crawl up to each other and bonk heads: "BRO!"
import math
from showkit import *

TEAM = "Worm Guys"


class Name:
  name = "Worm Guys: typed out"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # Every step of the typing: (top line, bottom line, which line the cursor is on).
    # Each step is shown for 3 frames. The typo WORN is typed, noticed, and fixed.
    self.steps = [("", "", 0), ("", "", 0),
                  ("W", "", 0), ("WO", "", 0), ("WOR", "", 0), ("WORN", "", 0),
                  ("WORN", "", 0), ("WORN", "", 0), ("WORN", "", 0),       # "hmm, that's wrong..."
                  ("WOR", "", 0),                                          # backspace!
                  ("WORM", "", 0), ("WORM", "", 1),                        # fixed, then a new line
                  ("WORM", "G", 1), ("WORM", "GU", 1), ("WORM", "GUY", 1), ("WORM", "GUYS", 1)]

  def draw(self, o, t):
    n = min(t // 3, len(self.steps) - 1)         # which typing step we are on
    top, bottom, cur_line = self.steps[n]
    big_text(o, top, 16, 6, 3)                   # letters are 3 times bigger than the font
    big_text(o, bottom, 16, 34, 3)
    typing = n < len(self.steps) - 1
    blink_on = (t // 4) % 2 == 0
    if typing or blink_on:                       # the cursor: a block after the last letter
      text = bottom if cur_line == 1 else top
      cx = 16 + len(text) * 24
      cy = 34 if cur_line == 1 else 6
      o.fill_rect(cx + 1, cy, 10, 24, 1)


class Art:
  name = "Worm Guys: the bonk"
  frames = 80
  fps = 15

  def guy(self, o, hx, hy, heading, t):
    """One cool worm guy: head at (hx, hy), wiggling body, sunglasses and a smile."""
    wiggle_worm(o, hx, hy, 6, 6, 4, t * 0.7, 5, heading)
    o.fill_rect(hx - 5, hy - 4, 11, 4, 0)        # dark sunglasses
    o.vline(hx, hy - 4, 4, 1)                    # the bridge between the two lenses
    o.hline(hx - 2 + heading * 2, hy + 3, 4, 0)  # a little smile

  def draw(self, o, t):
    o.hline(0, 56, 128, 1)
    o.hline(0, 57, 128, 1)                       # the ground
    # walk in from both sides, bonk at frame 30, bounce back a little
    come = ease(progress(t, 0, 30))
    back = ease_out(progress(t, 33, 7))
    x = int(lerp(-10, 57, come) - 9 * back)      # the left guy's head
    self.guy(o, x, 46, 1, t)                     # the left guy faces right
    self.guy(o, 127 - x, 46, -1, t)              # the right guy is his mirror
    if t >= 31:                                  # the bonk: a starburst, then BRO!
      u = progress(t, 31, 8)
      for k in range(10):
        a = k * 0.628
        r1, r2 = 5 + 4 * u, 8 + 12 * ease_out(u)
        for d in (0, 1):                         # two lines side by side make it thick
          o.line(int(64 + r1 * math.cos(a)) + d, int(37 + r1 * math.sin(a) * 0.7),
                 int(64 + r2 * math.cos(a)) + d, int(37 + r2 * math.sin(a) * 0.7), 1)
    if t >= 38 and (t < 60 or (t // 3) % 2 == 0):
      center_big(o, "BRO!", 14, 3)


SHOWS = [Name, Art]
