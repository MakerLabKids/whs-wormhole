# Long Worm Sally: two shows for the bin's screen. Copy anything you like!
# Name: the name is written along Sally's very long body as she crawls past, then she curls up in a spiral.
# Art:  Sally, in a bow, is SO long that she takes the whole show to crawl across the screen.
import math
from showkit import *

TEAM = "Long Worm Sally"

BODY_TEXT = "LONG WORM SALLY"                 # written on the body
BODY_LEN = len(BODY_TEXT) * 16 + 14           # how long the body is (letters are 16 wide)


class Name:
  name = "Long Worm Sally: she is long"
  frames = 95
  fps = 15
  hold = 2000

  def __init__(self):
    # the three lines of the final name, and where each letter goes
    self.letters = []
    for text, y in (("LONG", 2), ("WORM", 24), ("SALLY", 46)):
      for i in range(len(text)):
        self.letters.append((text[i], 4 + i * 16, y))

  def draw(self, o, t):
    if t < 56:
      self.crawl(o, t)
    else:
      self.curl(o, t)

  def crawl(self, o, t):
    # head at the left, body trailing to the right; they crawl left across the whole screen
    xh = int(lerp(140, -BODY_LEN - 24, progress(t, 0, 54)))
    bob = int(2 * math.sin(t * 0.5))
    cy = 32 + bob
    # the body is a fat bar with the name cut out of it in dark letters
    o.rect(xh, cy - 11, BODY_LEN, 22, 1, True)
    big_text(o, BODY_TEXT, xh + 8, cy - 8, 2, c=0)
    o.ellipse(xh + BODY_LEN, cy, 11, 11, 1, True)     # the tail end, rounded
    # the head, with eyes looking where she is going
    o.ellipse(xh, cy, 13, 13, 1, True)
    for ey in (-6, 6):
      o.ellipse(xh - 4, cy + ey, 3, 3, 0, True)
      o.pixel(xh - 6, cy + ey, 1)
    o.hline(xh - 10, cy + 1, 4, 0)                    # a smile

  def curl(self, o, t):
    # Sally curls into a spiral at the right, from the outside in, head last
    u = ease(progress(t, 56, 22))
    total = 110
    shown = int(total * u)
    for k in range(shown):
      s = k / float(total)
      ang = s * 6.0 * math.pi + 3.0
      r = 21 * (1 - s) + 3
      x, y = 106 + r * math.cos(ang), 32 + r * math.sin(ang)
      if k == shown - 1:
        dot(o, x, y, 3)
        o.pixel(int(x) - 1, int(y) - 1, 0)
      else:
        dot(o, x, y, 2)
    # the name pops in, one letter after another
    for i in range(len(self.letters)):
      ch, x, y = self.letters[i]
      v = progress(t, 62 + i * 2, 5)
      if v > 0:
        center_big(o, ch, y + 8, 2 * overshoot(v), cx=x + 8)


class Art:
  name = "Long Worm Sally: so long!"
  frames = 90
  fps = 15

  def draw(self, o, t):
    # a ruler along the bottom: how long is she?
    o.hline(0, 62, 128, 1)
    for x in range(0, 128, 8):
      o.vline(x, 58, 4, 1)
    # Sally crawls right: head first, a very long wavy body behind (40 segments)
    # she crawls in, then stops with her whole body on screen for the last frames
    head_x = min(-4 + t * 2.3, 112)
    pts = []
    for i in range(40):
      x = head_x - i * 2.9
      pts.append((x, 32 + 12 * math.sin(t * 0.3 + i * 0.35)))
    worm(o, pts, 4, eyes=False)
    hx, hy = int(pts[0][0]), int(pts[0][1])
    # a bow on her head and happy eyes
    o.ellipse(hx - 3, hy - 8, 4, 3, 1, True)
    o.ellipse(hx + 5, hy - 8, 4, 3, 1, True)
    o.ellipse(hx - 3, hy - 8, 4, 3, 0)
    o.ellipse(hx + 5, hy - 8, 4, 3, 0)
    o.fill_rect(hx, hy - 9, 3, 3, 1)
    o.fill_rect(hx + 1, hy - 2, 2, 2, 0)
    o.fill_rect(hx + 5, hy - 2, 2, 2, 0)
    # "SO LONG!" waves goodbye at the top while she crawls on
    if t >= 60 or t % 20 < 14:
      center_big(o, "SO LONG!", 8, 1)


SHOWS = [Name, Art]
