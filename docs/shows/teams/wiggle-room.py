# Wiggle Room: two shows for the bin's screen. Copy anything you like!
# Name: the letters are squashed together in a tiny box that keeps growing as they push outward, until they have room.
# Art:  four worms wiggle in a bin cross-section; one wiggles out of its tunnel to dance on top.
import math
from showkit import *

TEAM = "Wiggle Room"


class Name:
  name = "Wiggle Room: room to grow"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # each letter: the character, and where its top-left corner ends up (two lines, scale 2)
    self.letters = []
    for word, y in (("WIGGLE", 10), ("ROOM", 34)):
      x0 = 64 - len(word) * 8
      for i, ch in enumerate(word):
        self.letters.append((ch, x0 + i * 16, y))

  def draw(self, o, t):
    # k: how spread out the letters are. 0.15 = squashed together, 1 = in their places. It grows in pushes.
    k = 0.15 + 0.85 * ease(progress(t, 8, 44))
    # the box is just big enough around the letters (it grows with k)
    bw, bh = 12 + 52 * k, 8 + 24 * k
    o.rect(int(64 - bw), int(32 - bh), int(bw * 2), int(bh * 2), 1, False)
    o.rect(int(64 - bw) + 1, int(32 - bh) + 1, int(bw * 2) - 2, int(bh * 2) - 2, 1, False)
    r = Rand(t * 7 + 1)
    for i, (ch, x, y) in enumerate(self.letters):
      # move each letter from the middle of the box out towards its own place
      px = 64 + (x + 8 - 64) * k - 8
      py = 32 + (y + 8 - 32) * k - 8
      # while it is crowded it shakes about; once it has room it wiggles in a calm wave
      shake = (1 - k) * 4
      px += r.range(-shake, shake)
      py += r.range(-shake, shake)
      if t >= 56:
        py += 2 * math.sin(t * 0.5 + i)
      big_text(o, ch, int(px), int(py), 2)


def tunnel(o, y, t, phase, speed):
  """A worm lying in a wavy line across the bin at height y."""
  pts = []
  for i in range(10):
    pts.append((24 + i * 6 + 8 * math.sin(t * speed + phase), y + 3 * math.sin(t * speed * 2 + i * 0.9 + phase)))
  worm(o, pts[::-1], 2)


class Art:
  name = "Wiggle Room: the dance floor"
  frames = 60
  fps = 15

  def draw(self, o, t):
    # the bin: a box outline with soil dots
    o.rect(6, 20, 116, 42, 1, False)
    o.rect(5, 18, 118, 3, 1, True)                               # the lid edge
    r = Rand(3)
    for _ in range(40):
      o.pixel(r.int(9, 118), r.int(25, 59), 1)
    # three worms wiggling about inside, each with a dark tunnel around it
    for k in range(3):
      y = 30 + k * 12
      o.fill_rect(12, y - 5, 104, 10, 0)
      tunnel(o, y, t, k * 2.0, 0.22 + 0.05 * k)
    # a happy worm dancing on top of the bin
    sway = math.sin(t * 0.4)
    pts = [(64 + 4 * sway * (i / 4.0), 15 - i * 3) for i in range(5)][::1]
    pts = [(64 + 5 * sway * (1 - i / 5.0) + (i % 2) * 2, 16 - i * 3) for i in range(5)]
    worm(o, pts, 3)
    # little "wiggle" lines either side
    for s in (-1, 1):
      o.line(int(64 + s * 12), 5, int(64 + s * 15 + sway * 2), 9, 1)
      o.line(int(64 + s * 17), 10, int(64 + s * 20 + sway * 2), 14, 1)


SHOWS = [Name, Art]
