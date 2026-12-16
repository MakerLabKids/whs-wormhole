# Mrs. Sliger: a name show for the teacher's bins. Copy anything you like!
# Name: a chalkboard; the chalk writes MRS. SLIGER a line at a time, then a worm climbs up with an apple.
import math
from showkit import *

TEAM = "Mrs. Sliger"


class Name:
  name = "Mrs. Sliger: on the chalkboard"
  frames = 100
  fps = 15
  hold = 1800

  def __init__(self):
    self.top = text_dots("MRS.", 32, 9, 2)          # 4 letters at scale 2: 64 dots wide
    self.bottom = text_dots("SLIGER", 16, 29, 2)    # 6 letters: 96 wide

  def draw(self, o, t):
    o.rect(0, 0, 128, 52, 1)                          # the board, and its chalk tray
    o.rect(2, 2, 124, 48, 1)
    o.hline(10, 53, 108, 1)
    o.fill_rect(98, 51, 10, 2, 1)                     # a stick of chalk on the tray
    # the chalk writes: the top line over frames 4-30, the bottom one over 32-66
    edge_top = lerp(32, 96, progress(t, 4, 26))
    edge_bot = lerp(16, 112, progress(t, 32, 34))
    for x, y in self.top:
      if x < edge_top:
        o.fill_rect(x, y, 2, 2, 1)
    for x, y in self.bottom:
      if x < edge_bot and t >= 32:
        o.fill_rect(x, y, 2, 2, 1)
    if 4 <= t < 30:                                   # the chalk point, with a wobble as it writes
      dot(o, edge_top, 13 + 3 * math.sin(t * 1.7), 1)
    elif 32 <= t < 66:
      dot(o, edge_bot, 33 + 3 * math.sin(t * 1.7), 1)
    if t >= 68:                                       # a worm climbs up the board's right edge with an apple
      up = ease_out(progress(t, 68, 14))
      y = int(lerp(70, 16, up))
      pts = [(119, y + i * 5) for i in range(8)]
      worm(o, pts, 2)
      ax, ay = 108, y + 2                             # the apple, held out beside it
      dot(o, ax, ay, 4)
      o.line(ax, ay - 4, ax + 1, ay - 7, 1)
      o.ellipse(ax + 3, ay - 7, 2, 1, 1, True)        # its leaf
    if t >= 84 and t % 6 < 3:                         # and a twinkle on the board
      star(o, 14, 14, 5)


SHOWS = [Name]
