# Worminators: two shows for the bin's screen. Copy anything you like!
# Name: a scanning laser line sweeps down and reveals the name row by row, then a robot blink.
# Art:  a robot worm scans for a target, locks on, and zaps an apple into sparkles.
import math
from showkit import *

TEAM = "Worminators"


class Name:
  name = "Worminators: scan"
  frames = 80
  fps = 15
  hold = 1500

  def draw(self, o, t):
    # the name, two lines
    big_text(o, "WORM", 16, 6, 3)
    big_text(o, "INATORS", 8, 38, 2)
    # the laser line sweeps down; everything below it is still hidden
    laser = lerp(0, 63, progress(t, 4, 36))
    if t < 40:
      o.fill_rect(0, int(laser) + 1, 128, 64, 0)
      # the laser: a bright double line with sparks that flicker
      o.hline(0, int(laser), 128, 1)
      o.hline(0, int(laser) + 1, 128, 1)
      r = Rand(t)
      for _ in range(10):
        o.pixel(r.int(0, 127), int(laser) + r.int(-3, 3), 1)
    # corner brackets lock on around the name once it is revealed
    if t >= 42:
      s = 3 if t < 46 else 0
      for cx, dx in ((2, 1), (125, -1)):
        for cy, dy in ((2, 1), (61, -1)):
          o.hline(cx if dx > 0 else cx - 7, cy, 8, 1)
          o.vline(cx, cy if dy > 0 else cy - 7, 8, 1)
    # the robot blink: an eyelid closes from top and bottom, then opens
    for start in (52, 66):
      u = progress(t, start, 8)
      if 0 < u < 1:
        lid = int(32 * (1 - abs(2 * u - 1)))
        o.fill_rect(0, 0, 128, lid, 0)
        o.fill_rect(0, 64 - lid, 128, lid, 0)
        if lid > 28:
          o.hline(0, 31, 128, 1)                      # a thin line where the lids meet


class Art:
  name = "Worminators: target locked"
  frames = 95
  fps = 15

  def robot_worm(self, o, t, pupil):
    """A worm built from metal rings with one big eye. pupil moves the eye left or right."""
    for i in range(8, 0, -1):
      x, y = 16 + i * 8, 52 + int(2 * math.sin(t * 0.3 + i))
      dot(o, x, y, 6)
      o.ellipse(x, y, 6, 6, 0, False)                 # a dark ring between the segments
    o.ellipse(16, 52, 9, 9, 0, True)
    o.ellipse(16, 52, 8, 8, 1, True)
    o.ellipse(16, 52, 5, 5, 0, True)                  # the eye socket
    o.fill_rect(16 + pupil - 1, 51, 3, 3, 1)          # the glowing pupil

  def crosshair(self, o, x, y, size):
    o.ellipse(int(x), int(y), size, size, 1, False)
    o.hline(int(x) - size - 3, int(y), 6, 1)
    o.hline(int(x) + size - 2, int(y), 6, 1)
    o.vline(int(x), int(y) - size - 3, 6, 1)
    o.vline(int(x), int(y) + size - 2, 6, 1)

  def draw(self, o, t):
    ax, ay = 104, 26                                  # the apple (the target)
    # the crosshair wanders around, then homes in on the apple
    wander_x = 60 + 40 * math.sin(t * 0.18)
    wander_y = 24 + 12 * math.cos(t * 0.27)
    home = ease(progress(t, 30, 18))
    cx, cy = lerp(wander_x, ax, home), lerp(wander_y, ay, home)
    locked = t >= 48
    pupil = int(2 * math.sin(t * 0.2)) if not locked else 2
    self.robot_worm(o, t, pupil)
    # the apple shrinks away when it is zapped (frames 74 to 84)
    zap = progress(t, 74, 10)
    if zap < 1:
      r = max(2, int(7 * (1 - zap)))
      dot(o, ax + (2 if zap > 0 and t % 2 else 0), ay, r)
      o.line(ax, ay - r, ax + 2, ay - r - 4, 1)
      o.pixel(ax - 2, ay - 2, 0)
    # the laser beam from the eye to the apple: a dotted line that gets longer
    if 70 <= t < 84:
      u = ease(progress(t, 70, 6))
      for k in range(0, int(40 * u), 3):
        bx = lerp(20, ax, k / 40.0)
        by = lerp(50, ay, k / 40.0)
        o.fill_rect(int(bx), int(by), 2, 2, 1)
    # target brackets that close in around the apple
    if locked and zap < 1:
      gap = 12 - 4 * ease(progress(t, 48, 8))
      for sx in (-1, 1):
        for sy in (-1, 1):
          px, py = ax + sx * gap, ay + sy * gap
          o.hline(int(px) - (0 if sx < 0 else 4), int(py), 5, 1)
          o.vline(int(px), int(py) - (0 if sy < 0 else 4), 5, 1)
    elif not locked:
      self.crosshair(o, cx, cy, 5)
    # the words: they blink on while locked
    if 50 <= t < 72 and (t // 3) % 2 == 0:
      o.text("TARGET ACQUIRED", 4, 2, 1)
    # a burst of stars where the apple was
    if zap >= 1 and t < 92:
      d = (t - 84) * 2
      for k in range(6):
        a = k * 1.047
        star(o, ax + d * math.cos(a), ay + d * math.sin(a), 3)
    if t >= 86:
      o.text("NOM!", 88, 36, 1)

SHOWS = [Name, Art]
