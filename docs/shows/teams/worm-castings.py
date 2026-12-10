# Worm Castings: two shows for the bin's screen. Copy anything you like!
# Name: a worm crawls across each line and leaves the letters behind it as its trail.
# Art:  a worm eats an apple, leaves little piles of castings, and flowers grow from them.
import math
from showkit import *

TEAM = "Worm Castings"


def draw_worm(o, head_x, y, heading, t, r=3):
  """A worm with a dark outline so it shows up over lit letters. heading 1 = going right."""
  pts = [(head_x - heading * i * 5, y + 3 * math.sin(t * 0.8 + i * 0.9)) for i in range(7)]
  for px, py in reversed(pts):                       # the dark outline first
    dot(o, px, py, r + 2, 0)
  worm(o, pts, r)


class Name:
  name = "Worm Castings: the trail"
  frames = 85
  fps = 15
  hold = 1500

  def draw(self, o, t):
    # line 1 (WORM) is crawled over left to right, line 2 (CASTINGS) right to left
    head1 = lerp(-12, 140, progress(t, 0, 32))
    head2 = lerp(140, -12, progress(t, 36, 32))
    # a letter only shows once the worm has gone past it, so cut the rest away
    big_text(o, "WORM", 16, 8, 3)
    o.fill_rect(int(head1) - 4, 0, 140, 36, 0)
    # (the screen was cleared before, so the cut only needs to hide the letters ahead of the worm)
    if t >= 36:
      big_text(o, "CASTINGS", 0, 42, 2)
      o.fill_rect(0, 38, int(head2) + 4, 26, 0)
    if t < 36:
      draw_worm(o, head1, 20, 1, t)
    elif t < 70:
      draw_worm(o, head2, 50, -1, t)


class Art:
  name = "Worm Castings: grow"
  frames = 100
  fps = 15

  def __init__(self):
    # a pile drops at each x the first frame the worm's tail (30 dots behind its head) has passed it
    self.piles = []
    for px in (118, 98, 78, 58):
      for tt in range(100):
        if lerp(104, 22, progress(tt, 0, 70)) + 30 <= px:
          self.piles.append((px, tt))
          break

  def draw(self, o, t):
    ground = 58
    head_x = lerp(104, 22, progress(t, 0, 70))        # the worm crawls left toward the apple
    body_y = 49
    # the apple at the far left shrinks as the worm gets close, until just the core is left
    bite = progress(head_x, 40, -16)                  # 0 far away, 1 when the head is at the apple
    r = 7 - 4 * bite
    if bite < 1 or t < 70:
      dot(o, 11, 46, r)
      o.line(11, int(46 - r), 13, int(46 - r) - 4, 1)           # stem
      o.pixel(11, 46, 0)
    # the castings: a little pile drops where the tail is, then a flower grows from it
    tail_x = head_x + 30
    for px, drop in self.piles:
      if t < drop:
        continue
      size = ease_out(progress(t, drop, 6))
      o.ellipse(px, ground - 3, max(1, int(7 * size)), max(1, int(4 * size)), 1, True)
      o.pixel(px - 2, ground - 4, 0)
      o.pixel(px + 2, ground - 3, 0)
      g = ease_out(progress(t, drop + 6, 18))        # the flower grows up
      top = ground - 7 - 16 * g
      if g > 0:
        o.vline(px, int(top), int(ground - 7 - top), 1)
        if g > 0.5:
          o.line(px, int(top + 6), px + 4, int(top + 3), 1)       # a leaf
      if g > 0.9:                                    # the bloom: five dots round a dark middle
        for k in range(5):
          a = k * 1.2566 + t * 0.05
          dot(o, px + 4 * math.cos(a), top + 4 * math.sin(a), 2)
        o.fill_rect(px - 1, int(top) - 1, 3, 3, 0)
    # the worm itself (going left, so the body trails to the right)
    wiggle_worm(o, head_x, body_y, 7, 5, 2, t * 0.8, 3, heading=-1)
    # the ground
    o.hline(0, ground + 1, 128, 1)
    o.hline(0, ground + 2, 128, 1)

SHOWS = [Name, Art]
