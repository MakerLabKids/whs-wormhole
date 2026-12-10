# Los Worms: two shows for the bin's screen. Copy anything you like!
# Name: three confetti fireworks burst and uncover the name, then confetti rains past it.
# Art:  a worm in a sombrero dances and shakes maracas under paper party flags, with music notes.
import math
from showkit import *

TEAM = "Los Worms"


def piece(o, x, y):
  """A confetti piece: a lit square with a dark edge so it shows up even on top of letters."""
  o.fill_rect(int(x) - 1, int(y) - 1, 4, 4, 0)
  o.fill_rect(int(x), int(y), 2, 2, 1)


class Name:
  name = "Los Worms: confetti burst"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    r = Rand(11)
    self.dots = text_dots("LOS", 28, 4, 3) + text_dots("WORMS", 4, 32, 3)
    # three fireworks: where, and the frame they burst
    self.bursts = [(34, 24, 10), (96, 40, 20), (64, 30, 30)]
    # each dot is uncovered when the nearest burst's wave reaches it
    self.show_at = []
    for (x, y) in self.dots:
      best = 999
      for (bx, by, b0) in self.bursts:
        d = math.sqrt((x - bx) * (x - bx) + (y - by) * (y - by))
        best = min(best, b0 + d / 6.0)
      self.show_at.append(best)
    # the confetti pieces that fly out of each burst: an angle and a speed
    self.parts = []
    for (bx, by, b0) in self.bursts:
      for i in range(16):
        a = i * 6.2832 / 16 + r.range(-0.2, 0.2)
        sp = r.range(22, 42)
        self.parts.append((bx, by, b0, math.cos(a) * sp, math.sin(a) * sp))
    # the confetti that falls past the name at the end: where, how fast, how high it starts
    self.rain = [(r.int(2, 124), r.range(1.8, 3.0), r.range(0, 16)) for _ in range(14)]

  def draw(self, o, t):
    # the letters: each dot appears once a burst has reached it
    for (x, y), when in zip(self.dots, self.show_at):
      if t >= when:
        o.fill_rect(int(x), int(y), 3, 3, 1)
    # the rockets climbing, then the confetti flying out
    for (bx, by, b0) in self.bursts:
      u = progress(t, b0 - 8, 8)
      if 0 < u < 1:
        o.vline(bx, int(lerp(63, by, ease_out(u))), 6, 1)
    for (bx, by, b0, dx, dy) in self.parts:
      u = progress(t, b0, 18)
      if 0 < u < 1:
        e = ease_out(u)
        piece(o, bx + dx * e, by + dy * e + 10 * u * u)
    # then it rains confetti
    if t >= 40:
      for (x, sp, y0) in self.rain:
        y = ((y0 - 12 + (t - 40) * sp + 14) % 80) - 14
        piece(o, x + 3 * math.sin(t * 0.3 + y0), y)


class Art:
  name = "Los Worms: fiesta dance"
  frames = 60
  fps = 15
  hold = 600

  def draw(self, o, t):
    # papel picado: a string of party flags that sway
    for x in range(0, 128, 2):
      o.pixel(x, 2 + int(5 * (1 - ((x - 64) / 64.0) ** 2)), 1)
    for i in range(8):
      fx = 8 + 16 * i
      top = 2 + int(5 * (1 - ((fx - 64) / 64.0) ** 2))
      sway = int(2 * math.sin(t * 0.3 + i))
      for r in range(9):
        w = 11 - int(r * 1.25)
        o.hline(fx - w // 2 + sway * r // 8, top + 1 + r, w, 1)
      if i % 2:
        o.fill_rect(fx - 1 + sway // 2, top + 3, 3, 3, 0)   # a hole to make it lacy
    # the worm sways side to side, bottom fixed, head swinging
    pts = []
    for i in range(9):
      pts.append((64 + 10 * math.sin(t * 0.35) * (1 - i / 8.0), 30 + i * 4))
    worm(o, pts, 5, eyes=False)
    hx, hy = int(pts[0][0]), int(pts[0][1])
    # face: eyes and a big smile
    o.fill_rect(hx - 3, hy, 2, 2, 0)
    o.fill_rect(hx + 2, hy, 2, 2, 0)
    o.hline(hx - 2, hy + 4, 5, 0)
    # the sombrero: a dark patch, a wide brim and a round crown with a dark band
    o.ellipse(hx, hy - 6, 17, 5, 0, True)
    o.ellipse(hx, hy - 9, 6, 6, 1, True)
    o.hline(hx - 6, hy - 7, 13, 0)
    o.ellipse(hx, hy - 5, 15, 3, 1, True)
    # arms with maracas, shaking opposite ways
    bx, by = int(pts[3][0]), int(pts[3][1])
    shake = 6 * math.sin(t * 1.2)
    for side, sg in ((-1, 1), (1, -1)):
      mx, my = int(bx + side * 20), int(by - 8 + sg * shake)
      o.line(bx, by, mx, my, 1)
      o.line(bx, by + 1, mx, my + 1, 1)
      o.ellipse(mx, my - 4, 4, 5, 1, True)
      o.pixel(mx - 1, my - 5, 0)
      o.pixel(mx + 1, my - 3, 0)
    # music notes float up on both sides
    for k in range(4):
      nx = 12 + (k % 2) * 100 + (k // 2) * 8
      ny = 58 - ((t * 2 + k * 14) % 56)
      if ny > 14:
        o.ellipse(nx, ny, 3, 2, 1, True)
        o.vline(nx + 2, ny - 8, 8, 1)
        o.hline(nx + 2, ny - 8, 4, 1)

SHOWS = [Name, Art]
