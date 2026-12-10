# Dirt Seeker: two shows for the bin's screen. Copy anything you like!
# Name: in the dark, a round searchlight hunts around and shows the letters it passes over; at the end the whole name lights up.
# Art:  a worm with a headlamp digs a tunnel down through the dirt and finds a sparkling gem.
import math
from showkit import *

TEAM = "Dirt Seeker"


class Name:
  name = "Dirt Seeker: searchlight"
  frames = 100
  fps = 15
  hold = 1800

  def __init__(self):
    # every dot of the name, with the size of the block it is drawn as: (x, y, size)
    self.dots = [(x, y, 3) for x, y in text_dots("DIRT", 16, 3, 3)]
    self.dots += [(x, y, 2) for x, y in text_dots("SEEKER", 16, 38, 2)]
    # specks of dirt scattered around, only seen in the light
    r = Rand(9)
    self.specks = [(r.int(0, 127), r.int(0, 63)) for _ in range(70)]

  def light_at(self, t):
    """Where the searchlight is: along the top line, down, back along the bottom line, with a wobble."""
    wobble = 5 * math.sin(t * 0.5)
    if t < 30:
      return lerp(14, 114, progress(t, 0, 30)), 15 + wobble
    if t < 38:
      u = ease(progress(t, 30, 8))
      return 114, lerp(15, 46, u)
    return lerp(114, 14, ease(progress(t, 38, 34))), 46 + wobble

  def draw(self, o, t):
    r = 14
    if t < 72:
      lx, ly = self.light_at(t)
    else:
      # the light swells until it covers the whole screen
      lx, ly = 64, 32
      r = 14 + 100 * ease(progress(t, 72, 14))
    r2 = r * r
    for x, y, size in self.dots:
      cx, cy = x + size / 2.0, y + size / 2.0
      if (cx - lx) ** 2 + (cy - ly) ** 2 < r2:
        o.fill_rect(x, y, size, size, 1)
    if t < 72:
      for x, y in self.specks:
        if (x - lx) ** 2 + (y - ly) ** 2 < 9 * 9:
          o.pixel(x, y, 1)
      # the edge of the light
      o.ellipse(int(lx), int(ly), r + 1, r + 1, 1)
    elif r < 90:
      o.ellipse(int(lx), int(ly), int(r), int(r), 1)


class Art:
  name = "Dirt Seeker: dig for the gem"
  frames = 95
  fps = 15
  hold = 1200

  def __init__(self):
    # the dirt: dots all over the screen (they are only drawn where no tunnel has been dug)
    r = Rand(2)
    self.dirt = [(int(r.unit() * 128), int(r.unit() * 64)) for _ in range(450)]
    self.gem = (110, 52)

  def path(self, d):
    """The tunnel's centre line for d = 0..1 along it: a slope with a wiggle."""
    return 6 + 104 * d, 8 + 44 * d + 5 * math.sin(d * 14)

  def draw(self, o, t):
    for x, y in self.dirt:
      o.pixel(x, y, 1)
    d = 0.86 * progress(t, 0, 75)                       # how far the worm has dug
    # dig the tunnel: dark circles along the path
    steps = int(d * 60)
    for k in range(steps + 1):
      x, y = self.path(k / 60.0)
      o.ellipse(int(x), int(y), 7, 7, 0, True)
    # the gem is buried: only dirt shows until the tunnel reaches it
    gx, gy = self.gem
    if d >= 0.75:
      o.ellipse(gx, gy, 11, 11, 0, True)
    # the worm: head at the front of the tunnel, body following the path
    pts = []
    for i in range(9):
      x, y = self.path(max(0.0, d - i * 0.02))
      pts.append((int(x), int(y)))
    worm(o, pts, 4)
    # the headlamp: a little cone of light ahead of the head
    hx, hy = pts[0]
    if d < 0.85:
      ax, ay = self.path(d + 0.03)
      o.line(hx + 4, hy, int(ax) + 12, int(ay) - 4, 1)
      o.line(hx + 4, hy + 1, int(ax) + 12, int(ay) + 6, 1)
    # the gem: a diamond with sparkles once the worm arrives
    if d >= 0.8:
      s = 8 + int(1.5 * math.sin(t * 0.8))
      for k in range(s):
        o.hline(gx - k, gy - s + k + 1, 2 * k + 1, 1)
        o.hline(gx - k, gy + s - k - 1, 2 * k + 1, 1)
      o.line(gx - 2, gy - 2, gx, gy + 2, 0)
      o.line(gx + 2, gy - 2, gx, gy + 2, 0)
      if t % 6 < 3:
        for a in range(4):
          ang = a * 1.57 + 0.78
          o.line(gx + int(11 * math.cos(ang)), gy + int(11 * math.sin(ang)),
                 gx + int(16 * math.cos(ang)), gy + int(16 * math.sin(ang)), 1)
    if t >= 80:
      heart(o, 60, 14, 5)


SHOWS = [Name, Art]
