# The Wrigglers: two shows for the bin's screen. Copy anything you like!
# Name: a worm wriggles through the name, and every letter it passes wriggles with it.
# Art:  three worms wriggle up out of the soil, wave, and dive back down.
import math
from showkit import *

TEAM = "The Wrigglers"


class Name:
  name = "The Wrigglers: wriggle wave"
  frames = 80
  fps = 15
  hold = 1200

  def draw(self, o, t):
    center_big(o, "THE", 10, 2)                  # the small word on top stays still
    word = "WRIGGLERS"
    sx = 13                                      # each letter 13 dots apart, 1.5 times as big
    x0 = (W - len(word) * sx) // 2
    head = -20 + t * 2.2                         # where the worm's head is now
    for i, ch in enumerate(word):
      cx = x0 + i * sx + 6
      near = max(0.0, 1 - abs(cx - head) / 26.0)          # letters near the worm wriggle hardest
      dy = 6 * near * math.sin(t * 0.9 + i * 1.1)
      big_text(o, ch, x0 + i * sx, 34 + dy, 1.5, 2)
    if head < W + 30:                            # the worm itself, along the bottom
      wiggle_worm(o, head, 58, 9, 3.5, 2.5, t * 0.8, 2)


class Art:
  name = "The Wrigglers: up from the soil"
  frames = 90
  fps = 15

  def draw(self, o, t):
    o.hline(0, 50, W, 1)                         # the top of the soil, with crumbs under it
    r = Rand(3)
    for _ in range(30):
      o.pixel(r.int(0, 127), r.int(53, 63), 1)
    for k, x in enumerate((24, 64, 104)):
      u = (t - k * 10) % 90                      # each worm takes its turn, 10 frames after the last
      up = ease_out(progress(u, 0, 20)) - ease_in(progress(u, 55, 20))
      h = 34 * up                                # how far out of the soil
      if h < 2:
        continue
      sway = math.sin(t * 0.35 + k) * (4 if 20 <= u < 55 else 1)
      n = max(2, int(h / 4))
      pts = [(x + sway * (1 - i / float(n)), 50 - h + i * 4) for i in range(n)]
      o.fill_rect(x - 5, 51, 11, 2, 0)          # the hole it comes out of
      worm(o, pts, 3)
      if 25 <= u < 50:                           # a wave hello: a little heart pops up
        heart(o, pts[0][0] + 11, pts[0][1] + 2 - (u - 25) * 0.3, 4)

SHOWS = [Name, Art]
