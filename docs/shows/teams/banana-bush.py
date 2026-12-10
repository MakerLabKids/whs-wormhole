# Banana Bush: two shows for the bin's screen. Copy anything you like!
# Name: every letter hangs on a vine and swings like a pendulum, swinging less and less until it hangs still.
# Art:  a worm rears up out of the bush, eats a swinging banana, and the peel drops.
import math
from showkit import *

TEAM = "Banana Bush"


class Name:
  name = "Banana Bush: vine swing"
  frames = 80
  fps = 15
  hold = 1800

  def __init__(self):
    # each letter: (character, x, y, pivot y, how far it swings, offset in the swing)
    self.letters = []
    for i, ch in enumerate("BANANA"):
      self.letters.append((ch, 16 + i * 16, 12, -40, 0.3, i * 0.12))
    for i, ch in enumerate("BUSH"):
      self.letters.append((ch, 32 + i * 16, 40, 30, 0.8, i * 0.12))

  def draw(self, o, t):
    calm = 1 - ease(progress(t, 0, 60))            # 1 at the start, 0 when the swinging has stopped
    for ch, x, y, pivot, reach, shift in self.letters:
      length = y - pivot                           # how long the vine is
      angle = reach * calm * math.cos(t * 0.35 + shift)
      dx = length * math.sin(angle)                # sideways swing
      dy = length * (math.cos(angle) - 1)          # it rises a little at the ends of the swing
      cx = x + 7
      # the vine: two lines side by side so it is thick
      top = y + dy
      end = int(top) - 3                           # the vine stops just above the letter
      o.line(int(cx), int(pivot), int(cx + dx), end, 1)
      o.line(int(cx) + 1, int(pivot), int(cx + dx) + 1, end, 1)
      big_text(o, ch, x + dx, y + dy, 2)


def banana(o, px, py, angle, length):
  """A banana hanging from (px, py): a thick curve of dots, swung by angle. Returns the tip."""
  x, y = px, py
  for i in range(int(length / 2) + 1):
    d = i * 2
    lx, ly = 0.014 * d * d, d                      # a point of the banana before swinging (it curves)
    x = px + lx * math.cos(angle) - ly * math.sin(angle)
    y = py + lx * math.sin(angle) + ly * math.cos(angle)
    dot(o, x, y, 3 if length > 6 else 2)
  return x, y


class Art:
  name = "Banana Bush: snack time"
  frames = 90
  fps = 15
  hold = 1000

  def draw(self, o, t):
    # the branch the banana hangs from
    o.fill_rect(70, 0, 58, 4, 1)
    # the bush along the bottom: round blobs with leaf-shaped holes
    for i in range(9):
      o.ellipse(6 + i * 15, 57 + (i % 2) * 2, 10, 9, 1, True)
    for i in range(9):
      o.ellipse(10 + i * 15, 58, 3, 2, 0, True)
    # the banana swings, then gets eaten from the bottom up
    swing = 0.22 * math.cos(t * 0.3) * (1 - progress(t, 40, 20))
    eaten = ease(progress(t, 42, 24))              # 0 -> 1 while the worm nibbles
    length = 36 * (1 - 0.85 * eaten)
    tip = banana(o, 98, 3, swing, length)
    if t >= 68:                                    # the peel falls
      fall = progress(t, 68, 22)
      banana(o, 90 + 10 * fall, 10 + 40 * fall * fall, 1.2 * fall, 12)
    # the worm rears up out of the bush: a curve from its base to its head
    rise = ease(progress(t, 6, 34))
    hx = lerp(40, tip[0] - 6, rise)
    hy = lerp(44, tip[1] + 2, rise)
    nib = 2 * math.sin(t * 1.1) if 42 <= t < 68 else 0   # nibbling bob
    hy += nib
    pts = []
    for i in range(18):
      u = i / 17.0                                  # 0 at the head, 1 at the base
      bx = lerp(hx, 30, u)
      by = lerp(hy, 56, u) - 16 * math.sin(u * math.pi) * rise
      pts.append((int(bx), int(by)))
    worm(o, pts, 4)
    if 42 <= t < 68:                               # crumbs flying while it eats
      r = Rand(t)
      for _ in range(4):
        o.fill_rect(int(hx) + r.int(0, 12), int(hy) + r.int(-10, 6), 2, 2, 1)
    if t >= 70:                                    # all done: a happy heart
      heart(o, 112, 40 - (t - 70) // 2, 5)


SHOWS = [Name, Art]
