# The Babys Worms: two shows for the bin's screen. Copy anything you like!
# Name: the name is rocked like a cradle (a gentle see-saw tilt, letter by letter) while little zzz's float up.
# Art:  a baby worm sleeps in a rocking cradle under the moon and stars.
import math
from showkit import *

TEAM = "The Babys Worms"


class Name:
  name = "The Babys Worms: rock-a-bye"
  frames = 90
  fps = 15
  hold = 1800

  def __init__(self):
    # every letter: (character, x, y, scale)
    self.letters = []
    for i, ch in enumerate("THE"):
      self.letters.append((ch, 2 + i * 8, 2, 1))
    for i, ch in enumerate("BABYS"):
      self.letters.append((ch, 4 + i * 24, 15, 3))
    for i, ch in enumerate("WORMS"):
      self.letters.append((ch, 4 + i * 24, 40, 3))

  def draw(self, o, t):
    # the rocking gets gentler and stops at frame 65
    calm = 1 - ease(progress(t, 10, 55))
    swing = math.sin(t * 0.25) * calm
    for ch, x, y, sc in self.letters:
      side = (x + 4 * sc - 64) / 64.0              # -1 at the far left, +1 at the far right
      dy = 4 * swing * side                        # the right end goes down while the left goes up
      dx = -2 * swing * (1 if y > 20 else -1)      # the second line drifts the other way, like a cradle
      big_text(o, ch, x + dx, y + dy, sc)
    # zzz: three z's, each appearing a little after the last, bobbing at the top
    for k in range(3):
      if t >= 8 + k * 10:
        bob = int(math.sin(t * 0.2 + k))
        o.text("z", 84 + k * 12, 6 - k * 2 + bob, 1)


class Art:
  name = "The Babys Worms: cradle"
  frames = 100
  fps = 15
  hold = 1200

  def draw(self, o, t):
    # the sky: a moon (a circle with a bite) and twinkling stars
    o.ellipse(108, 14, 9, 9, 1, True)
    o.ellipse(113, 11, 8, 8, 0, True)
    r = Rand(4)
    for k in range(7):
      x, y = r.int(4, 90), r.int(2, 30)
      if (t // 4 + k) % 3 != 0:
        o.pixel(x, y, 1); o.pixel(x - 1, y, 1); o.pixel(x + 1, y, 1)
        o.pixel(x, y - 1, 1); o.pixel(x, y + 1, 1)
    # the cradle rocks about a point on the floor: tilt angle
    tilt = 0.22 * math.sin(t * 0.22)
    px, py = 64, 80                                # the rocker's centre (below the screen)
    def turn(x, y):
      """Rotate the point (x, y) by tilt around the rocker's centre."""
      dx, dy = x - px, y - py
      return (px + dx * math.cos(tilt) - dy * math.sin(tilt), py + dx * math.sin(tilt) + dy * math.cos(tilt))
    def line(a, b, c=1):
      o.line(int(a[0]), int(a[1]), int(b[0]), int(b[1]), c)
    # the bowl: a half oval filled with lines, rotated by the tilt
    for d in range(0, 14):
      half = 30 * math.sqrt(1 - (d / 16.0) ** 2)
      line(turn(64 - half, 44 + d), turn(64 + half, 44 + d))
    # blanket stripes (dark) across the bowl
    for d in (5, 9):
      half = 30 * math.sqrt(1 - (d / 16.0) ** 2) - 4
      line(turn(64 - half, 44 + d), turn(64 + half, 44 + d), 0)
    # the rocker under the bowl: a curved thick line
    for k in range(8):
      x1 = 30 + k * 9
      x2 = x1 + 9
      y1 = 60 + 0.004 * (x1 - 64) ** 2 * 0.6
      y2 = 60 + 0.004 * (x2 - 64) ** 2 * 0.6
      line(turn(x1, y1), turn(x2, y2))
      line(turn(x1, y1 + 1), turn(x2, y2 + 1))
    # the baby worm's head peeks over the rim
    hx, hy = turn(64, 38)
    dot(o, hx, hy, 9)
    if t < 30:                                     # eyes open, then closed
      o.fill_rect(int(hx) - 5, int(hy) - 3, 3, 3, 0)
      o.fill_rect(int(hx) + 3, int(hy) - 3, 3, 3, 0)
    else:
      o.hline(int(hx) - 6, int(hy) - 2, 5, 0)
      o.hline(int(hx) + 2, int(hy) - 2, 5, 0)
    o.hline(int(hx) - 2, int(hy) + 3, 5, 0)         # a tiny mouth
    # zzz drifting up from the baby once it sleeps
    if t >= 30:
      for k in range(3):
        u = ((t - 30 + k * 12) % 36) / 36.0
        o.text("z", int(80 + 14 * u + k * 3), int(30 - 26 * u), 1)


SHOWS = [Name, Art]
