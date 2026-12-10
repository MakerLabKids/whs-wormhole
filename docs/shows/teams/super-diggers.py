# Super Diggers: two shows for the bin's screen. Copy anything you like!
# Name: each letter is dug up: clods of soil fly out of a hole and the letter pops up from underground.
# Art:  a worm in a cape tunnels through the soil and digs up a shiny gem.
import math
from showkit import *

TEAM = "Super Diggers"


def pop_letter(o, ch, x, y, sx, base):
  """Draw letter ch with its top-left at (x, y), but only the part above the ground line 'base'."""
  for gx, gy in text_dots(ch, 0, 0, 1):
    top = y + gy * sx
    if top + sx <= base:
      o.fill_rect(int(x + gx * sx), int(top), sx, sx, 1)


class Name:
  name = "Super Diggers: dig it up"
  frames = 70
  fps = 15
  hold = 1500

  def __init__(self):
    r = Rand(4)
    # letter, left x, top y, scale, ground line, start frame, and three clods per letter
    self.letters = []
    n = 0
    for text, y, sx in (("SUPER", 6, 3), ("DIGGERS", 38, 2)):
      x0 = 64 - len(text) * 4 * sx
      for i in range(len(text)):
        clods = [(r.range(-2.5, 2.5), r.range(4.0, 7.0)) for _ in range(4)]
        self.letters.append((text[i], x0 + i * 8 * sx, y, sx, y + 8 * sx, n * 3, clods))
        n += 1

  def draw(self, o, t):
    for ch, x, y, sx, base, start, clods in self.letters:
      w = 8 * sx
      cx = x + w // 2
      k = t - start                                  # frames since this letter started digging
      if k < 0:
        continue
      # the letter rises out of the ground
      rise = ease_out(progress(k, 0, 12))
      pop_letter(o, ch, x, y + (1 - rise) * 8 * sx, sx, base)
      # a little hole in the ground under the letter
      if k < 22:
        o.ellipse(cx, base + 1, w // 2, 2, 1)
      # soil clods fly up and fall back down
      if k < 16:
        for vx, vy in clods:
          px = cx + vx * k * 0.8
          py = base - vy * k * 0.8 + 0.35 * k * k
          if py < base:
            o.fill_rect(int(px), int(py), 2, 2, 1)


class Art:
  name = "Super Diggers: tunnel to treasure"
  frames = 90
  fps = 15

  def __init__(self):
    r = Rand(13)
    self.soil = [(r.int(0, 127), r.int(24, 63)) for _ in range(110)]

  def tunnel_y(self, x):
    """The tunnel wavers up and down as it goes."""
    return 44 + 7 * math.sin(x * 0.07)

  def draw(self, o, t):
    # the sky: a sun, and the ground line
    o.ellipse(112, 9, 6, 6, 1, True)
    o.hline(0, 20, 128, 1)
    o.hline(0, 21, 128, 1)
    for x, y in self.soil:
      o.pixel(x, y, 1)
    head_x = min(8 + t * 1.3, 100)
    # the tunnel: dark circles along the path the worm has dug
    for x in range(0, int(head_x) + 6, 3):
      o.ellipse(x, int(self.tunnel_y(x)), 7, 7, 0, True)
    # the gem at the end of the tunnel
    gx, gy = 114, int(self.tunnel_y(114))
    o.ellipse(gx, gy, 7, 7, 0, True)
    o.line(gx - 5, gy, gx, gy - 6, 1)
    o.line(gx, gy - 6, gx + 5, gy, 1)
    o.line(gx + 5, gy, gx, gy + 6, 1)
    o.line(gx, gy + 6, gx - 5, gy, 1)
    o.hline(gx - 5, gy, 11, 1)
    # the worm: head first, body following the tunnel
    pts = []
    for i in range(7):
      x = head_x - i * 4.5
      pts.append((x, self.tunnel_y(x)))
    worm(o, pts, 4, eyes=False)
    hx, hy = int(pts[0][0]), int(pts[0][1])
    dot(o, hx, hy, 6)                          # a bigger head
    o.fill_rect(hx + 1, hy - 3, 3, 3, 0)       # two eyes
    o.fill_rect(hx - 3, hy - 3, 3, 3, 0)
    o.hline(hx - 2, hy + 2, 5, 0)              # and a grin
    # the cape flaps behind the head (with a dark edge so it shows)
    flap = int(3 * math.sin(t * 0.8))
    for j in range(5):
      o.line(hx - 3, hy - 3, hx - 15, hy - 9 + j * 3 + flap, 0)
    for j in range(5):
      o.line(hx - 3, hy - 4, hx - 14, hy - 10 + j * 2 + flap, 1)
    # clods of soil fly out in front of the head while digging
    if t < 72:
      for j in range(4):
        k = (t + j * 3) % 12
        o.fill_rect(int(hx + 6 + k * 1.2), int(hy - 3 - 3 * k + 0.4 * k * k), 2, 2, 1)
    # found it! the gem sparkles
    if head_x >= 100:
      s = (t - 70) % 8
      star(o, gx, gy - 12, 3 + s)
      star(o, gx - 14, gy - 4, 2 + s // 2)


SHOWS = [Name, Art]
