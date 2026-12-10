"""The teams' shows, rendered:  micropython tools/gen-team-shows.py [only-slug ...]

Each docs/shows/teams/<slug>.py (not showkit.py) is one team's two shows, a MicroPython program a
kid can read and copy:
    TEAM = "Worm Wizards"
    class Name: ...   # the team's name, animated     (name, frames <= 100, fps 1-20, draw(o, t))
    class Art: ...    # a picture show for the team
    SHOWS = [Name, Art]
This runs each against the real OLED framebuf (the MicroPython unix port) and writes
docs/shows/teams/<slug>-name.pbm and <slug>-art.pbm (the show-file format of docs/shows.html,
played by lib/pbmshow.py), then docs/shows/teams/index.json for the lab guide's gallery.
A show that breaks a rule (too many frames, a bad speed, an error while drawing) is reported and
left out; the others still render. Exit status 1 if any failed.
"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib"); sys.path.insert(0, "docs/shows/teams")
import json, os, time
import ssd1306

DIR = "docs/shows/teams"
MAX_FRAMES = 100


class FakeI2C:
  def writeto(self, *a): pass
  def writeto_mem(self, *a): pass


def frame_bytes(o):
  buf = bytearray(1024)
  for y in range(64):
    for x in range(128):
      if o.pixel(x, y):
        buf[y * 16 + (x >> 3)] |= 0x80 >> (x & 7)
  return buf


def render(o, cls, path):
  show = cls()
  n, fps = int(show.frames), int(getattr(show, "fps", 10))
  hold = int(getattr(show, "hold", 600))
  if not 1 <= n <= MAX_FRAMES:
    raise ValueError("frames is %d: a show has 1 to %d" % (n, MAX_FRAMES))
  if not 1 <= fps <= 20:
    raise ValueError("fps is %d: 1 to 20" % fps)
  lit = 0
  with open(path, "wb") as f:
    for t in range(n):
      o.fill(0)
      show.draw(o, t)
      b = frame_bytes(o)
      for v in b:
        lit += 1 if v else 0
      f.write(("P4\n# fps %d\n# hold %d\n128 64\n" % (fps, hold)) if t == 0 else "P4\n128 64\n")
      f.write(b)
  if not lit:
    raise ValueError("every frame is blank")
  return {"title": getattr(show, "name", cls.__name__), "frames": n, "fps": fps, "hold": hold}


def main():
  only = sys.argv[1:]
  o = ssd1306.SSD1306_I2C(128, 64, FakeI2C())
  idx_path = DIR + "/index.json"
  try:
    index = json.load(open(idx_path))
  except (OSError, ValueError):
    index = []
  keep = {}
  bad = 0
  for fn in sorted(os.listdir(DIR)):
    if not fn.endswith(".py") or fn == "showkit.py" or fn.startswith("_"):
      continue
    slug = fn[:-3]
    if only and slug not in only:
      continue
    try:
      mod = __import__(slug)
      shows = mod.SHOWS
      team = mod.TEAM
    except Exception as e:
      print("FAIL %s: %r" % (fn, e))
      bad += 1
      continue
    for cls, kind in zip(shows, ("name", "art")):
      path = "%s/%s-%s.pbm" % (DIR, slug, kind)
      t0 = time.ticks_ms() if hasattr(time, "ticks_ms") else 0
      try:
        info = render(o, cls, path)
      except Exception as e:
        print("FAIL %s %s: %r" % (slug, kind, e))
        bad += 1
        keep.pop((slug, kind), None)
        continue
      info.update({"team": team, "slug": slug, "kind": kind, "file": "%s-%s.pbm" % (slug, kind), "code": fn})
      keep[(slug, kind)] = info
      print("ok   %-28s %-4s %3d frames %2d fps  %s" % (team, kind, info["frames"], info["fps"], info["title"]))
  if only:                                         # a check of some: the index is made by a full run
    print("(index.json not changed: run with no names to make it)")
  else:
    out = sorted(keep.values(), key=lambda e: (e["team"].lower(), e["kind"] != "name"))
    with open(idx_path, "w") as f:
      f.write(json.dumps(out))
    print("%d shows in %s" % (len(out), idx_path))
  if bad:
    sys.exit(1)


main()
