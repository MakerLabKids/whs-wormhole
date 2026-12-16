"""The worm bin's power-on sequence (projects/worm-bin/main.py), off-board:
    micropython tools/picotest/test_startup.py [frames.json [docs/shows/teams/soil-keepers]]
Runs main.py's own power-on section with the real Display, shows and OLED driver on the fake
clock: what goes up, in what order, for how long. Three bins: one with its team's shows, a teacher's
message and a Burrow by 15 s; one with none of it; one that connects late. With a file name it
also writes every frame of the first (tools/boot-preview.html plays it; tools/startup-gif.py)."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import faketime
sys.modules["time"] = faketime
import os, gc
import ssd1306, picolab, wormshow, pbmshow

picolab.log = lambda *a: None
picolab.say = lambda *a: None
picolab.station_name = lambda: "Bin 40"

with open("projects/worm-bin/main.py") as _f:   # closed now: a file left to the GC closes its number later, under a show file that took it
  SRC = _f.read()
SECTION = SRC[SRC.index("# The power-on sequence (see START_DATA_MS"):SRC.index("display.boot(boot_steps)\n") + 25]
CONFIG = {}
for k in ("START_DATA_MS", "START_LINK_MS", "START_LOOKING_MS", "START_MLK_MS", "FAN_BOOT_S", "READ_EVERY_MS"):
  line = [l for l in SRC.split("\n") if l.startswith(k + " = ")][0]
  CONFIG[k] = int(line.split("=")[1].split("#")[0])

DIR = "/tmp/picotest-startup"
for p in (DIR, DIR + "/shows"):
  try:
    os.mkdir(p)
  except OSError:
    pass
pbmshow.SHOW_DIR = DIR + "/shows"


def make_show(name, frames, fps, hold):
  """A team show as the website makes it: frames of 128x64, fps and hold in the first header."""
  with open("%s/%s.pbm" % (pbmshow.SHOW_DIR, name), "wb") as f:
    for i in range(frames):
      f.write(b"P4\n" + (b"# fps %d\n# hold %d\n" % (fps, hold) if i == 0 else b"") + b"128 64\n")
      f.write(bytes([0xFF if (i + j // 16) % 7 == 0 else 0 for j in range(1024)]))


class FakeI2C:
  def writeto(self, *a): pass
  def writeto_mem(self, *a): pass


class Oled(ssd1306.SSD1306_I2C):
  out = None                                   # a file: every frame that changed, as hex
  last = None
  fail_at = None                               # ms: one write times out then (bin 41, 2026-12-16)
  def show(self):
    if Oled.fail_at is not None and faketime.ticks_diff(faketime.ticks_ms(), T0) >= Oled.fail_at:
      Oled.fail_at = None
      raise OSError(110)
    if not Oled.out or self.buffer == Oled.last:
      return
    Oled.last = bytes(self.buffer)
    buf = bytearray(1024)
    for y in range(64):
      for x in range(128):
        if self.pixel(x, y):
          buf[y * 16 + (x >> 3)] |= 0x80 >> (x & 7)
    if True:
      Oled.out.write('%s[%d, "%s"]' % ("," if Oled.n else "", faketime.ticks_diff(faketime.ticks_ms(), T0), "".join("%02x" % b for b in buf)))
      Oled.n += 1
    gc.collect()


class Rec(picolab.Display):
  """The Display, noting what goes up when: (ms, what)."""
  def __init__(self):
    picolab.Display.__init__(self)
    self.oled = Oled(128, 64, FakeI2C())
    self.seen = []
  def _connect(self):
    self.oled = Oled(128, 64, FakeI2C())
  def note(self, what):
    t = faketime.ticks_diff(faketime.ticks_ms(), T0)
    if not self.seen or self.seen[-1][1] != what:
      self.seen.append((t, what))
  def _start_show(self, cls, now, first=0):
    self.note("show " + str(getattr(cls, "name", None) or cls.__name__))
    picolab.Display._start_show(self, cls, now, first)
  def _put_card(self, card, now):
    self.note("card " + card[0])
    picolab.Display._put_card(self, card, now)
  def _draw(self):
    if self._boot_data or self._boot is None:
      self.note("data " + str(self._lines[0]))
    picolab.Display._draw(self)


class App:
  def __init__(self, link):
    self.bin, self.edge_name, self.edge_cloud, self._link = {"team": "Soil Keepers"}, "burrow0", True, link
  def link(self):
    return self._link


class Msgs:
  def __init__(self, cards):
    self.cards = cards
  def teacher_cards(self):
    return self.cards


REAL = sys.argv[2] if len(sys.argv) > 2 else None


def run(team_shows, join_ms, link, msgs, connect_ms=None, out=None):
  """One power-on, 70 s: the Wi-Fi join ends at join_ms (app and messages appear); the link is
  `link` then; at connect_ms the main loop sees it come (it puts the CONNECTED notice up)."""
  global T0
  gc.collect()        # the cases before: what they left goes now, not in the middle of reading a show file (the unix
                      # port hands a closed file's number to the next open; a late finaliser closed it under a scan)
  for n in ("team-name", "team-picture"):
    try:
      os.remove("%s/%s.pbm" % (pbmshow.SHOW_DIR, n))
    except OSError:
      pass
  if team_shows and REAL:                     # a team's real shows (docs/shows/teams/<team>-name.pbm, -art.pbm)
    for src, n in (("-name", "team-name"), ("-art", "team-picture")):
      with open(REAL + src + ".pbm", "rb") as f, open("%s/%s.pbm" % (pbmshow.SHOW_DIR, n), "wb") as g:
        g.write(f.read())
  elif team_shows:
    make_show("team-name", 100, 15, 1800)
    make_show("team-picture", 90, 15, 1000)
  T0 = faketime.ticks_ms()
  Oled.out, Oled.n, Oled.last = out, 0, None
  d = Rec()
  d.MOSTLY_DATA, d.HOLD_MS, d.marquee = True, 20000, "Woodstock High School"
  d.shows = pbmshow.playlist(wormshow.SHOWS, list_file=DIR + "/none.txt") if team_shows else list(wormshow.SHOWS)
  if team_shows:     # the website's order: the team's two first
    d.shows = [s for s in d.shows if getattr(s, "name", "") in ("team-name", "team-picture")] + list(wormshow.SHOWS)
  d.CARD_MS = 4000
  g = dict(CONFIG)
  g.update({"picolab": picolab, "wormshow": wormshow, "pbmshow": pbmshow, "display": d, "fan": None,
            "PARTS": [], "DS": None, "WORM_SHOWS": True, "FAN_BOOT_DEMO": False,
            "screen_rows": lambda dd: [("AIR: 21.6C 88%", "sensor"), ("SOIL: 21.6C", "sensor")],
            "screen_pages": lambda rows: [rows]})
  exec(SECTION, g)
  app = None
  for i in range(8000):                        # 80 s, a tick every 10 ms
    faketime.advance(0.01)
    t = faketime.ticks_diff(faketime.ticks_ms(), T0)
    if app is None and t >= join_ms:
      app = g["app"] = App(link)
      g["messages"] = Msgs(msgs)
    if connect_ms is not None and t >= connect_ms and app._link != "ok":
      app._link = "ok"                         # what the main loop does when link() changes
      g["link_was"] = "ok"
      d.notice("CONNECTED", g["link_lines"](), g["START_LINK_MS"])
    if d._boot is not None or d._boot_data:
      d.show(["Bin 40", "AIR: 21.6C 88%", "SOIL: 21.6C", "MOIST: 96%", "DIST: 85 mm"])
    else:
      d.show(["Bin 40: Soil Keepers", "AIR: 21.6C 88%", "SOIL: 21.6C"])
    d.tick()
  return d


def lengths(seen):
  seen = [x for i, x in enumerate(seen) if i or x[1] != "data Bin 40"]    # the screen before the logo
  seen = [x for i, x in enumerate(seen) if not (x[1] == "data Bin 40" and i + 1 < len(seen) and seen[i + 1][1] == "data Bin 40: Soil Keepers"
                                                 and seen[i + 1][0] - x[0] < 600)]   # the title catching up (a sweep)
  return [(what, round((seen[i + 1][0] - t) / 1000, 1)) for i, (t, what) in enumerate(seen[:-1])]


def near(a, b, slack=0.3):
  return abs(a - b) <= slack


# 1. Bin 40 with its team's shows, on Wi-Fi and through to a Burrow by 15 s, the teacher's message
out = open(sys.argv[1], "w") if len(sys.argv) > 1 else None
if out:
  out.write('{"frames": [')
teacher = [("FROM MS. T", ["Feed the worms", "on Friday!"])]
d = run(True, 15000, "ok", teacher, out=out)
if out:
  out.write('], "end": 70000}')
  out.close()
got = lengths(d.seen)
for what, s in got:
  print("  %5.1f s  %s" % (s, what))
want = ["show Woodstock High", "show team-name", "data Bin 40", "card CONNECTED", "data Bin 40", "show team-picture",
        "data Bin 40", "card FROM MS. T", "show Maker Lab Kids", "data Bin 40: Soil Keepers", "show Big Worm"]
assert [w for w, _ in got[:len(want)]] == want, got
secs = dict(got[:len(want) - 1])
assert near(secs["show Woodstock High"], 4.0), got
assert near(secs["show team-name"], 99 / 15 + 1.8), got           # 100 frames at 15 fps, 1.8 s on the last
assert near(secs["show team-picture"], 89 / 15 + 1.0), got
assert near(secs["card CONNECTED"], 8.5) and near(secs["card FROM MS. T"], 4.0), got
assert near(secs["show Maker Lab Kids"], 1.5), got
assert all(near(s, 5.0) for w, s in got[:8] if w == "data Bin 40"), got
end = sum(s for _, s in got[:want.index("data Bin 40: Soil Keepers")])
assert 46 < end < 50, end                                           # about 48 s
assert 20 <= got[9][1] <= 26.5, got      # then the cycle: readings DATA_S (and the long name's pass ends), then the
print("bin with everything: %.1f s, then the cycle; its first show is Big Worm (the team's already played)" % end)

# 2. A new bin: no team shows, no message, no Burrow
d = run(False, 15000, "none", [])
got = lengths(d.seen)
want = ["show Woodstock High", "data Bin 40", "card CONNECTING", "data Bin 40", "show Maker Lab Kids", "data Bin 40: Soil Keepers"]
assert [w for w, _ in got[:len(want)]] == want, got
assert near(dict(got)["card CONNECTING"], 2.0), got
print("bare bin: logo, readings, Looking for a Burrow 2 s, readings, Maker Lab Kids, the cycle (%.1f s)" % sum(s for _, s in got[:5]))

# 3. Wi-Fi is slow: not there at the connection card's turn; the Burrow takes it at 30 s
d = run(True, 25000, "none", [], connect_ms=30000)
got = lengths(d.seen)
names = [w for w, _ in got]
assert names[:4] == ["show Woodstock High", "show team-name", "data Bin 40", "card CONNECTING"], got
i = names.index("card CONNECTED")
assert names[i - 1] == "show team-picture" and names[i + 1] == "data Bin 40", got   # it came during the picture: right after it, not over it
at = sum(s for _, s in got[:i])
assert near(got[i][1], 8.5) and at >= 30, (got, at)
assert names.count("card CONNECTED") == 1, got
print("late Burrow: CONNECTED went up at %.1f s, right after the team's picture (it came during it)" % at)
# 4. A write to the screen times out in the middle of the team's name (bin 41 froze there for good)
Oled.fail_at = 8000
d = run(True, 9000, "ok", [])
names = [w for w, _ in lengths(d.seen)]
assert Oled.fail_at is None, "the write failed"
for w in ("card CONNECTED", "show team-picture", "show Maker Lab Kids", "data Bin 40: Soil Keepers", "show Big Worm"):
  assert w in names, (w, names)
print("a write timed out mid-show: the screen came back %s and the sequence went on" % names[2:4])
print("power-on sequence OK")
