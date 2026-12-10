# The Worms: two shows for the bin's screen. Copy anything you like!
# Name: slot machine! each letter rolls through the alphabet and locks in, left to right.
# Art:  it is raining and worms pop out of the soil to wave, one holds an umbrella.
import math
import framebuf
from showkit import *

TEAM = "The Worms"

ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


class Name:
  name = "The Worms: slot machine"
  frames = 90
  fps = 15
  hold = 1500

  def __init__(self):
    # every slot: (letter, x, y of its 24x24 window, frame it locks)
    self.slots = []
    lock = 22
    for i, ch in enumerate("THE"):
      self.slots.append((ch, 28 + i * 24, 6, lock))
      lock += 8
    for i, ch in enumerate("WORMS"):
      self.slots.append((ch, 4 + i * 24, 36, lock))
      lock += 8
    # a little 24x24 screen that one slot is drawn on, so letters cannot spill outside the slot
    self.window = framebuf.FrameBuffer(bytearray(72 * 8), 24, 24, framebuf.MONO_HLSB)

  def draw(self, o, t):
    for k, (ch, x, y, lock) in enumerate(self.slots):
      w = self.window
      w.fill(0)
      steps = 12 + k                                  # how many letters go by before the stop
      u = progress(t, 0, lock)
      pos = steps * ease_out(u)                       # slows down and stops at the right letter
      first = ALPHABET.index(ch) - steps              # the letter the reel starts on
      for n in range(int(pos) - 1, int(pos) + 3):
        if n < 0 or n > steps:
          continue
        letter = ALPHABET[(first + n) % 26]
        # letter n slides down through the window as the reel turns
        big_text(w, letter, 0, int((pos - n) * 24 * 1.0), 3)
      # copy the window onto the screen
      for wy in range(24):
        for wx in range(24):
          if w.pixel(wx, wy):
            o.pixel(x + wx, y + wy, 1)
      # a flash when the letter locks in: the slot turns inverted for 2 frames
      since = t - lock
      if 0 <= since < 2:
        for wy in range(24):
          o.hline(x, y + wy, 24, 1)
          for wx in range(24):
            if w.pixel(wx, wy):
              o.pixel(x + wx, y + wy, 0)


class Art:
  name = "The Worms: rainy day"
  frames = 90
  fps = 15

  def __init__(self):
    r = Rand(3)
    # the raindrops: x position and a speed
    self.drops = [(r.int(0, 127), r.int(3, 6), r.int(0, 40)) for _ in range(26)]

  def draw(self, o, t):
    ground = 54
    # the cloud on top
    for cx, cy, rr in ((20, 5, 7), (40, 4, 9), (64, 3, 10), (88, 4, 9), (108, 5, 7)):
      dot(o, cx, cy, rr)
    # the rain: short streaks falling, a different speed for each
    for x, speed, offset in self.drops:
      y = (t * speed + offset) % 40 + 14
      o.line(x, y, x - 1, y + 3, 1)
    # the umbrella over the middle worm hides the rain with a dark patch
    o.ellipse(64, 30, 15, 9, 0, True)
    o.rect(49, 30, 31, 12, 0, True)
    # worms pop up one after another, the middle one has the umbrella
    for i, x in enumerate((12, 34, 64, 94, 116)):
      u = ease_out(progress(t, 6 + i * 9, 12))
      if u <= 0:
        continue
      high = 10 + 16 * u if i != 2 else 14 + 8 * u
      pts = []
      for j in range(10):
        py = ground - high + j * 3
        if py <= ground:
          pts.append((x + 3 * math.sin(t * 0.3 + j * 0.6 + i) * (1 - j / 10.0), py))
      if len(pts) > 1:
        worm(o, pts, 3)
    # the umbrella: a half-circle with scalloped edge and a handle
    if t >= 26:                                       # the umbrella opens once its worm is up
      for dy in range(-9, 1):                           # the top half of an oval, row by row
        half = int(14 * math.sqrt(1 - (dy / 9.0) * (dy / 9.0)))
        o.hline(64 - half, 28 + dy, half * 2 + 1, 1)
      for k in range(4):
        o.ellipse(52 + k * 8, 29, 4, 2, 1, True)
    # ripples in the puddles on the ground
    for k in range(4):
      u = ((t + k * 7) % 22) / 22.0
      rx = 2 + int(9 * u)
      if u < 0.9:
        o.ellipse(28 + k * 26, 59, rx, max(1, rx // 4), 1, False)
    # the ground line
    o.hline(0, ground + 1, 128, 1)
    o.hline(0, ground + 2, 128, 1)

SHOWS = [Name, Art]
