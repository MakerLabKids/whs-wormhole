"""A contact sheet of a show file, to look at:  python3 tools/show-sheet.py in.pbm out.png [every]

Every `every`-th frame (default: enough for about 24 tiles), each at 2x, lit dots light blue on
black, numbered, in rows of 4. For checking a show by eye without a board.
"""
import sys
from PIL import Image, ImageDraw


def frames_of(b):
  i, out, notes = 0, [], {}

  def tok():
    nonlocal i
    t = b""
    while i < len(b):
      c = b[i:i + 1]
      if c == b"#":
        e = b.find(b"\n", i)
        line = b[i + 1:e if e >= 0 else len(b)].split()
        if len(line) >= 2:
          notes[line[0].decode()] = line[1].decode()
        i = e if e >= 0 else len(b)
        if t:
          return t
        continue
      i += 1
      if c.isspace():
        if t:
          return t
        continue
      t += c
    return t or None

  while i < len(b):
    m = tok()
    if not m:
      break
    w, h = int(tok()), int(tok())
    rb = (w + 7) // 8
    out.append((w, h, b[i:i + rb * h]))
    i += rb * h
  return out, notes


def main():
  src, dst = sys.argv[1], sys.argv[2]
  fr, notes = frames_of(open(src, "rb").read())
  every = int(sys.argv[3]) if len(sys.argv) > 3 else max(1, (len(fr) + 23) // 24)
  pick = list(range(0, len(fr), every))
  if pick[-1] != len(fr) - 1:
    pick.append(len(fr) - 1)
  S, cols = 2, 4
  tw, th = 128 * S + 8, 64 * S + 20
  rows = (len(pick) + cols - 1) // cols
  img = Image.new("RGB", (cols * tw, rows * th), (40, 44, 52))
  d = ImageDraw.Draw(img)
  for k, n in enumerate(pick):
    w, h, bits = fr[n]
    ox, oy = (k % cols) * tw + 4, (k // cols) * th + 16
    d.rectangle([ox, oy, ox + 128 * S - 1, oy + 64 * S - 1], fill=(5, 7, 11))
    x0, y0, rb = (128 - w) // 2, (64 - h) // 2, (w + 7) // 8
    for y in range(h):
      for x in range(w):
        if bits[y * rb + (x >> 3)] & (0x80 >> (x & 7)):
          px, py = ox + (x0 + x) * S, oy + (y0 + y) * S
          d.rectangle([px, py, px + S - 1, py + S - 1], fill=(191, 230, 255))
    d.text((ox, oy - 14), "frame %d" % n, fill=(200, 200, 200))
  img.save(dst)
  print("%s: %d frames, fps %s, hold %s ms -> %s (%d shown)" % (src, len(fr), notes.get("fps"), notes.get("hold"), dst, len(pick)))


main()
