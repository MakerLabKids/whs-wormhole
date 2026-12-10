# Playboi Wormi: two shows for the bin's screen. Copy anything you like!
# Name: a build-up, then the beat drops: the letters pump to the beat while equalizer bars bounce underneath.
# Art:  a cool DJ worm in sunglasses nods behind a spinning record, with music notes.
import math
from showkit import *

TEAM = "Playboi Wormi"

DROP = 22                                    # the frame where the beat drops
BEAT = 8                                     # frames between beats


def bars(o, t, power):
  """Equalizer bars along the bottom. power (0..1) says how tall they can get."""
  for i in range(16):
    wave = 0.5 + 0.5 * math.sin(t * 0.7 + i * 1.3 + 0.8 * math.sin(i * 2.1))
    h = 2 + int(power * 10 * wave)
    o.fill_rect(i * 8 + 1, 63 - h, 6, h, 1)


class Name:
  name = "Playboi Wormi: beat drop"
  frames = 80
  fps = 15
  hold = 1500

  def draw(self, o, t):
    if t < DROP:
      # build-up: the name is small and blinks faster and faster, the bars rise
      if t % max(2, 8 - t // 3) < 2 or t > 16:
        center_big(o, "PLAYBOI", 24, 1)
        center_big(o, "WORMI", 36, 1)
      bars(o, t, t / float(DROP) * 0.8)
      return
    if t == DROP:                            # the drop: one bright flash
      o.fill_rect(0, 0, 128, 64, 1)
      return
    # after the drop: on every beat the letters pump bigger, then shrink back
    phase = ((t - DROP) % BEAT) / float(BEAT)
    pump = (1 - phase) * (1 - phase)
    center_big(o, "PLAYBOI", 13, 2 + 0.15 * pump, 2 + 0.8 * pump)
    center_big(o, "WORMI", 36, 2 + 0.6 * pump, 2 + 0.8 * pump)
    bars(o, t, 1.0)


def sunglasses(o, cx, cy):
  """Two dark lenses (cut out of the lit head) and a bridge."""
  o.fill_rect(cx - 8, cy - 2, 7, 4, 0)
  o.fill_rect(cx + 1, cy - 2, 7, 4, 0)
  o.hline(cx - 1, cy - 2, 2, 0)
  o.pixel(cx - 8, cy - 2, 1); o.pixel(cx + 7, cy - 2, 1)       # rounded corners


class Art:
  name = "Playboi Wormi: DJ set"
  frames = 60
  fps = 15

  def draw(self, o, t):
    beat = ((t % BEAT) / float(BEAT))
    pump = (1 - beat) * (1 - beat)
    # the worm behind the decks, nodding on the beat
    nod = int(3 * pump)
    hx, hy = 64, 18 + nod
    for i in range(1, 6):
      dot(o, hx + 0 * i, hy + 4 + i * 5, 6)
    dot(o, hx, hy, 9)
    sunglasses(o, hx, hy - 1)
    o.hline(hx - 3, hy + 5, 7, 0)                                 # a cool smile
    o.pixel(hx - 4, hy + 4, 0); o.pixel(hx + 4, hy + 4, 0)
    # headphones: a band over the head and two ear pads
    o.ellipse(hx, hy, 11, 11, 0, False)
    o.fill_rect(hx - 12, hy - 3, 4, 8, 0)
    o.fill_rect(hx + 9, hy - 3, 4, 8, 0)
    o.rect(hx - 14, hy - 4, 5, 10, 1, True)
    o.rect(hx + 10, hy - 4, 5, 10, 1, True)
    # the table and the spinning record
    o.fill_rect(10, 46, 108, 4, 1)
    o.ellipse(32, 54, 18, 6, 1, False)
    a = t * 0.5
    o.line(32 + int(14 * math.cos(a)), 54 + int(4 * math.sin(a)), 32 - int(14 * math.cos(a)), 54 - int(4 * math.sin(a)), 1)
    o.ellipse(96, 54, 18, 6, 1, False)
    o.line(96 + int(14 * math.cos(-a)), 54 + int(4 * math.sin(-a)), 96 - int(14 * math.cos(-a)), 54 - int(4 * math.sin(-a)), 1)
    # speakers on the sides: the cone pumps with the beat
    for sx in (2, 112):
      o.rect(sx, 6, 14, 30, 1, False)
      o.ellipse(sx + 7, 28, 4 + int(2 * pump), 4 + int(2 * pump), 1, True)
      o.ellipse(sx + 7, 14, 2, 2, 1, True)
    # music notes float up
    for s in range(3):
      u = ((t + s * 20) % 60) / 60.0
      nx, ny = 24 + s * 38 + int(4 * math.sin(u * 9)), 44 - int(40 * u)
      if 18 < nx < 108 and abs(nx - 64) > 14:
        o.ellipse(nx, ny, 2, 2, 1, True)
        o.vline(nx + 2, ny - 7, 8, 1)
        o.line(nx + 2, ny - 7, nx + 5, ny - 5, 1)


SHOWS = [Name, Art]
