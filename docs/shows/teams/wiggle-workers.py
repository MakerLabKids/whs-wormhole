# Wiggle Workers: two shows for the bin's screen. Copy anything you like!
# Name: a crane carries each letter in on its hook and lowers it into place with a little bounce.
# Art:  a worm in a hard hat builds a brick wall, tossing each brick up onto the stack.
import math
from showkit import *

TEAM = "Wiggle Workers"


def hard_hat(o, hx, hy):
  """A hard hat sitting on a head at (hx, hy): a dark patch first so the hat stands out, then the hat."""
  o.fill_rect(hx - 10, hy - 15, 21, 12, 0)
  o.ellipse(hx, hy - 6, 7, 6, 1, True)           # the dome
  o.fill_rect(hx - 9, hy - 5, 19, 2, 1)          # the brim
  o.fill_rect(hx + 1, hy + 1, 2, 2, 0)           # eye
  o.hline(hx + 1, hy + 5, 3, 0)                  # smile


class Name:
  name = "Wiggle Workers: crane crew"
  frames = 99
  fps = 18
  hold = 1800

  def __init__(self):
    # the bottom line first, so the crane drops the top line into empty space
    self.letters = []
    for line, y in (("WORKERS", 42), ("WIGGLE", 20)):
      x0 = (W - text_width(line, 2)) // 2
      for i, ch in enumerate(line):
        self.letters.append((ch, x0 + i * 16, y))

  def draw(self, o, t):
    n = len(self.letters)
    # the crane: a beam across the top and a mast on the right
    o.fill_rect(0, 0, 128, 2, 1)
    o.vline(124, 0, 64, 1)
    o.vline(127, 0, 64, 1)
    for y in range(0, 64, 8):
      o.line(124, y, 127, y + 8, 1)
    # each letter gets a 7-frame turn: 2 frames to fetch it, 5 to lower it
    k = max(0, min(n - 1, (t - 3) // 7))
    local = t - 3 - 7 * k
    for j in range(k):                           # the letters already in place
      ch, fx, fy = self.letters[j]
      big_text(o, ch, fx, fy, 2)
    ch, fx, fy = self.letters[k]
    cx = fx + 7                                  # the hook's x over this letter
    if k == 0:
      prev_x, prev_hy = 64, 4
    else:
      _, px, py = self.letters[k - 1]
      prev_x, prev_hy = px + 7, py - 3
    if local < 2:
      # fetching: slide along the beam and lift the empty hook
      u = ease(progress(local, 0, 2))
      tx, hy = lerp(prev_x, cx, u), lerp(prev_hy, 4, u)
    elif local < 7:
      # lowering the letter, bouncing when it lands
      top = lerp(7, fy, bounce(progress(local, 2, 5)))
      tx, hy = cx, top - 3
      big_text(o, ch, fx, top, 2)
    else:
      # the last letter is down: the hook rises away
      big_text(o, ch, fx, fy, 2)
      tx, hy = cx, lerp(fy - 3, 4, ease(progress(local, 7, 4)))
    tx, hy = int(tx), int(hy)
    o.fill_rect(tx - 4, 0, 9, 4, 1)              # the trolley on the beam
    o.vline(tx, 4, max(1, hy - 4), 1)            # the rope
    o.fill_rect(tx - 3, hy, 7, 3, 1)             # the hook block


class Art:
  name = "Wiggle Workers: brick wall"
  frames = 96
  fps = 15
  hold = 1200

  def brick(self, o, x, y, row):
    o.fill_rect(int(x), int(y), 24, 8, 1)
    o.vline(int(x) + (12 if row % 2 else 6), int(y), 8, 0)    # the mortar line

  def draw(self, o, t):
    cyc, k = t // 32, t % 32                     # three trips of 32 frames, one brick each
    o.hline(0, 60, 128, 1)
    o.hline(0, 62, 128, 1)
    # clouds drifting by
    for c in range(2):
      cx = (c * 70 + 90 - t) % 150 - 20
      o.ellipse(cx, 8 + c * 6, 9, 4, 1, True)
      o.ellipse(cx + 7, 5 + c * 6, 6, 4, 1, True)
    # the wall so far (the brick being tossed joins it once it lands)
    done = cyc + (1 if k >= 21 else 0)
    for j in range(done):
      self.brick(o, 100, 52 - 9 * j, j)
    # the worm: walks right with a brick, tosses it, hurries back
    if k < 14:
      hx = lerp(8, 70, k / 14.0)
    elif k < 21:
      hx = 70
    else:
      hx = lerp(70, 8, ease(progress(k, 21, 11)))
    hx = int(hx)
    hy = 53
    pts = [(hx - i * 5, hy + int(2 * math.sin(t * 0.7 - i * 0.9))) for i in range(8)]
    worm(o, pts, 5, eyes=False)
    hard_hat(o, hx, pts[0][1])
    # the brick: carried on the hat, then tossed in an arc onto the wall
    if k < 14:
      self.brick(o, hx - 12, pts[0][1] - 24, cyc)
    elif k < 21:
      u = ease(progress(k, 14, 7))
      bx = lerp(hx - 12, 100, u)
      by = lerp(pts[0][1] - 24, 52 - 9 * cyc, u) - 14 * math.sin(math.pi * u)
      self.brick(o, bx, by, cyc)
    # all done: plant a flag on the finished wall
    if t >= 90:
      o.vline(112, 12, 14, 1)
      o.fill_rect(113, 12, 9, 5, 1)

SHOWS = [Name, Art]
