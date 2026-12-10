# The Soil Squad: two shows for the bin's screen. Copy anything you like!
# Name: the letters march in from the left in step (bobbing up and down), halt, and click their heels.
# Art:  three helmeted worm soldiers march over the soil, one carrying a flag.
import math
from showkit import *

TEAM = "The Soil Squad"


class Name:
  name = "The Soil Squad: march and halt"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # two lines of letters: (letter, final x, final y, scale)
    self.letters = []
    for text, y, sx in (("THE SOIL", 6, 2), ("SQUAD", 30, 3)):
      x0 = 64 - len(text) * 4 * sx
      for i in range(len(text)):
        self.letters.append((text[i], x0 + i * 8 * sx, y, sx, 0 if sx == 2 else 8))

  def draw(self, o, t):
    for ch, x, y, sx, wait in self.letters:
      # the line marches in at a steady speed (straight line, no easing: soldiers do not slow down)
      march = progress(t, wait, 40)
      px = x - 150 * (1 - march)
      py = y
      if 0 < march < 1:
        # every letter bobs in step: up on each footfall
        py = y - int(3 * abs(math.sin(t * 0.8)))
      # halt! then click the heels twice (everybody jumps together)
      for hop_at in (52, 58):
        if hop_at <= t < hop_at + 3:
          py = y - (3 if t == hop_at + 1 else 1)
      big_text(o, ch, px, py, sx)


class Art:
  name = "The Soil Squad: on parade"
  frames = 60
  fps = 15

  def __init__(self):
    # pebbles in the soil, spread over the ground
    r = Rand(11)
    self.pebbles = [(r.int(0, 127), r.int(56, 62)) for _ in range(26)]

  def soldier(self, o, x, bob, flag):
    # a worm standing up: the head at the top, four round segments below
    head_y = 22 + bob
    pts = [(x, head_y + i * 6) for i in range(5)]
    worm(o, pts, 4, eyes=False)
    hx = x
    # the helmet: a dome, with a dark line between it and the face
    o.ellipse(hx, head_y - 3, 6, 5, 1, True)
    o.hline(hx - 7, head_y - 1, 15, 0)
    o.vline(hx, head_y - 10, 3, 1)
    # two eyes looking forward
    o.fill_rect(hx - 3, head_y + 1, 2, 2, 0)
    o.fill_rect(hx + 1, head_y + 1, 2, 2, 0)
    # a shovel on the shoulder (a line with a blade) or a flag on a pole
    if flag:
      o.vline(hx + 8, head_y - 12, 30, 1)
      wave = int(2 * math.sin(self.t * 0.5))
      o.fill_rect(hx + 9, head_y - 12, 14, 8, 1)
      o.hline(hx + 9, head_y - 8 + wave, 14, 0)
    else:
      o.line(hx + 6, head_y + 16, hx + 11, head_y - 4, 1)
      o.line(hx + 7, head_y + 16, hx + 12, head_y - 4, 1)
      o.fill_rect(hx + 9, head_y - 8, 6, 5, 1)

  def draw(self, o, t):
    self.t = t
    # the ground slides left as the squad marches right
    o.hline(0, 54, 128, 1)
    o.hline(0, 55, 128, 1)
    for px, py in self.pebbles:
      x = (px - t * 3) % 128
      o.fill_rect(x, py, 2, 2, 1)
    # three soldiers bob up and down together, in step
    bob = -int(2 * abs(math.sin(t * 0.8)))
    self.soldier(o, 22, bob, False)
    self.soldier(o, 62, bob, True)
    self.soldier(o, 102, bob, False)
    # little "left, right" dust puffs behind the feet
    for n in range(3):
      puff = (t * 2 + n * 9) % 24
      if puff < 12:
        o.pixel(10 - puff // 2 + n * 40, 52 - puff // 3, 1)


SHOWS = [Name, Art]
