# AZ Worms: two shows for the bin's screen. Copy anything you like!
# Name: a dot runs around the edge of every letter to trace its outline, then the letters fill in solid.
# Art:  an Arizona desert: a worm in a cowboy hat peeks out of the sand next to a cactus while a tumbleweed rolls by.
import math
from showkit import *

TEAM = "AZ Worms"


class Name:
  name = "AZ Worms: trace and fill"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # (word, left x, top y, size): AZ is huge, WORMS is big too
    self.letters = []                                   # one entry per letter
    for word, x0, y0, size in (("AZ", 32, 2, 4), ("WORMS", 4, 38, 3)):
      for i in range(len(word)):
        self.letters.append(self.make_letter(word[i], x0 + i * 8 * size, y0, size))

  def make_letter(self, ch, x, y, size):
    """Work out everything one letter needs: its solid blocks, and its edge dots in order around it."""
    blocks = text_dots(ch, x, y, size)                   # the top-left of each block of the letter
    lit = set()                                          # every lit pixel of the letter
    for bx, by in blocks:
      for dx in range(size):
        for dy in range(size):
          lit.add((bx + dx, by + dy))
    edge = []                                            # lit pixels that touch a dark pixel
    for px, py in sorted(lit):                           # sorted: a set's order can differ from run to run
      if (px - 1, py) not in lit or (px + 1, py) not in lit or (px, py - 1) not in lit or (px, py + 1) not in lit:
        edge.append((px, py))
    # sort the edge dots by their angle around the middle of the letter, starting at the top, going clockwise
    cx, cy = x + 4 * size, y + 4 * size
    def angle(p):
      a = math.atan2(p[0] - cx, -(p[1] - cy))            # 0 at the top, grows clockwise
      return a if a >= 0 else a + 6.2832
    edge.sort(key=angle)
    return blocks, edge, size

  def draw(self, o, t):
    trace = progress(t, 4, 30)                           # frames 4 to 34: the dot runs around
    fill = progress(t, 34, 18)                           # frames 34 to 52: the letters fill from top to bottom
    for blocks, edge, size in self.letters:
      shown = int(len(edge) * trace)
      for i in range(shown):                             # the outline drawn so far
        o.pixel(edge[i][0], edge[i][1], 1)
      if 0 < trace < 1 and shown > 0:                    # the dot that is running around
        px, py = edge[shown - 1]
        o.fill_rect(px - 1, py - 1, 3, 3, 1)
      if fill > 0:                                       # solid colour sweeps down the letter
        top = blocks[0][1]
        for bx, by in blocks:
          limit = top + fill * 8 * size                  # everything above this line is filled
          h = min(size, int(limit) - by)
          if h > 0:
            o.fill_rect(bx, by, size, h, 1)


class Art:
  name = "AZ Worms: desert cowboy"
  frames = 100
  fps = 15

  def draw(self, o, t):
    ground = 54
    # the sun with spinning rays
    o.ellipse(106, 13, 7, 7, 1, True)
    for k in range(10):
      a = t * 0.08 + k * 0.628
      o.line(int(106 + 10 * math.cos(a)), int(13 + 10 * math.sin(a)), int(106 + 14 * math.cos(a)), int(13 + 14 * math.sin(a)), 1)
    # the saguaro cactus: a tall trunk and two arms that bend up
    o.fill_rect(21, 14, 8, 42, 1)
    o.fill_rect(10, 30, 11, 4, 1)
    o.fill_rect(10, 20, 4, 14, 1)
    o.fill_rect(29, 38, 9, 4, 1)
    o.fill_rect(34, 28, 4, 14, 1)
    # the desert floor: a line and speckled sand
    o.hline(0, ground + 1, 128, 1)
    for x in range(0, 128, 4):
      o.pixel(x + (x // 4) % 3, ground + 5 + (x // 4) % 4, 1)
    # a hole in the sand and the worm peeking out of it
    o.ellipse(76, ground + 2, 10, 2, 1, True)
    o.ellipse(76, ground + 2, 6, 1, 0, True)
    up = ease(progress(t, 6, 20))                          # the worm rises out of the hole
    if t > 80:
      up = 1 - ease(progress(t, 80, 14))                   # and sinks back at the end
    height = 26 * up
    sway = math.sin(t * 0.2)
    pts = []
    n = int(height // 4) + 1
    for i in range(n):
      pts.append((76 + sway * 3 * (i / 6.0), ground - 2 - height + i * 4))
    if height > 3:
      worm(o, pts, 4)
      hx, hy = int(pts[0][0]), int(pts[0][1])
      tip = 0                                              # the hat tips up at frame 40..52
      if 40 <= t < 52:
        tip = -5 + 5 * abs(t - 46) // 6
      o.ellipse(hx, hy - 10 + tip, 5, 4, 1, True)           # the crown of the hat
      o.fill_rect(hx - 9, hy - 7 + tip, 19, 2, 1)          # the brim
      o.fill_rect(hx - 3, hy - 8 + tip, 7, 1, 0)           # a hat band
    # a tumbleweed rolls and bounces across, in front of everything
    tx = (t * 3 - 20) % 170 - 20
    ty = ground - 6 - abs(math.sin(t * 0.35)) * 8
    o.ellipse(int(tx), int(ty), 6, 6, 1)
    for k in range(3):
      a = t * 0.5 + k * 1.05
      o.line(int(tx - 6 * math.cos(a)), int(ty - 6 * math.sin(a)), int(tx + 6 * math.cos(a)), int(ty + 6 * math.sin(a)), 1)


SHOWS = [Name, Art]
