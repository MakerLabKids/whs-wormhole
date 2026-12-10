# Worm Lives Matter: two shows for the bin's screen. Copy anything you like!
# Name: a heartbeat line (ECG) runs across the bottom, and each beat makes the next word pop up.
# Art:  a dry worm on the pavement under the sun perks up when a rain cloud waters it, and hearts float up.
import math
from showkit import *

TEAM = "Worm Lives Matter"

ECG_Y = 57                                   # the middle height of the heartbeat line
BEATS = (22, 58, 94)                         # x positions of the three beats


def ecg_height(x):
  """How far the heartbeat line is above its middle at column x (negative = below). Flat, except a beat."""
  for b in BEATS:
    d = x - b
    if -12 <= d < -8:
      return 2                               # a small bump before the spike
    if -8 <= d < -4:
      return 0
    if -4 <= d < -1:
      return -1 - (d + 4) * 2                # dips a little
    if -1 <= d < 2:
      return 6                               # the big spike up
    if 2 <= d < 4:
      return -5                              # and down
    if 4 <= d < 6:
      return 0
    if 6 <= d < 12:
      return 2                               # a rounded bump after
  return 0


class Name:
  name = "Worm Lives Matter: heartbeat"
  frames = 80
  fps = 15
  hold = 1500
  words = (("WORM", 1), ("LIVES", 17), ("MATTER", 33))      # each word and the row it sits on

  def draw(self, o, t):
    head = int(progress(t, 0, 58) * 127)                    # the heartbeat line is drawn up to here
    # the line itself: one step per column, joined to the one before
    prev = ECG_Y - ecg_height(0)
    for x in range(1, head + 1):
      y = ECG_Y - ecg_height(x)
      o.line(x - 1, prev, x, y, 1)
      prev = y
    # a bright dot at the head of the line while it is running
    if t < 58:
      o.ellipse(head, prev, 2, 2, 1, True)
    # each word pops up when the line passes its beat (a little puff of extra thickness for 2 frames)
    for (word, y), b in zip(self.words, BEATS):
      if head >= b - 1:
        since = (t - int((b - 1) / 127.0 * 58))
        x = 64 - len(word) * 8
        if since < 2:
          big_text(o, word, x - 1, y - 1, 2); big_text(o, word, x + 1, y + 1, 2)
        big_text(o, word, x, y, 2)
    # at the end the heart beats at the right
    if t >= 60:
      pump = 4 + int(2 * max(0, math.sin((t - 60) * 0.6)))
      heart(o, 119, 38, pump)


def cloud(o, x, y):
  """A fluffy cloud centred on x, y."""
  o.ellipse(x - 10, y + 2, 9, 6, 1, True)
  o.ellipse(x + 10, y + 2, 9, 6, 1, True)
  o.ellipse(x, y - 2, 11, 8, 1, True)
  o.fill_rect(x - 10, y + 2, 21, 6, 1)


class Art:
  name = "Worm Lives Matter: a drink of rain"
  frames = 90
  fps = 15

  def draw(self, o, t):
    ground = 54
    o.hline(0, ground, 128, 1)
    o.hline(0, ground + 1, 128, 1)
    for x in range(10, 128, 20):             # cracks in the pavement
      o.line(x, ground + 3, x + 4, ground + 6, 1)
    revived = ease(progress(t, 40, 20))      # 0: limp and dry, 1: happy
    # the sun at the top left, with rays, while it is dry
    if t < 55:
      o.ellipse(16, 12, 6, 6, 1, True)
      for k in range(8):
        a = k * 0.785 + t * 0.1
        o.line(16 + int(9 * math.cos(a)), 12 + int(9 * math.sin(a)), 16 + int(13 * math.cos(a)), 12 + int(13 * math.sin(a)), 1)
    # the cloud slides in, rains for a while, and floats on
    cx = int(lerp(-30, 64, ease(progress(t, 15, 25))) + lerp(0, 90, ease_in(progress(t, 65, 25))))
    cy = 12
    cloud(o, cx, cy)
    if 36 <= t < 72:
      for i in range(7):
        u = ((t * 2 + i * 5) % 20) / 20.0
        dx = cx - 12 + i * 4
        o.line(dx, int(cy + 10 + u * 28), dx, int(cy + 13 + u * 28), 1)
    # the worm: limp and flat at first, then it lifts its head and wiggles
    lift = 14 * revived
    hx = 70
    pts = []
    for i in range(9):
      x = hx - i * 6
      wob = (3 * math.sin(t * 0.5 - i * 0.8)) * revived
      y = ground - 4 - (lift * max(0, 1 - i / 4.0)) + wob
      pts.append((x, y))
    worm(o, pts, 3)
    if revived < 0.5:                         # dry worm: tired face, one drop of sweat
      o.hline(int(pts[0][0]) - 1, int(pts[0][1]) + 1, 4, 0)
    else:                                     # happy worm: a smile
      o.hline(int(pts[0][0]) - 1, int(pts[0][1]) + 2, 4, 0)
    # hearts float up from the happy worm
    if t >= 62:
      for s in range(3):
        u = ((t - 62 + s * 9) % 27) / 27.0
        heart(o, 78 + s * 14 + int(3 * math.sin(u * 8 + s)), int(ground - 18 - 30 * u), 3)


SHOWS = [Name, Art]
