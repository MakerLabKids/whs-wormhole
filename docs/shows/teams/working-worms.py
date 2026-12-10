# Working Worms: two shows for the bin's screen. Copy anything you like!
# Name: the letters ride in on two moving conveyor belts (one each way) and stop in place, then hop in a wave.
# Art:  a worm in a hard hat pushes a wheelbarrow of soil along the ground.
import math
from showkit import *

TEAM = "Working Worms"


def belt(o, y, shift):
  """A conveyor belt: a top and bottom edge, tread marks that slide by `shift`, and a roller at each end."""
  o.hline(6, y, 116, 1)
  o.hline(6, y + 6, 116, 1)
  for x in range(-8, 128, 8):                    # tread marks
    tx = int(x + shift) % 128
    if 8 < tx < 118:
      o.vline(tx, y + 1, 5, 1)
  for rx in (6, 121):                            # rollers: a ring with a spoke that turns
    o.ellipse(rx, y + 3, 4, 4, 1, False)
    a = shift * 0.4
    o.line(rx, y + 3, rx + int(3 * math.cos(a)), y + 3 + int(3 * math.sin(a)), 1)


class Name:
  name = "Working Worms: conveyor belt"
  frames = 75
  fps = 15
  hold = 1500

  def draw(self, o, t):
    # how far the belts still have to carry the letters: starts far away, slows to 0 (the belt stops)
    far = 150 * (1 - ease_out(progress(t, 0, 48)))
    # line 1 slides in from the right, line 2 from the left
    for line, (word, y, dirn) in enumerate((("WORKING", 6, 1), ("WORMS", 36, -1))):
      x0 = 64 - len(word) * 8          # the word, centred, at scale 2 (each letter is 16 wide)
      belt(o, y + 17, dirn * far)
      for i, ch in enumerate(word):
        x = x0 + i * 16 + dirn * far
        hop = 0
        if t >= 52:                    # when the belts stop, the letters hop in a little wave
          hop = int(3 * max(0, math.sin((t - 52) * 0.5 - i * 0.7 - line)))
        if -16 < x < 128:
          big_text(o, ch, int(x), y - hop, 2)


class Art:
  name = "Working Worms: wheelbarrow"
  frames = 60
  fps = 15

  def draw(self, o, t):
    ground = 52
    o.hline(0, ground, 128, 1)
    # rocks and grass slide past to show the worm is walking (a worm walks...)
    for i in range(5):
      x = (i * 34 - t * 3) % 150 - 10
      o.ellipse(int(x), ground + 5, 3, 2, 1, False)
    for i in range(3):
      x = (i * 52 + 20 - t * 3) % 150 - 10
      o.line(int(x), ground, int(x) - 2, ground - 4, 1); o.line(int(x), ground, int(x) + 2, ground - 4, 1)
    # the worm: its body bumps along, head up front on the left of the barrow
    bob = int(2 * math.sin(t * 0.6))
    hx, hy = 40, 36 + bob
    pts = [(hx - i * 4.5, hy + 2 * i + 2 * math.sin(t * 0.6 - i)) for i in range(6)]
    worm(o, pts, 4)
    # hard hat
    o.fill_rect(hx - 6, hy - 9, 13, 5, 1)
    o.hline(hx - 8, hy - 5, 17, 1)
    # the wheelbarrow: a tray, a wheel, two handles to the worm
    bx = 76
    o.line(hx + 6, hy + 6, bx - 4, ground - 18 + bob, 1)           # handle
    o.line(hx + 6, hy + 7, bx - 4, ground - 17 + bob, 1)
    for i in range(14):                                            # the tray, wide at the top
      o.hline(bx - 6 + i // 2, ground - 20 + i + bob, 36 - i, 1)
    for k in range(6):                                             # the pile of soil on top
      o.ellipse(bx + 4 + k * 5, ground - 22 + bob - (k % 2) * 2, 3, 3, 1, True)
    wx = bx + 12
    o.ellipse(wx, ground - 6, 6, 6, 1, False)                      # the wheel...
    o.ellipse(wx, ground - 6, 5, 5, 1, False)
    a = t * 0.7
    for s in range(3):                                             # ...with turning spokes
      o.line(wx - int(5 * math.cos(a + s * 1.05)), ground - 6 - int(5 * math.sin(a + s * 1.05)),
             wx + int(5 * math.cos(a + s * 1.05)), ground - 6 + int(5 * math.sin(a + s * 1.05)), 1)
    # sweat drops flying off the worm
    for s in range(2):
      u = ((t + s * 10) % 20) / 20.0
      o.ellipse(int(hx - 12 - 8 * u), int(hy - 8 - 6 * u + 14 * u * u), 1, 1, 1, True)


SHOWS = [Name, Art]
