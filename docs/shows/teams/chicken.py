# Chicken: two shows for the bin's screen. Copy anything you like!
# Name: an egg wobbles, cracks, splits open, and the letters of CHICKEN pop out one by one.
# Art:  a chicken tries to peck a worm, but the worm ducks into its hole every time.
import math
from showkit import *

TEAM = "Chicken"

EGG_X, EGG_Y = 64, 42      # the middle of the egg
EGG_RX, EGG_RY = 16, 20    # how wide and tall it is
CUT = 46                   # the line where the egg will crack open


def zigzag(x):
  """The jagged crack: how far the crack line is above or below CUT at column x."""
  return abs((x % 12) - 6) - 3


def egg_part(o, dx, dy, slope, top_half, bottom_half):
  """Draw the egg column by column. top_half / bottom_half say which side of the crack to draw."""
  for x in range(EGG_X - EGG_RX, EGG_X + EGG_RX + 1):
    side = (x - EGG_X) / float(EGG_RX)
    h = int(EGG_RY * math.sqrt(1 - side * side))        # half the egg's height at this column
    y_top = EGG_Y - h
    y_bot = EGG_Y + h
    cut = CUT + zigzag(x)
    lean = int(slope * (x - EGG_X))                     # tilts the egg when it wobbles
    if top_half and cut > y_top:
      o.vline(x + dx, y_top + dy + lean, min(cut, y_bot) - y_top, 1)
    if bottom_half and cut < y_bot:
      o.vline(x + dx, max(cut, y_top) + lean + dy, y_bot - max(cut, y_top), 1)


class Name:
  name = "Chicken: hatching"
  frames = 85
  fps = 15
  hold = 1500

  def draw(self, o, t):
    word = "CHICKEN"
    split = progress(t, 30, 14)                           # 0 until the egg opens at frame 30
    # wobble: rocks left and right, faster and wider until it cracks
    rock = math.sin(t * 0.9) * (1 + 3 * progress(t, 0, 28)) if t < 30 else 0
    dx = int(rock)
    slope = rock * 0.04
    if t < 30:
      egg_part(o, dx, 0, slope, True, True)
      crack = progress(t, 14, 14)                         # the crack zigzags across
      for x in range(EGG_X - EGG_RX, int(EGG_X - EGG_RX + 2 * EGG_RX * crack)):
        o.pixel(x + dx, CUT + zigzag(x) + int(slope * (x - EGG_X)), 0)
        o.pixel(x + dx, CUT + zigzag(x) + 1 + int(slope * (x - EGG_X)), 0)
    else:
      egg_part(o, 0, 0, 0, False, True)                   # the bottom shell stays
      if split < 1:                                       # the top flies up and away
        egg_part(o, int(18 * split), int(-55 * ease_in(split)), -0.3 * split, True, False)
    # the letters hop out one at a time and land in a row
    for i in range(len(word)):
      u = progress(t, 32 + i * 4, 14)
      if u > 0:
        x = lerp(EGG_X, 8 + i * 16 + 8, ease_out(u)) - 8
        y = lerp(CUT, 22, ease_out(u)) - 20 * math.sin(math.pi * u) * (1 - u)
        big_text(o, word[i], x, y, 2)


class Art:
  name = "Chicken: peck and duck"
  frames = 90
  fps = 15

  def chicken(self, o, hx, hy, t):
    """A chicken facing right with its head at (hx, hy)."""
    o.ellipse(30, 40, 19, 12, 1, True)                    # the body
    o.line(14, 38, 5, 26, 1); o.line(15, 41, 3, 33, 1); o.line(14, 44, 3, 40, 1)   # tail feathers
    o.line(14, 37, 6, 26, 1); o.line(15, 40, 4, 33, 1)
    o.fill_rect(24, 52, 3, 7, 1); o.fill_rect(34, 52, 3, 7, 1)                      # legs
    o.fill_rect(21, 58, 8, 2, 1); o.fill_rect(31, 58, 8, 2, 1)                      # feet
    for i in range(7):                                    # the neck, a chain of dots from body to head
      u = i / 6.0
      dot(o, lerp(44, hx, u), lerp(34, hy, u), 4)
    dot(o, hx, hy, 7)                                     # the head
    o.fill_rect(hx + 6, hy - 1, 7, 3, 1)                  # the beak
    o.fill_rect(hx + 6, hy + 2, 4, 2, 1)
    o.fill_rect(hx + 1, hy - 4, 2, 2, 0)                  # the eye
    for k in range(3):                                    # the comb on top
      dot(o, hx - 4 + k * 4, hy - 9, 2)

  def draw(self, o, t):
    ground = 60
    o.hline(0, ground, 128, 1)
    k = t % 45                                            # two rounds of 45 frames
    # the chicken's head: idles and bobs, then pecks at the hole in a quick dive
    hx = 52 + 2 * math.sin(t * 0.3)
    hy = 22 + 2 * math.cos(t * 0.5)
    dive = ease_in(progress(k, 20, 6)) - ease(progress(k, 28, 8))
    hx = lerp(hx, 90, dive)
    hy = lerp(hy, 50, dive)
    self.chicken(o, int(hx), int(hy), t)
    # the worm's hole and the worm: it comes up, wiggles, then ducks just before the peck
    o.ellipse(106, ground + 1, 12, 3, 1, True)
    o.ellipse(106, ground, 7, 1, 0, True)
    rise = ease(progress(k, 4, 10)) - ease_in(progress(k, 20, 4))
    height = 22 * rise
    if height > 3:
      pts = []
      for i in range(int(height // 4) + 1):
        pts.append((106 + 3 * math.sin(t * 0.7 + i * 0.8), ground - 2 - height + i * 4))
      worm(o, pts, 3)
    # dust where the beak hits, and a question mark while the chicken is puzzled
    if 26 <= k < 32:
      for a in range(6):
        ang = a * 1.05
        o.pixel(int(96 + (k - 25) * 2 * math.cos(ang)), int(ground - 3 - (k - 25) * 2 * abs(math.sin(ang))), 1)
    if 34 <= k < 45:
      center_big(o, "?", 10, 2, None, int(hx) + 8)


SHOWS = [Name, Art]
