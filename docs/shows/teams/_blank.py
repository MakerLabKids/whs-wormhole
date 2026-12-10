# Your own show, made with code. o is the bin's screen: 128 dots wide (x is 0 to 127, left to right),
# 64 tall (y is 0 to 63, top to bottom). draw(o, t) runs once for every frame: t counts 0, 1, 2 ...
# up to frames - 1, and the screen starts black each time. Change a number, press Run, see what happens.
from showkit import *
import math


class MyShow:
    name = "My show"
    frames = 40          # how many frames: 1 to 100
    fps = 15             # frames a second: 1 to 20

    def draw(self, o, t):
        x = t * 3                                  # 3 dots further right every frame
        o.fill_rect(x, 40, 16, 16, 1)              # a lit box: x, y, width, height, 1 = lit
        y = 20 + int(10 * math.sin(t / 4))         # up and down, smoothly
        o.ellipse(100, y, 8, 8, 1, True)           # a lit ball: middle x, y, width, height
        o.text("HI!", 4, 4, 1)                     # words, 8 dots tall


SHOWS = [MyShow]
