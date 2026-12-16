# Mrs. Burkhalter: a name show for the teacher's bins. Copy anything you like!
# Name: the letters drop in one by one and bounce into place; a worm wiggles along underneath to take a bow.
import math
from showkit import *

TEAM = "Mrs. Burkhalter"
TOP, BOTTOM = "MRS.", "BURKHALTER"
SX = 1.5                                              # BURKHALTER: 10 letters, 1.5 wide, 120 dots


class Name:
  name = "Mrs. Burkhalter: bounce in"
  frames = 100
  fps = 15
  hold = 1800

  def letter(self, o, ch, x, y, start, sx, sy):
    """One letter falling from above the screen from frame `start`, landing with a bounce."""
    u = progress(self.t, start, 12)
    if u <= 0:
      return
    big_text(o, ch, x, lerp(-20, y, bounce(u)), sx, sy)

  def draw(self, o, t):
    self.t = t
    for i, ch in enumerate(TOP):                      # MRS. first, a letter every 3 frames
      self.letter(o, ch, 64 - len(TOP) * 8 + i * 16, 2, i * 3, 2, 2)
    x0 = 64 - len(BOTTOM) * 8 * SX / 2
    for i, ch in enumerate(BOTTOM):                   # then BURKHALTER, tall letters
      self.letter(o, ch, x0 + i * 8 * SX, 24, 14 + i * 3, SX, 2)
    if t >= 52:                                       # the worm wiggles in under the name
      x = lerp(-20, 64, ease_out(progress(t, 52, 22)))
      pts = wiggle_worm(o, x, 54, 8, 4, 2, t * 0.6, 3)
      if t >= 78:                                     # and bows: its head dips, a star pops up
        dip = abs(math.sin((t - 78) * 0.35)) * 4
        dot(o, x, 54 + dip, 4)
        if t % 6 < 4:
          star(o, x + 22, 54, 5)


SHOWS = [Name]
