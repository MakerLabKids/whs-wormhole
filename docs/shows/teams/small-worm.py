# Small Worm: two shows for the bin's screen. Copy anything you like!
# Name: the name starts as a tiny speck in the middle and zooms up, shrinks playfully, then settles.
# Art:  a small inchworm inches up to a giant apple, takes bites, and gets a round happy belly.
import math
from showkit import *

TEAM = "Small Worm"


class Name:
  name = "Small Worm: zoom"
  frames = 75
  fps = 15
  hold = 1500

  def size(self, t):
    """How big the name is: 1.0 is full size."""
    if t < 32:
      return lerp(0.08, 1.04, ease_out(progress(t, 0, 32)))    # grow to full size
    if t < 46:
      return lerp(1.04, 0.7, ease(progress(t, 32, 14)))         # playfully shrink a bit
    return lerp(0.7, 1.0, ease_out(progress(t, 46, 14)))      # and settle at full size

  def draw(self, o, t):
    f = self.size(t)
    # each line is drawn around its own centre, 14 dots above or below the middle of the screen
    center_big(o, "SMALL", 32 - 14 * f, 3 * f)
    center_big(o, "WORM", 32 + 14 * f, 3 * f)


class Art:
  name = "Small Worm: the big apple"
  frames = 100
  fps = 15
  hold = 1000

  def inch(self, t):
    """The inchworm walk: returns (tail x, head x). It takes 9 frames per inch."""
    k = min(t // 9, 5)                           # which inch we are on (it stops after 5)
    p = 0.0 if t >= 45 else (t % 9) / 9.0
    start = 10 + 12 * k
    if p < 0.5:                                  # first the head stretches forward
      length = 8 + 12 * ease(p * 2)
      tail = start
    else:                                        # then the tail catches up
      length = 20 - 12 * ease((p - 0.5) * 2)
      tail = start + 12 * ease((p - 0.5) * 2)
    return tail, tail + length

  def draw(self, o, t):
    ground = 60
    o.hline(0, ground + 1, 128, 1)
    # the giant apple, with a stem and a leaf
    o.ellipse(102, 36, 22, 22, 1, True)
    o.rect(101, 8, 3, 8, 1, True)
    o.ellipse(112, 10, 6, 3, 1, True)
    o.ellipse(95, 28, 3, 6, 0, True)             # a shiny spot
    # bites come out of the apple's lower left edge
    bites = [(83, 52, 7, 50), (87, 45, 7, 62), (84, 38, 6, 74)]
    for bx, by, br, when in bites:
      if t >= when:
        o.ellipse(bx, by, br, br, 0, True)
    tail, head = self.inch(t)
    eat = progress(t, 50, 30)                    # the head moves in as it eats
    head += 6 * eat
    # the worm: 6 round parts from the head back to the tail
    full = 1 if t > 75 else 0                    # after eating, a round belly
    n = 6
    for i in range(n - 1, -1, -1):
      f = i / (n - 1.0)
      x = head - f * (head - tail)
      arch = (20 - (head - tail)) * 0.5          # the body humps up when it is short
      y = ground - 5 - arch * math.sin(math.pi * f)
      r = 4
      if i == 0:
        r = 5
      if full and i in (2, 3):
        r = 6
      dot(o, x, y, r)
    o.fill_rect(int(head) + 1, ground - 8, 2, 2, 0)  # an eye
    # happy hearts after the meal
    if t >= 78:
      u = progress(t, 78, 22)
      heart(o, 50, 42 - 20 * u, 5)
      if u > 0.4:
        heart(o, 66, 40 - 16 * (u - 0.4), 4)


SHOWS = [Name, Art]
