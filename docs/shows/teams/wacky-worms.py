# Wacky Worms: two shows for the bin's screen. Copy anything you like!
# Name: every letter does something different and silly (squash, flip, hop, spin, wobble), then settles.
# Art:  a crazy worm loops the loop in a figure eight, wearing a spinning propeller hat.
import math
from showkit import *

TEAM = "Wacky Worms"


def silly_letter(o, ch, cx, cy, sx, sy, wobble=0.0, phase=0.0):
  """Draw a letter centred on (cx, cy). sx, sy are the dot sizes (negative flips it).
  wobble > 0 makes each row slide sideways like jelly."""
  for gx, gy in text_dots(ch, 0, 0, 1):
    px = cx + (gx - 3.5) * sx + wobble * math.sin(phase + gy * 0.9)
    py = cy + (gy - 3.5) * sy
    w = int(abs(sx) + 0.999)
    h = int(abs(sy) + 0.999)
    o.fill_rect(int(px - w / 2.0), int(py - h / 2.0), w, h, 1)


class Name:
  name = "Wacky Worms: everyone is silly"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # letter, centre x, centre y, which silly trick it does
    self.letters = []
    tricks = [0, 1, 2, 3, 4, 3, 2, 0, 4, 1]
    n = 0
    for text, cy in (("WACKY", 19), ("WORMS", 47)):
      for i in range(5):
        self.letters.append((text[i], 8 + i * 24 + 12, cy, tricks[n]))
        n += 1

  def draw(self, o, t):
    for i in range(len(self.letters)):
      ch, cx, cy, trick = self.letters[i]
      tt = t - i * 2                             # each letter starts a bit later
      if tt < 0:
        tt = 0
      u = progress(tt, 0, 40)                    # 0 -> 1 while the trick happens
      calm = 1 - ease(progress(tt, 26, 14))      # 1 = full silliness, 0 = back to normal
      sx, sy, wob, hop = 3.0, 3.0, 0.0, 0
      if trick == 0:                             # squash: wide and flat, tall and thin
        sx = 3.0 * (1 + 0.8 * calm * math.sin(tt * 0.8))
        sy = 3.0 * (1 - 0.5 * calm * math.sin(tt * 0.8))
      elif trick == 1:                           # flip upside down, a whole turn
        sy = 3.0 * math.cos(2 * math.pi * ease(u))
        if abs(sy) < 0.6:
          sy = 0.6
      elif trick == 2:                           # hop up and down
        hop = -int(abs(math.sin(tt * 0.4)) * 12 * calm)
      elif trick == 3:                           # spin like a coin
        sx = 3.0 * math.cos(4 * math.pi * ease(u))
        if abs(sx) < 0.6:
          sx = 0.6
      else:                                      # wobble like jelly
        wob = 4 * calm
      silly_letter(o, ch, cx, cy + hop, sx, sy, wob, tt * 0.7)


class Art:
  name = "Wacky Worms: loop the loop"
  frames = 90
  fps = 15

  def path(self, a):
    """A figure-eight track around the screen. a is the angle along it."""
    return 64 + 46 * math.sin(a), 32 + 18 * math.sin(2 * a)

  def draw(self, o, t):
    a = t * 0.14 + 0.3
    # the body: 24 round segments that follow behind the head along the track
    pts = []
    for i in range(24):
      pts.append(self.path(a - i * 0.12))
    worm(o, pts, 4, eyes=False)
    hx, hy = int(pts[0][0]), int(pts[0][1])
    dot(o, hx, hy, 8)                          # a big round head
    # crazy eyes: two dark circles with lit dots that go round and round
    for ex in (-4, 4):
      o.ellipse(hx + ex, hy - 1, 3, 3, 0, True)
      o.pixel(hx + ex + int(2 * math.cos(t * 0.9)), hy - 1 + int(2 * math.sin(t * 0.9)), 1)
    # a tongue sticking out and wagging
    o.fill_rect(hx - 1 + int(2 * math.sin(t * 0.7)), hy + 5, 3, 3, 0)
    # the propeller hat: a stick and a spinning blade
    o.vline(hx, hy - 12, 6, 1)
    blade = 9 * math.cos(t * 1.3)
    o.line(hx - int(blade), hy - 13, hx + int(blade), hy - 13, 1)
    o.line(hx - int(blade), hy - 12, hx + int(blade), hy - 12, 1)
    # silly sparkles fall off the tail
    tx, ty = pts[23]
    for k in range(3):
      o.pixel(int(tx) + (t * 3 + k * 7) % 9 - 4, int(ty) + 6 + (t + k * 4) % 8, 1)


SHOWS = [Name, Art]
