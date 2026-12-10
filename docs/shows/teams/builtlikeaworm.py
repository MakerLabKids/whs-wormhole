# #Builtlikeaworm: two shows for the bin's screen. Copy anything you like!
# Name: the name is a barbell on the floor; a worm pushes it, the letters squash and strain, then it lifts up high.
# Art:  a worm in a hard hat tosses bricks one by one with its head and builds a wall.
import math
from showkit import *

TEAM = "#Builtlikeaworm"


class Name:
  name = "#Builtlikeaworm: the big lift"
  frames = 90
  fps = 15
  hold = 1500

  def draw(self, o, t):
    # squash: 1.0 is a flattened barbell on the floor, 2.0 is the full-height lifted one
    strain = progress(t, 10, 26)                       # grunting and shaking, frames 10 to 36
    lift = ease_out(progress(t, 38, 26))               # the big lift, frames 38 to 64
    s = 1.0 + 1.0 * lift
    if t < 38:
      s = 1.0 - 0.12 * abs(math.sin(t * 0.7)) * strain # squashes down and up as it strains
    top = lerp(33, 2, lift)                            # where the top of the letters is
    shake = 0
    if 10 <= t < 38:
      shake = 1 if t % 2 == 0 else -1                  # shaking left and right
    # the three lines of the name, each line 8 * s dots tall
    lines = ["#BUILT", "LIKE A", "WORM"]
    for i in range(3):
      big_text(o, lines[i], 64 - len(lines[i]) * 8 + shake, top + i * 8 * s, 2, s)
    # the plates of the barbell on both sides, as tall as the letters
    mid = top + 12 * s
    h = int(24 * s)
    for side in (0, 1):
      outer = 0 if side == 0 else 120                  # the big plate at the far end
      inner = 8 if side == 0 else 115                  # the smaller plate next to the letters
      o.fill_rect(outer + shake, int(mid - h // 2), 8, h, 1)
      o.fill_rect(inner + shake, int(mid - h // 3), 5, int(h * 2 // 3), 1)
    # the worm underneath, humping up to push
    push = 5 * lift + 2 * math.sin(t * 0.9) * strain
    pts = []
    for i in range(30):
      f = i / 29.0
      pts.append((20 + f * 88, 60 - push * math.sin(math.pi * f)))
    for x, y in pts:
      dot(o, x, y, 3)
    if t > 36 and t < 62:                              # sweat drops flying off the letters
      u = progress(t, 36, 26)
      o.pixel(14, int(40 - 14 * u), 1)
      o.pixel(113, int(44 - 10 * u), 1)


class Art:
  name = "#Builtlikeaworm: the brick toss"
  frames = 100
  fps = 15
  hold = 1200

  def wall_spot(self, k):
    """Where brick number k goes in the wall (three bricks per row, two rows)."""
    return 80 + 14 * (k % 3), 51 - 8 * (k // 3)

  def draw(self, o, t):
    ground = 58
    o.hline(0, ground, 128, 1)
    k = t // 14                                   # which brick we are on (0 to 5, then done)
    p = t % 14
    # the bricks already in the wall
    done = min(k, 6) if t < 84 else 6
    for i in range(done):
      bx, by = self.wall_spot(i)
      o.fill_rect(bx, by, 13, 7, 1)
    # the worm: a curve from its tail on the ground up to its head
    lean = 0
    if k < 6:
      if 3 <= p < 5:
        lean = -4                                  # wind up
      elif 5 <= p < 8:
        lean = 7                                   # throw
    hx, hy = 40 + lean, 28 + (3 if k >= 6 else 0)
    if k >= 6:
      hy += int(3 * math.sin(t * 0.5))             # happy bobbing when the wall is done
    pts = []
    for i in range(8):
      f = i / 7.0
      pts.append((lerp(hx, 12, f), lerp(hy, ground - 3, f ** 0.6)))
    worm(o, pts, 3)
    # the hard hat: a dome with a brim
    o.ellipse(hx, hy - 4, 6, 5, 1, True)
    o.fill_rect(hx - 8, hy - 3, 17, 2, 1)
    o.fill_rect(hx - 1, hy - 5, 3, 2, 0)           # a little stripe on the hat
    o.pixel(hx + 2, hy + 1, 0)
    # the brick: sitting on top of the head, then flying through the air to its spot
    if k < 6:
      tx, ty = self.wall_spot(k)
      if p < 5:
        o.fill_rect(hx - 6, hy - 15 + (p // 2) % 2, 13, 7, 1)    # balanced on the hat
      elif p < 12:
        u = (p - 5) / 7.0
        x = lerp(hx - 4, tx, u)
        y = lerp(hy - 15, ty, u) - 16 * math.sin(math.pi * u)
        o.fill_rect(int(x), int(y), 13, 7, 1)
      else:
        o.fill_rect(tx, ty, 13, 7, 1)                # landed
        if p == 12:
          o.line(tx - 3, ty + 8, tx - 1, ty + 5, 1)  # little dust marks
          o.line(tx + 16, ty + 8, tx + 14, ty + 5, 1)
    # a star above the finished wall
    if t >= 84:
      star(o, 94, 20 - int(3 * math.sin(t * 0.6)), 7)


SHOWS = [Name, Art]
