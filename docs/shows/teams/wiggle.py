# Wiggle: two shows for the bin's screen. Copy anything you like!
# Name: WIGGLE in the biggest letters that fit, and every column of the word wiggles like a worm.
# Art:  a worm dances under a spinning disco ball on a flashing dance floor.
import math
import framebuf
from showkit import *

TEAM = "Wiggle"


class Name:
  name = "Wiggle: the big wiggle"
  frames = 90
  fps = 15
  hold = 1500

  def __init__(self):
    # draw the word once, as big as it fits, into a spare screen
    spare = framebuf.FrameBuffer(bytearray(1024), 128, 64, framebuf.MONO_VLSB)
    spare.fill(0)
    big_text(spare, "WIGGLE", 1, 12, 2.6, 5)
    # for every column x, remember the stretches of lit dots as (top, height)
    self.columns = []
    for x in range(128):
      runs = []
      y = 0
      while y < 64:
        if spare.pixel(x, y):
          top = y
          while y < 64 and spare.pixel(x, y):
            y += 1
          runs.append((top, y - top))
        else:
          y += 1
      self.columns.append(runs)

  def draw(self, o, t):
    # the wiggle grows over 15 frames, then fades away at the end so the word reads clearly
    amp = 9 * ease(progress(t, 0, 15)) * (1 - ease(progress(t, 72, 16)))
    for x in range(128):
      # each column is shifted up or down by a sine wave that travels along the word
      shift = int(amp * math.sin(x * 0.11 - t * 0.5) + 0.5)
      for (top, height) in self.columns[x]:
        o.vline(x, top + shift, height, 1)


class Art:
  name = "Wiggle: disco worm"
  frames = 60
  fps = 15
  hold = 600

  def draw(self, o, t):
    # the dance floor: tiles that flash in a checker pattern on the beat
    beat = (t // 4) % 2
    for i in range(16):
      if (i + beat) % 2 == 0:
        o.fill_rect(i * 8, 58, 8, 6, 1)
    # the disco ball hangs from the ceiling and spins
    o.vline(64, 0, 4, 1)
    o.ellipse(64, 10, 7, 7, 1, True)
    for k in range(3):
      o.vline(64 + int(6 * math.cos(t * 0.3 + k * 1.0)), 4, 12, 0)
    o.hline(58, 10, 13, 0)
    # sparkle rays flash out of the ball
    for k in range(6):
      a = k * 1.0472 + t * 0.15
      if (t + k) % 3:
        o.line(int(64 + 11 * math.cos(a)), int(10 + 11 * math.sin(a)), int(64 + 17 * math.cos(a)), int(10 + 17 * math.sin(a)), 1)
    # the worm: a long wavy body, bobbing to the beat
    bob = 2 * math.sin(t * 0.8)
    wiggle_worm(o, 106, 38 + bob, 15, 7, 10, -t * 0.5, 4)
    # music notes float up on the left
    for k in range(2):
      nx = 10 + k * 14
      ny = 56 - ((t * 2 + k * 28) % 52)
      if ny > 6:
        o.ellipse(nx, ny, 3, 2, 1, True)
        o.vline(nx + 2, ny - 8, 8, 1)
        o.hline(nx + 2, ny - 8, 4, 1)

SHOWS = [Name, Art]
