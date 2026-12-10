# Food Waste Solutions: two shows for the bin's screen. Copy anything you like!
# Name: the letters tumble in jumbled up, then each one spins and slides into its right place, like a puzzle.
# Art:  an apple falls to a worm, which chomps it down to the core, then a heart pops up.
import math
from showkit import *

TEAM = "Food Waste Solutions"

# the three lines of the name: (text, x scale, y scale, top y)
LINES = [("FOOD", 2, 2, 3), ("WASTE", 2, 2, 23), ("SOLUTIONS", 1.75, 2, 43)]


class Name:
  name = "Food Waste Solutions: puzzle"
  frames = 90
  fps = 15
  hold = 1800

  def __init__(self):
    r = Rand(5)
    # every letter: its centre when solved, and its dots measured from that centre
    self.homes = []
    self.shapes = []
    for text, sx, sy, y in LINES:
      x0 = (W - text_width(text, sx)) / 2
      for i, ch in enumerate(text):
        self.homes.append((x0 + i * 8 * sx + 4 * sx, y + 4 * sy))
        self.shapes.append([(dx - 4 * sx, dy - 4 * sy) for (dx, dy) in text_dots(ch, 0, 0, sx, sy)])
    n = len(self.homes)
    # the jumble: every letter starts in some other letter's place
    order = list(range(n))
    for i in range(n - 1, 0, -1):
      j = r.int(0, i)
      order[i], order[j] = order[j], order[i]
    self.jumble = [self.homes[order[i]] for i in range(n)]
    # random turns, drop delays and solve delays
    self.spin = [r.int(1, 3) * 1.5708 * (1 if r.int(0, 1) else -1) for _ in range(n)]
    self.drop_delay = [r.int(0, 14) for _ in range(n)]
    self.solve_delay = [r.int(0, 18) for _ in range(n)]

  def draw(self, o, t):
    for i in range(len(self.homes)):
      hx, hy = self.homes[i]
      jx, jy = self.jumble[i]
      drop = progress(t, self.drop_delay[i], 14)
      if drop <= 0:
        continue
      solve = ease(progress(t, 28 + self.solve_delay[i], 30))
      # where the letter is: falls into its jumbled spot, then slides to its real one
      x = lerp(jx, hx, solve)
      y = lerp(jy - 70 * (1 - bounce(drop)), hy, solve)
      ang = self.spin[i] * (1 - solve)
      c, s = math.cos(ang), math.sin(ang)
      for (dx, dy) in self.shapes[i]:
        px = x + dx * c - dy * s
        py = y + dx * s + dy * c
        o.fill_rect(int(px + 0.5), int(py + 0.5), 2, 2, 1)


class Art:
  name = "Food Waste Solutions: chomp"
  frames = 80
  fps = 15
  hold = 800

  def draw(self, o, t):
    cyc, k = t // 40, t % 40                     # two apples, 40 frames each
    # soil along the bottom
    o.hline(0, 58, 128, 1)
    r = Rand(3)
    for _ in range(18):
      o.fill_rect(r.int(2, 124), r.int(60, 62), 3, 2, 1)
    # the worm comes up out of the soil, leaning toward the apple
    lean = int(3 * math.sin(t * 0.3))
    head_x, head_y = 52 + lean, 34
    pts = [(head_x, head_y), (head_x - 5, head_y + 6), (head_x - 9, head_y + 12), (head_x - 12, head_y + 18)]
    worm(o, pts, 5, eyes=False)
    # eye, and a mouth that opens and shuts while chomping
    chomping = 12 <= k < 34
    open_ = chomping and (k // 3) % 2 == 0
    o.fill_rect(head_x + 1, head_y - 4, 2, 3, 0)
    if open_:
      o.fill_rect(head_x + 2, head_y, 5, 4, 0)
    else:
      o.hline(head_x + 1, head_y + 3, 5, 0)
    # the apple: falls in, gets three bites, leaving only the core, which is swallowed
    ax = 70
    ay = lerp(-4, 34, ease_in(progress(k, 0, 10)))
    if k < 34:
      bites = 0 if k < 15 else 1 if k < 21 else 2 if k < 27 else 3
      o.ellipse(ax, int(ay), 8, 8, 1, True)
      o.vline(ax, int(ay) - 12, 5, 1)            # the stem
      o.fill_rect(ax + 1, int(ay) - 12, 4, 2, 1)  # a leaf
      for b in range(bites):
        o.ellipse(ax - 9 + b * 2, int(ay) - 6 + b * 6, 5, 5, 0, True)
      if bites == 3:
        o.ellipse(ax - 5, int(ay), 6, 9, 0, True)
    # "NOM" while it chomps
    if open_:
      o.text("NOM", 88, 14 + (k % 6), 1)
    # a heart floats up when the apple is gone
    if k >= 34:
      heart(o, head_x + 14, head_y - 6 - (k - 34) * 2, 4)
    if cyc == 1 and k >= 34:
      heart(o, 100, 20, 5)

SHOWS = [Name, Art]
