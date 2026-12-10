# The Magical Pot of Worms: two shows for the bin's screen. Copy anything you like!
# Name: the letters bubble up out of a cooking pot, wobbling as they float into their places.
# Art:  worms jump out of a big bubbling cauldron in arcs and dive back in; the fire flickers underneath.
import math
from showkit import *

TEAM = "The Magical Pot of Worms"


def pot(o, y_shift, t):
  """The little cooking pot at the bottom of the screen (y_shift pushes it down)."""
  y = int(y_shift)
  o.fill_rect(34, 52 + y, 60, 14, 1)             # the body of the pot
  o.ellipse(64, 52 + y, 30, 5, 1, True)          # the rim
  o.ellipse(64, 51 + y, 25, 3, 0, True)          # the dark opening
  o.fill_rect(24, 54 + y, 10, 3, 1)              # two handles
  o.fill_rect(94, 54 + y, 10, 3, 1)
  for k in range(3):                             # bubbles popping at the top of the pot
    bx = 50 + k * 14 + int(3 * math.sin(t * 0.5 + k))
    r = 1 + (t + k * 2) % 3
    o.ellipse(bx, 46 + y - (t + k * 3) % 4, r, r, 1)


class Name:
  name = "The Magical Pot of Worms: bubbling up"
  frames = 85
  fps = 15
  hold = 1500

  def __init__(self):
    # three lines: (words, y, scale). Each letter gets a place to float to.
    self.letters = []
    lines = [("THE MAGICAL", 3, 1), ("POT OF", 15, 2), ("WORMS", 37, 3)]
    r = Rand(5)
    for words, y, s in lines:
      x0 = 64 - len(words) * 8 * s // 2
      for i in range(len(words)):
        if words[i] != " ":
          # (letter, final x, final y, scale, start delay, how far it sways)
          self.letters.append((words[i], x0 + i * 8 * s + 4 * s, y + 4 * s, s, int(len(self.letters) * 1.6), r.range(5, 12)))

  def draw(self, o, t):
    pot_down = 70 * ease_in(progress(t, 36, 16))   # at the end the pot sinks away
    if pot_down < 20:
      pot(o, pot_down, t)
    for ch, tx, ty, s, delay, sway in self.letters:
      u = progress(t, delay, 26)
      if u <= 0:
        continue
      # rise from the pot's opening, swaying side to side less and less
      x = lerp(64, tx, ease(u)) + sway * (1 - u) * math.sin(u * 9)
      y = lerp(48, ty, ease_out(u))
      size = s * (0.4 + 0.6 * ease(u * 2))         # the letter grows as it rises
      if y > 36:                                   # near the pot: a dark halo keeps the letter readable
        for hx, hy in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
          big_text(o, ch, x - 4 * size + hx, y - 4 * size + hy, size, None, 0)
      big_text(o, ch, x - 4 * size, y - 4 * size, size)


class Art:
  name = "The Magical Pot of Worms: jumpers"
  frames = 90
  fps = 15

  def worm_jump(self, o, t, start, dx, height):
    """A worm that jumps out of the pot, arcs over, and dives back in."""
    u = ((t - start) % 36) / 30.0                # 30 frames of jump, 6 frames of rest
    if u > 1:
      return
    pts = []
    for i in range(7):
      v = u - i * 0.04                           # each body part follows where the head was a moment ago
      if 0 <= v <= 1:
        x = 64 + dx * math.sin(math.pi * v) + 2 * math.sin(t * 0.8 + i)
        y = 26 - height * math.sin(math.pi * v)
        pts.append((x, y))
    if len(pts) > 1:
      worm(o, pts, 3)

  def draw(self, o, t):
    # the fire under the pot: three flickering flames
    for k in range(5):
      h = 3 + (t + k * 3) % 5
      fx = 46 + k * 9
      for row in range(h):
        o.hline(fx - (h - row) // 2, 63 - row, (h - row) + 1, 1)
    # the big cauldron
    o.ellipse(64, 42, 28, 17, 1, True)
    o.ellipse(64, 26, 26, 5, 1, True)
    o.ellipse(64, 26, 20, 2, 0, True)            # the opening
    o.fill_rect(42, 55, 5, 6, 1)                 # legs
    o.fill_rect(82, 55, 5, 6, 1)
    o.text("WORMS", 44, 38, 0)                   # a label in dark letters
    for k in range(3):                           # bubbles at the opening
      o.ellipse(52 + k * 12, 26 - (t + k * 4) % 5, 2, 2, 1)
    # three worms taking turns to jump out
    self.worm_jump(o, t, 0, -34, 20)
    self.worm_jump(o, t, 12, 34, 20)
    self.worm_jump(o, t, 24, 0, 24)


SHOWS = [Name, Art]
