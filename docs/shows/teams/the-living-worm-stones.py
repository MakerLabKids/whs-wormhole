# The Living Worm Stones: two shows for the bin's screen. Copy anything you like!
# Name: the letters fall like heavy stones one by one, each landing with a shake and dust.
# Art:  a family of living stones hops up and a worm waves hello from underneath.
import math
from showkit import *

TEAM = "The Living Worm Stones"


class Name:
  name = "The Living Worm Stones: thud"
  frames = 90
  fps = 15
  hold = 1500

  def __init__(self):
    # each line: (words, left x, top y, width scale, height scale)
    lines = [("THE LIVING", 4, 2, 1.5, 1.75), ("WORM", 16, 19, 3, 2.5), ("STONES", 4, 42, 2.5, 2.5)]
    self.letters = []                                # (letter, x, y, sx, sy)
    for words, x, y, sx, sy in lines:
      for i, ch in enumerate(words):
        if ch != " ":
          self.letters.append((ch, x + i * 8 * sx, y, sx, sy))

  def draw(self, o, t):
    # how hard the screen shakes right now: the latest landing decides
    shake_x = shake_y = 0
    for k in range(len(self.letters)):
      since = t - (k * 3 + 8)                        # frames since letter k landed
      if 0 <= since < 4:
        r = Rand(t * 7 + k)
        shake_x, shake_y = r.int(-2, 2), r.int(-3, 3)
    for k, (ch, x, y, sx, sy) in enumerate(self.letters):
      land = k * 3 + 8                               # the frame letter k hits its place
      u = progress(t, land - 8, 8)
      if u <= 0:
        continue
      drop = (1 - ease_in(u)) * (y + 30)             # starts above the screen, speeds up as it falls
      px, py = x + shake_x, y - drop + shake_y
      big_text(o, ch, px, py, sx, sy)
      # dust puffs fly out each side of the letter's feet just after it lands
      since = t - land
      if 0 <= since < 8:
        feet = y + 8 * sy + shake_y
        mid = x + 4 * sx + shake_x
        for side in (-1, 1):
          d = 3 + since * 1.6
          o.pixel(int(mid + side * (4 * sx + d)), int(feet - 1 - since * 0.4), 1)
          o.pixel(int(mid + side * (4 * sx + d * 0.6)), int(feet - 2 - since * 0.8), 1)
          if since < 5:
            o.pixel(int(mid + side * (4 * sx + d + 2)), int(feet - 1), 1)


class Art:
  name = "The Living Worm Stones: hop"
  frames = 80
  fps = 15

  def stone(self, o, x, y, rx, ry, blink):
    """A round stone with a face. Its eyes are dark holes with a lit dot in them."""
    o.ellipse(x, y, rx + 1, ry + 1, 0, True)
    o.ellipse(x, y, rx, ry, 1, True)
    ex = rx // 3
    ey = y - ry // 4
    for side in (-1, 1):
      if blink:
        o.hline(x + side * ex - 2, ey, 5, 0)
      else:
        o.ellipse(x + side * ex, ey, 2, 3, 0, True)
        o.pixel(x + side * ex, ey, 1)
    o.hline(x - 3, y + ry // 3, 7, 0)                # smile
    o.pixel(x - 4, y + ry // 3 - 1, 0)
    o.pixel(x + 4, y + ry // 3 - 1, 0)
    o.line(x + rx // 2, y - ry + 3, x + rx // 2 - 3, y - ry // 2, 0)   # a crack

  def hop(self, t, shift):
    """How high a stone is: sits, then jumps in a parabola, every 40 frames."""
    k = (t + shift) % 40
    if 12 <= k < 28:
      u = (k - 12) / 16.0
      return 4 * u * (1 - u) * 22, k
    return 0, k

  def draw(self, o, t):
    ground = 58
    h, k = self.hop(t, 0)
    # the worm under the big stone shows when the stone is up
    if h > 3:
      pts = []
      for i in range(9):
        py = ground - h * 0.7 + i * 3
        if py <= ground:
          pts.append((64 + 4 * math.sin(t * 0.5 + i * 0.7) * (1 - i / 9.0), py))
      if len(pts) > 1:
        worm(o, pts, 4)
    # the two baby stones hop a little behind the big one
    for bx, shift in ((18, 6), (110, 10)):
      bh, bk = self.hop(t, shift)
      self.stone(o, bx, int(ground - 8 - bh * 0.7), 10, 8, bk < 4 or bk > 33)
    # the big stone, squashing on landing
    squash = 0
    if 28 <= k < 33:
      squash = 3
    self.stone(o, 64, int(ground - 18 - h + squash // 2), 28 + squash, 18 - squash, k < 5 or 8 < k < 11 and False)
    # dust when the stone lands
    if 28 <= k < 36:
      d = (k - 28) * 3
      for side in (-1, 1):
        o.pixel(64 + side * (30 + d), ground - 2, 1)
        o.pixel(64 + side * (34 + d), ground - 4 - (k - 28) // 2, 1)
        o.pixel(64 + side * (26 + d), ground - 1, 1)
    # the ground
    o.hline(0, ground + 1, 128, 1)
    o.hline(0, ground + 2, 128, 1)

SHOWS = [Name, Art]
