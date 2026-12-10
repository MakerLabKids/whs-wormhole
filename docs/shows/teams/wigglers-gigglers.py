# Wigglers & Gigglers: two shows for the bin's screen. Copy anything you like!
# Name: the letters bounce in from above one after another, then the whole name giggles.
# Art:  two worms crack each other up: HA! HEE! pop up while they shake with laughter.
import math
from showkit import *

TEAM = "Wigglers & Gigglers"


class Name:
  name = "Wigglers & Gigglers: bounce and giggle"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # every letter remembers where it ends up: (letter, x, y)
    self.letters = []
    for text, y in (("WIGGLERS", 4), ("&", 25), ("GIGGLERS", 46)):
      x0 = 64 - len(text) * 8                  # centre the line (letters are 16 wide)
      for i in range(len(text)):
        self.letters.append((text[i], x0 + i * 16, y))

  def draw(self, o, t):
    r = Rand(t * 7 + 3)                        # a new tiny shake every frame
    for i in range(len(self.letters)):
      ch, x, y = self.letters[i]
      # each letter starts a little later than the one before
      u = progress(t, i * 2, 20)
      if u <= 0:
        continue
      # bounce(u) goes from 0 to 1 with little bounces, so the letter drops from above
      py = lerp(-20, y, bounce(u))
      px = x
      if u >= 1:
        # landed: giggle! a tiny random jiggle plus a hop that travels along the name
        px = x + r.int(-1, 1)
        py = y - int(2 * max(0, math.sin(t * 0.5 - i * 0.6)))
      big_text(o, ch, px, py, 2, 1.75)      # a little squashed so the 3 lines leave room top and bottom


class Art:
  name = "Wigglers & Gigglers: the joke"
  frames = 80
  fps = 15

  def draw(self, o, t):
    o.hline(0, 61, 128, 1)                     # the ground
    # two worms stand up and shake with laughter
    for k in range(2):
      base_x = 16 + k * 96
      pts = []
      for i in range(9):
        # the head (i = 0) shakes the most, the bottom stays put
        shake = 5 * (1 - i / 9.0) * math.sin(t * 0.9 + i * 0.5 + k * 2)
        pts.append((base_x + shake, 16 + i * 5))
      worm(o, pts, 5, eyes=False)
      hx, hy = int(pts[0][0]), int(pts[0][1])
      # happy closed eyes (two little roofs) and a big open mouth
      for ex in (-3, 3):
        o.line(hx + ex - 2, hy, hx + ex, hy - 2, 0)
        o.line(hx + ex, hy - 2, hx + ex + 2, hy, 0)
      o.ellipse(hx, hy + 3, 2, 2, 0, True)
      # a tear of joy slides down
      ty = hy + 1 + (t * 2 + k * 5) % 12
      o.pixel(hx + 6, ty, 1)
    # the joke words pop up in the middle, one after another
    words = ["HA", "HEE", "HO", "HAHA"]
    j = (t // 14) % 4
    u = overshoot(progress(t % 14, 0, 5))
    center_big(o, words[j], 28, 2 * u)
    # little laughing "ha" marks bounce under the word
    for n in range(3):
      yy = 46 - int(4 * abs(math.sin(t * 0.5 + n)))
      o.fill_rect(46 + n * 14, yy, 3, 3, 1)


SHOWS = [Name, Art]
