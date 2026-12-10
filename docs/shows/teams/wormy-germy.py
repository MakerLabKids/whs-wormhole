# Wormy Germy: two shows for the bin's screen. Copy anything you like!
# Name: each letter drops in and wobbles like jelly (squash and stretch) until it calms down.
# Art:  a worm crawls along and gobbles up the germs, then says YUM!
import math
from showkit import *

TEAM = "Wormy Germy"


class Name:
  name = "Wormy Germy: jelly letters"
  frames = 80
  fps = 15
  hold = 1500

  def __init__(self):
    # every letter: (letter, middle x, bottom y). Two lines of five letters, scale 3 (24 dots wide)
    self.letters = []
    for i, ch in enumerate("WORMY"):
      self.letters.append((ch, 4 + i * 24 + 12, 31))
    for i, ch in enumerate("GERMY"):
      self.letters.append((ch, 4 + i * 24 + 12, 61))

  def draw(self, o, t):
    for k, (ch, mx, bottom) in enumerate(self.letters):
      start = k * 4                                  # letters go one after another
      fall = progress(t, start, 6)
      if fall <= 0:
        continue
      y_off = -(1 - ease_in(fall)) * 40              # falls in from above
      sx = sy = 3.0
      if fall >= 1:
        # after landing: squash (wide and short) then stretch (thin and tall), fading out
        age = t - start - 6
        calm = max(0.0, 1 - age / 36.0)
        wob = 0.55 * calm * calm * math.cos(age * 0.9)
        sy = 3 * (1 - wob)
        sx = 3 * (1 + wob * 0.8)
      width = 8 * sx
      height = 8 * sy
      big_text(o, ch, mx - width / 2, bottom - height + y_off, sx, sy)


class Art:
  name = "Wormy Germy: gobble"
  frames = 80
  fps = 15

  def __init__(self):
    self.germs = [(28, 24), (52, 30), (76, 22), (100, 29)]    # where the germs float

  def germ(self, o, x, y, r, t):
    """A spiky germ: a ball, spikes all round, two dark eyes."""
    if r < 1:
      return
    for k in range(8):
      a = k * math.pi / 4 + t * 0.1
      o.line(int(x), int(y), int(x + (r + 3) * math.cos(a)), int(y + (r + 3) * math.sin(a)), 1)
    dot(o, x, y, r)
    if r >= 4:
      o.fill_rect(int(x) - 3, int(y) - 2, 2, 3, 0)
      o.fill_rect(int(x) + 1, int(y) - 2, 2, 3, 0)

  def draw(self, o, t):
    head_x = min(118, -10 + 2 * t)                   # the worm crawls right and stops
    head_y = 48
    open_mouth = False
    for i, (gx, gy) in enumerate(self.germs):
      d = head_x - gx
      bob = 2 * math.sin(t * 0.3 + i)                # the germs bob about
      if d < -14:
        self.germ(o, gx, gy + bob, 5, t)             # not reached yet
      elif d < 0:
        u = ease_in(progress(d, -14, 14))            # sucked into the worm's mouth
        self.germ(o, lerp(gx, head_x, u), lerp(gy + bob, head_y, u), 5 * (1 - u), t)
        open_mouth = True
    # the worm
    wiggle_worm(o, head_x, head_y, 10, 5, 3, t * 0.7, 3)
    if open_mouth:
      o.fill_rect(int(head_x) + 1, head_y + 1, 4, 3, 0)
    # the finish: hearts and YUM!
    if t >= 62:
      center_big(o, "YUM!", 12, 2)
      heart(o, 14, 14, 5)
      heart(o, 114, 14, 5)
    # a little soil under the worm
    o.hline(0, 57, 128, 1)

SHOWS = [Name, Art]
