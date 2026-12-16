"""Display layout + title marquee, off-board:
    micropython tools/picotest/test_display.py
(uses the stubs and the fake clock; no Burrow, no network)."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import faketime
sys.modules["time"] = faketime
import picolab

D = picolab.Display
layout = D.layout
assert layout(5) == [0, 23, 34, 45, 56], layout(5)             # title + 4 readings, 11 px
assert layout(6) == [0, 12, 23, 34, 45, 56], layout(6)         # + 5 still 11 px
assert layout(7) == [0, 11, 20, 29, 38, 47, 56], layout(7)     # + 6 tightens to 9 px
assert layout(5, bar=True) == [0, 17, 28, 39, 50], layout(5, bar=True)
assert layout(4, bar=True) == [0, 28, 39, 50], layout(4, bar=True)
assert layout(1) == [0] and layout(2) == [0, 56], (layout(1), layout(2))
assert layout(5, title=False) == [0, 11, 22, 33, 44], layout(5, title=False)
assert layout(7, title=False) == [0, 9, 18, 27, 36, 45, 54], layout(7, title=False)

for n in range(1, 8):
    ys = layout(n)
    assert ys[-1] + D.FONT <= D.PANEL, (n, ys)                         # on the panel
    assert n < 2 or ys[1] >= D.RULE_Y + 2, (n, ys)                      # clear of the rule
    assert all(b - a >= D.FONT + 1 for a, b in zip(ys[1:], ys[2:])), (n, ys)
    assert n < 2 or ys[-1] + D.FONT == D.PANEL, (n, ys)                 # bottom-justified
for n in range(2, 6):
    ys = layout(n, bar=True)
    assert ys[-1] + D.BAR_Y == D.BAR_Y + ys[-1] and ys[-1] + D.FONT == D.BAR_Y and ys[1] >= D.RULE_Y + 2, (n, ys)


class FakeOled:
    def __init__(self): self.calls = []; self.lines = []; self.shows = 0; self.icons = []
    def fill(self, c): pass
    def show(self): self.shows += 1
    def rect(self, *a): pass
    def fill_rect(self, *a): pass
    def text(self, s, x, y): self.calls.append((s, x, y))
    def hline(self, x, y, w, c): self.lines.append((x, y, w))
    def ellipse(self, *a): self.icons.append(("ellipse",) + a)
    def line(self, *a): self.icons.append(("line",) + a)
    icons = None
    def title(self):
        t = [c for c in self.calls if c[2] == 0]
        return t[0] if t else None


def fresh(lines, **kw):
    d = D(); d.oled = FakeOled(); d.show(lines, **kw); return d

# a short title is centered, underlined to its own width; readings at the left
d = fresh(["The Wrigglers", "AIR: 23.1C 46%", "PRESS: 1028 hPa", "MOIST: 84%", "DIST: 242 mm"])
assert d.oled.title() == ("The Wrigglers", 12, 0), d.oled.title()          # (128 - 13*8) // 2
assert [(x, y) for _, x, y in d.oled.calls if y] == [(0, 23), (0, 34), (0, 45), (0, 56)], d.oled.calls
assert d.oled.lines == [(12, 9, 13 * 8)], d.oled.lines
d = fresh(["Sixteen chars!!!", "x"])
assert d.oled.title() == ("Sixteen chars!!!", 0, 0) and d.oled.lines == [(0, 9, 128)]
# with a bar, 5 rows max; 7 without; the splash is plain rows
d = fresh(list("abcdefg"), bar=0.5)
assert sorted(y for _, _, y in d.oled.calls) == [0, 17, 28, 39, 50], d.oled.calls
d = fresh(list("abcdefg"))
assert sorted(y for _, _, y in d.oled.calls) == [0, 11, 20, 29, 38, 47, 56], d.oled.calls
d = fresh(["WOODSTOCK", "HIGH SCHOOL"], title=False)
assert [(x, y) for _, x, y in d.oled.calls] == [(0, 0), (0, 11)] and d.oled.lines == [], d.oled.calls
# a lone row is just a row
d = fresh(["a title that is far too long to fit"])
assert d.oled.calls == [("a title that is ", 0, 0)] and d.oled.lines == [], d.oled.calls

# ---- the marquee: hold 5 s, scroll the text through, hold again ------------
def run(d, ms):
    """advance the fake clock ms, ticking every 10 ms; return the titles drawn"""
    seen = []
    for _ in range(ms // 10):
        faketime.advance(0.01); d.oled.calls = []; d.tick()
        if d.oled.calls: seen.append(d.oled.title() or ("", 0, 0))
    return seen

d = fresh(["Dirt Nerds", "IN: 24.1C 71%"]); d.marquee = "Woodstock High School and Maker Lab Kids - Vermiculture PBL by:"
assert run(d, 4990) == [], "nothing moves during the hold"
seen = run(d, 20)
assert seen and seen[0][0] == d.marquee and seen[0][1] == 128, seen[:2]    # enters from the right
seen = run(d, 13000)                   # one full crossing (632 px at 50 px/s = 12.6 s)
xs = [x for t, x, _ in seen if t == d.marquee]
assert xs[0] == 127 and all(b - a == -1 for a, b in zip(xs, xs[1:])), xs[:5]  # a pixel at a time, every 20 ms
assert xs[-1] + len(d.marquee) * 8 == 1, xs[-1]                               # last frame: a sliver left, then gone
assert len(xs) == 632 - 1 - 1 + 1, len(xs)
back = [c for c in seen if c[0] == "Dirt Nerds"]
assert back and back[0][1] == (128 - 10 * 8) // 2 and d._mq is False, (back[:1], d._mq)   # home, centered
# the rule travelled with the text: never wider than the screen, never past the glyphs
d.oled.lines = []; d._mq, d._x = True, -200; d._draw()
assert d.oled.lines == [(0, 9, 128)], d.oled.lines
d._x = 100; d._draw()
assert d.oled.lines[-1] == (100, 9, 28), d.oled.lines[-1]
d._x = -8 * (len(d.marquee) - 4); d._draw()
assert d.oled.lines[-1] == (0, 9, 32), d.oled.lines[-1]
# a new reading during the scroll keeps the marquee where it was
d._mq, d._x = True, 40; d.oled.calls = []; d.show(["Dirt Nerds", "IN: 25.0C 70%"])
assert d.oled.title() == (d.marquee, 40, 0), d.oled.title()
# after the marquee the name holds another 5 s before it runs again
d = fresh(["Dirt Nerds", "x"]); d.marquee = "short marquee"
run(d, 5010)
assert d._mq is True
while d._mq:
    run(d, 10)
assert run(d, 4900) == [] and run(d, 200), "the second hold is 5 s too"

# the hold starts with the first titled screen, not when the Display was made (the splash comes first)
d = D(); d.oled = FakeOled(); d.marquee = "m"
d.show(["WOODSTOCK", "HIGH SCHOOL"], title=False); faketime.advance(3)
d.show(["Dirt Nerds", "x"])
assert run(d, 4990) == [] and run(d, 20), "5 s from the first titled screen"

# ---- a long name scrolls on its own, and still gets its 5 s ----------------
long = "The Magnificent Decomposers"            # 27 chars: wider than the screen
d = fresh([long, "x"])
assert d.oled.title() == (long, 0, 0) and d.oled.lines == [(0, 9, 128)], (d.oled.title(), d.oled.lines)
seen = run(d, 10000)                             # no marquee: it just keeps scrolling
xs = [x for t, x, _ in seen]
assert xs[0] == 128 and 128 in xs[1:] and all(t == long for t, _, _ in seen), xs[:3]
d = fresh([long, "x"]); d.marquee = "and the marquee"
seen = run(d, 4000)                              # inside the hold: only the name passes
assert seen and all(t == long for t, _, _ in seen), seen[:2]
seen = run(d, 30000)
order = []
for t, _, _ in seen:
    if not order or order[-1] != t: order.append(t)
assert order[:3] == [long, "and the marquee", long], order                  # name, marquee, name
first_mq = [c for c in seen if c[0] == "and the marquee"][0]
assert first_mq[1] == 128, first_mq                                           # it waited for the name's pass to end
print("display layout + marquee OK")

# ---- the shows: name, marquee, name, a show, name, marquee, name, the next show...
class Show:
    frames = 10
    def __init__(self): self.drawn = []
    def draw(self, o, t): self.drawn.append(t); o.text("frame", 0, 0)
class ShowA(Show): name = "A"
class ShowB(Show): name = "B"

def phases(d, ms):
    """what was on the title row, as it changed, over ms"""
    out = []
    for _ in range(ms // 10):
        faketime.advance(0.01); d.oled.calls = []; d.tick()
        if d.oled.calls:
            t = d.oled.title()[0]
            t = "show" if t == "frame" else ("mq" if t == d.marquee else "name")
            if not out or out[-1] != t: out.append(t)
    return out

d = fresh(["Dirt Nerds", "x"]); d.marquee = "short marquee"; d.shows = [ShowA, ShowB]
assert run(d, 4990) == [], "the first hold is untouched"
seen = phases(d, 40000)
assert seen[:6] == ["mq", "name", "show", "name", "mq", "name"], seen
assert seen[6:8] == ["show", "name"], seen
assert d._show_idx >= 2 and d._show is None, (d._show_idx, d._show)
# the shows ran in order, every frame once, at SHOW_FPS, then held the last frame
d = fresh(["Dirt Nerds", "x"]); d.marquee = "m"; d.shows = [ShowA, ShowB]
run(d, 5010); 
while d._mq: run(d, 10)
run(d, 5010)                                     # the second hold ends with a show
assert d._show and d._show.name == "A", d._show
show, t0, frames = d._show, faketime.ticks_ms(), []
while d._show:
    faketime.advance(0.01); d.oled.calls = []; d.tick()
    if d.oled.calls and d.oled.title()[0] == "frame": frames.append(faketime.ticks_diff(faketime.ticks_ms(), t0))
assert show.drawn == list(range(10)), show.drawn                             # every frame once, in order (0 came with the start)
assert all(b - a == 1000 // D.SHOW_FPS for a, b in zip(frames, frames[1:])), frames
assert faketime.ticks_diff(faketime.ticks_ms(), t0) - frames[-1] == D.SHOW_HOLD_MS, (frames[-1], faketime.ticks_ms() - t0)
assert d.oled.title() == ("Dirt Nerds", 24, 0), d.oled.title()             # straight back to the centered name
assert run(d, 4990) == [] and run(d, 20), "and a fresh 5 s hold"
while d._mq: run(d, 10)
run(d, 5010)
assert d._show and d._show.name == "B", d._show                              # the next one, in order
# new readings during a show wait: the show keeps the screen, the rows land after it
d.oled.calls = []; d.show(["Dirt Nerds", "MOIST: 50%"])
assert d.oled.calls == [], d.oled.calls
while d._show: run(d, 10)
assert ("MOIST: 50%", 0, 56) in d.oled.calls, d.oled.calls
# a stalled loop (a slow sensor sweep) skips frames; the show keeps its tempo and its length
d = fresh(["Dirt Nerds", "x"]); d.shows = [ShowA]
run(d, 5010); show = d._show; assert show and show.drawn == [0], show
run(d, 100)                                      # frames 1, 2
faketime.advance(0.3); d.tick()                  # 300 ms gone in one pass: straight to frame 8
assert show.drawn == [0, 1, 2, 8], show.drawn
while d._show: run(d, 10)
assert show.drawn == [0, 1, 2, 8, 9] and d._show_drawn == 5, show.drawn
assert faketime.ticks_diff(faketime.ticks_ms(), d._hold_at) < 20 and d.oled.title()[0] == "Dirt Nerds"
# a kid's show file sets its own speed and how long its last frame stays (lib/pbmshow.py)
class Video(Show): name = "V"; frames = 4; fps = 5; hold_ms = 1500
class Picture(Show): name = "P"; frames = 1; hold_ms = 4000
for cls, want_gap, want_hold in ((Video, 200, 1500), (Picture, None, 4000)):
    d = fresh(["Dirt Nerds", "x"]); d.shows = [cls]
    run(d, 5010); show, t0, frames = d._show, faketime.ticks_ms(), []
    assert show and show.drawn == [0], show
    while d._show:
        faketime.advance(0.01); d.oled.calls = []; d.tick()
        if d.oled.calls and d.oled.title()[0] == "frame": frames.append(faketime.ticks_diff(faketime.ticks_ms(), t0))
    assert show.drawn == list(range(cls.frames)), show.drawn
    if want_gap:
        assert all(b - a == want_gap for a, b in zip(frames, frames[1:])), frames
    total = faketime.ticks_diff(faketime.ticks_ms(), t0)
    want = (cls.frames - 1) * (1000 // getattr(cls, "fps", D.SHOW_FPS)) + want_hold
    assert abs(total - want) <= 10, (cls.name, total, want)
# shows without a marquee: name, show, name, show
d = fresh(["Dirt Nerds", "x"]); d.shows = [ShowA]
assert phases(d, 20000)[:4] == ["show", "name", "show", "name"]
# a long name: its passes, then a show, then its passes again
d = fresh([long, "x"]); d.marquee = ""; d.shows = [ShowA]
seen = phases(d, 15000)
assert seen[:3] == ["name", "show", "name"], seen
print("worm show cycle OK")

# ---- cards: a message after each show, CARD_MS, then the name holds again ----
cards = [("Go Worms!", ["line one", "", "sixteen chars!!!"]), None, ("B", ["b"])]
d = fresh(["Dirt Nerds", "x"]); d.marquee = ""; d.shows = [ShowA]; d.cards = lambda: cards.pop(0) if cards else None
run(d, 5010); show = d._show
while d._show: run(d, 10)
assert d._card == ("Go Worms!", ["line one", "", "sixteen chars!!!"]), d._card
t = d.oled.title(); assert t == ("Go Worms!", 28, 0) and (28, 9, 72) in d.oled.lines, (t, d.oled.lines)   # centered, underlined
ys = sorted(y for s, _, y in d.oled.calls if y)
assert ys == [23, 33, 43] and ("sixteen chars!!!", 0, 43) in d.oled.calls, d.oled.calls     # 3 rows at 10 px, centered in the band
d.oled.calls = []; d.show(["Dirt Nerds", "MOIST: 50%"])
assert d.oled.calls == [], "the rows wait behind the card"
t0 = faketime.ticks_ms()
while d._card: run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - D.CARD_MS) <= 20 and d.oled.title()[0] == "Dirt Nerds"
assert run(d, 4990) == [] and run(d, 20), "then a fresh hold"
while d._show: run(d, 10)
assert d._card is None, "no card this time: cards() said None"
run(d, 5010)
while d._show: run(d, 10)
assert d._card == ("B", ["b"]), d._card
# no shows at all: the card takes the show's turn (name, card, name, card...)
d = fresh(["Dirt Nerds", "x"]); d.marquee = "m"; d.cards = lambda: ("Hi", ["there"])
run(d, 5010)
while d._mq: run(d, 10)
run(d, 5010)
assert d._card == ("Hi", ["there"]), d._card
print("cards OK")

# ---- the power-on sequence: hold, show, card, card, show, boot messages, then the cycle ----
d = D(); d.oled = FakeOled(); d.marquee = "m"; d.shows = [ShowA]; d.cards = lambda: None
d.show(["", "WOODSTOCK"], title=False)                 # step 1 is on the screen before boot()
faketime.advance(0.5)
d.boot([("hold", 1500), ("show", ShowA), ("card", "", ["AND..."], 1000), ("card", "", ["MAKER LAB KIDS"], 2000),
        ("show", ShowB), ("cards", lambda: [("Boot note", ["welcome"]), ("Second", ["one"])])])
assert d._boot is not None and d._show is None and d._card is None
d.oled.calls = []
assert run(d, 1490) == [] and d._show is None, "the hold keeps the card"
run(d, 20); assert d._show and d._show.name == "A", "then the first show"
d.show(["Dirt Nerds", "x"])                            # readings arrive during the sequence: they wait
assert d.oled.calls == [] or d.oled.title()[0] == "frame"
while d._show: run(d, 10)
assert d._card == ("", ["AND..."]), d._card
t0 = faketime.ticks_ms()
while d._card == ("", ["AND..."]): run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - 1000) <= 20
assert d._card == ("", ["MAKER LAB KIDS"]), d._card
t0 = faketime.ticks_ms()
while d._card: run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - 2000) <= 20 and d._show and d._show.name == "B"
while d._show: run(d, 10)
assert d._card == ("Boot note", ["welcome"]), d._card
while d._card == ("Boot note", ["welcome"]): run(d, 10)
assert d._card == ("Second", ["one"]), d._card
while d._card: run(d, 10)
assert d._boot is None and d.oled.title() == ("Dirt Nerds", 24, 0), (d._boot, d.oled.title())   # the readings, centered name
assert run(d, 4990) == [] and run(d, 20) and d._mq, "a fresh 5 s hold, then the marquee as usual"
# no boot messages and nothing else: boot([]) is a no-op cycle start
d = fresh(["Dirt Nerds", "x"]); d.boot([("cards", lambda: [])]); assert d._boot is None
# "call" steps (the fan's toggle) run between screens, take no time and no screen
fan = []
d = D(); d.oled = FakeOled(); d.marquee = "m"; d.shows = [ShowA]; d.cards = lambda: None
d.show(["", "WOODSTOCK"], title=False)
steps = [("hold", 1000), ("card", "", ["AND..."], 1000), ("cards", lambda: [("Note", ["hi"])])]
steps = [x for st in steps for x in (("call", lambda: fan.append(len(fan) % 2 == 0)), st)] + [("call", lambda: fan.append("off"))]
d.boot(steps)
assert fan == [True] and d._boot is not None, fan
run(d, 1010); assert d._card == ("", ["AND..."]) and fan == [True, False], (d._card, fan)
while d._card == ("", ["AND..."]): run(d, 10)
assert d._card == ("Note", ["hi"]) and fan == [True, False, True], (d._card, fan)
d.show(["Dirt Nerds", "x"])
while d._card: run(d, 10)
assert d._boot is None and fan == [True, False, True, "off"], fan
d = fresh(["Dirt Nerds", "x"]); d.boot([("call", lambda: 1 / 0)]); assert d._boot is None   # a failing call never stops the boot
# a "data" step: the readings are drawn live during it (data before logos), then the rest waits as usual
d = D(); d.oled = FakeOled(); d.marquee = "m"; d.shows = [ShowA]; d.cards = lambda: None
d.show(["Dirt Nerds", "SOIL: --"])
d.boot([("data", 10000), ("card", "", ["AND..."], 500)])
assert d._boot_data and d._card is None
d.oled.calls = []; d.show(["Dirt Nerds", "SOIL: 21.5C"])
assert any(c[0] == "SOIL: 21.5C" for c in d.oled.calls), d.oled.calls
run(d, 9980); assert d._boot_data and d._card is None and not d._mq, "ten seconds of readings, no marquee over them"
run(d, 30); assert d._card == ("", ["AND..."]) and not d._boot_data
d.oled.calls = []; d.show(["Dirt Nerds", "SOIL: 22.0C"])
assert not any(c[0] == "SOIL: 22.0C" for c in d.oled.calls), "after the data step the sequence keeps the screen"
t0 = faketime.ticks_ms()
while d._card: run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - 500) <= 20 and d._boot is None
d = D(); d.oled = FakeOled(); d.show(["Dirt Nerds", "x"]); d.boot([("data", 10000)]); d.interrupt(); assert not d._boot_data
# "cycle": the sequence ends straight into a show (the readings were just up), not a fresh hold
d = D(); d.oled = FakeOled(); d.shows = [ShowA]; d.cards = lambda: None; d.MOSTLY_DATA = True
d.show(["Dirt Nerds", "x"]); d.boot([("data", 1000), ("cycle",)])
run(d, 990); assert d._show is None and d._boot_data
run(d, 20); assert d._show and d._show.name == "A" and d._boot is None and not d._boot_data
d = D(); d.oled = FakeOled(); d.show(["Dirt Nerds", "x"]); d.boot([("cycle",)]); assert d._boot is None and d._show is None   # no shows: the readings
print("boot sequence OK")

# ---- the status icon (bottom right) and notices ----
d = fresh(["Dirt Nerds", "x"])
assert d.oled.icons == [], "no icon until told"
d.icon = "ok"; d.oled.icons = []; d._draw()
assert d.oled.icons == [("ellipse", 124, 60, 3, 3, 1, True)], d.oled.icons
d.icon = "burrow"; d.oled.icons = []; d._draw()
assert d.oled.icons == [("ellipse", 124, 60, 3, 3, 1)], d.oled.icons
d.icon = "none"; d.oled.icons = []; d._draw()
assert [i[0] for i in d.oled.icons] == ["line", "line"], d.oled.icons
d.icon = None; d.oled.icons = []; d.show(["WOODSTOCK", "x"], title=False)
assert d.oled.icons == [], "cards and the splash carry no icon"
# a notice shows at once when the name is up, holds CARD_MS, then the name holds afresh
d = fresh(["Dirt Nerds", "x"]); d.marquee = "m"; d.shows = [ShowA]
run(d, 1000); d.oled.calls = []
d.notice("CONNECTED", ["Burrow burrow1", "Internet: yes"])
assert d._card == ("CONNECTED", ["Burrow burrow1", "Internet: yes"]) and d.oled.title() == ("CONNECTED", 28, 0), (d._card, d.oled.title())
t0 = faketime.ticks_ms()
while d._card: run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - D.CARD_MS) <= 20 and d.oled.title()[0] == "Dirt Nerds"
assert run(d, 4990) == [] and run(d, 20), "a fresh hold after the notice"
# a notice during a show waits for the show, and comes before the message card
d = fresh(["Dirt Nerds", "x"]); d.shows = [ShowA]; d.cards = lambda: ("Msg", ["m"])
run(d, 5010); assert d._show
d.notice("NOT CONNECTED", ["Wi-Fi The Wrigglers"])
assert d._show and d._card is None, "the show keeps the screen"
while d._show: run(d, 10)
assert d._card == ("NOT CONNECTED", ["Wi-Fi The Wrigglers"]), d._card
while d._card: run(d, 10)
assert d._card is None and d.oled.title()[0] == "Dirt Nerds", "then the name; the message waits for the next show"
print("icon + notices OK")

# ---- cards(): a list, each with its own time, shown one after another; then the name ----
d = fresh(["Dirt Nerds", "x"]); d.shows = [ShowA]
d.cards = lambda: [("NOT CONNECTED", ["a"], 10000), ("BLUETOOTH", ["b"], 10000), ("Msg", ["m"])]
run(d, 5010)
while d._show: run(d, 10)
assert d._card == ("NOT CONNECTED", ["a"]) and len(d._card_queue) == 2, (d._card, d._card_queue)
t0 = faketime.ticks_ms()
while d._card == ("NOT CONNECTED", ["a"]): run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - 10000) <= 20 and d._card == ("BLUETOOTH", ["b"]), d._card
while d._card == ("BLUETOOTH", ["b"]): run(d, 10)
assert d._card == ("Msg", ["m"]), d._card
t0 = faketime.ticks_ms()
while d._card: run(d, 10)
assert abs(faketime.ticks_diff(faketime.ticks_ms(), t0) - D.CARD_MS) <= 20 and d.oled.title()[0] == "Dirt Nerds"
d.cards = lambda: []
run(d, 5010)
while d._show: run(d, 10)
assert d._card is None, "an empty list: straight back to the name"
print("card lists OK")

# ---- MOSTLY_DATA (the worm bin): readings HOLD_MS, ONE show, readings again; the marquee crosses
# the title during the readings' time and never takes a turn of its own
d = fresh(["Dirt Nerds", "SOIL: 21.8C"]); d.MOSTLY_DATA = True; d.HOLD_MS = 20000
d.marquee = "Woodstock High School"; d.shows = [ShowA, ShowB]
timeline = []                                   # (seconds, what is on the screen), every 100 ms
t0 = faketime.ticks_ms()
for i in range(700):                            # 70 s
    for _ in range(10):
        faketime.advance(0.01); d.tick()
    timeline.append("show" if d._show else ("marquee" if d._mq else "data"))
runs = []                                       # run-length: [what, tenths of a second]
for w in timeline:
    if runs and runs[-1][0] == w: runs[-1][1] += 1
    else: runs.append([w, 1])
shows = [r for r in runs if r[0] == "show"]
assert len(shows) == 3, runs                    # at 20 s, ~41 s, ~62 s: one at a time
assert all(r[1] <= 20 for r in shows), shows    # each is a single short show, not a string of them
gaps = []; acc = 0
for w, n in runs:
    if w == "show": gaps.append(acc); acc = 0
    else: acc += n
assert all(195 <= g <= 205 for g in gaps), gaps # 20 s of readings (marquee included) before every show
assert runs[0][0] == "data" and 28 <= runs[0][1] <= 31 and runs[1][0] == "marquee", runs[:3]   # 3 s still, then the marquee over the readings
assert sum(1 for r in runs if r[0] == "marquee") == 4, runs            # once per stretch of readings
on_screen = sum(n for w, n in runs if w != "show")
assert on_screen >= 0.9 * len(timeline), on_screen                     # mostly data
# the readings stay drawn while the marquee crosses
d2 = fresh(["Dirt Nerds", "SOIL: 21.8C"]); d2.MOSTLY_DATA = True; d2.HOLD_MS = 20000; d2.marquee = "m" * 30
run(d2, 4000); d2.oled.calls = []; d2._draw()
assert d2._mq and any(c[0] == "SOIL: 21.8C" for c in d2.oled.calls), d2.oled.calls
# nothing to play: readings for ever, the marquee once per HOLD_MS
d3 = fresh(["Dirt Nerds", "x"]); d3.MOSTLY_DATA = True; d3.HOLD_MS = 20000; d3.marquee = "hello"
passes = 0; was = False
for _ in range(6500):
    faketime.advance(0.01); d3.tick()
    if d3._mq and not was: passes += 1
    was = d3._mq
assert passes == 4 and d3._show is None, passes        # at 3, 23, 43 and 63 s
# a title too long to sit still ("Bin 40: Soil Keepers", 20 letters) scrolls, and the marquee still gets
# its pass once per stretch of readings: right after a whole crossing of the name, never cutting into one
import gc; gc.collect()                                # the unix port's small heap: earlier sections leave garbage
d4 = fresh(["Bin 40: Soil Keepers", "SOIL: 21.8C"]); d4.MOSTLY_DATA = True; d4.HOLD_MS = 20000
d4.marquee = "Woodstock High School"; d4.shows = [ShowA]
order = []; mq_x0 = []
for i in range(2500):                                   # 25 s
    if i % 200 == 0: gc.collect()
    faketime.advance(0.01); d4.oled.calls = []; d4.tick()
    w = "show" if d4._show else ("mq" if d4._mq else "name")
    if not order or order[-1] != w:
        order.append(w)
        if w == "mq": mq_x0.append(d4._x)
assert order[:4] == ["name", "mq", "name", "show"], order
assert mq_x0 and all(x is None or x >= 127 for x in mq_x0), mq_x0     # the marquee enters from the right edge
print("mostly data OK")

# ---- interrupt(): a button was pressed, the menu goes up NOW, whatever was playing
d = fresh(["Dirt Nerds", "x"]); d.shows = [ShowA]
run(d, 5200)
assert d._show is not None, "a show is playing"
d.interrupt(); d.oled.calls = []; d.show(["CAL BY HAND", "> EMPTY 175mm"])
assert d._show is None and d.oled.title()[0] == "CAL BY HAND", d.oled.calls
d._card = ("T", ["l"]); d._card_queue = [("U", ["m"])]; d.interrupt(); d.oled.calls = []; d.show(["CAL BY HAND", "> SHORT 50mm"])
assert d._card is None and d._card_queue == [] and any(c[0] == "> SHORT 50mm" for c in d.oled.calls)
print("interrupt OK")

# ---- next_show(): button B while cycling plays the next show now, then the usual schedule
d = fresh(["Dirt Nerds", "x"]); d.MOSTLY_DATA = True; d.HOLD_MS = 20000; d.shows = [ShowA, ShowB]
run(d, 3000); assert d._show is None
assert d.next_show() and d._show is not None and d._show.name == "A"
run(d, 1500); assert d._show is None, "it ends by itself"
t = 0
while d._show is None and t < 25000: run(d, 100); t += 100
assert 19000 <= t <= 21000 and d._show.name == "B", (t, d._show)     # 20 s of readings, then the one after
d0 = fresh(["x", "y"]); assert d0.next_show() is False               # no shows: nothing
# flash(): a short card, then back to the readings
d = fresh(["Dirt Nerds", "SOIL: 21C"]); d.flash("READINGS ONLY", ["", "B: shows again"])
assert d._card and d._card[0] == "READINGS ONLY"
run(d, 1600); assert d._card is None
print("next show + flash OK")


# a board with no screen: a show that starts simply ends, and nothing is logged about it
# (0.2.8 and before: "show lost: 'NoneType' object has no attribute 'fill'" from every such board at each start)
class OneFrame:
    frames, name = 1, "one"
    def draw(self, o, t): pass
d = D(); d.oled = None
del picolab._journal[:]
d._start_show(OneFrame, faketime.ticks_ms())
assert d._show is None and picolab._journal == [], picolab._journal
print("no screen, no show OK")

# a paced show (the power-on logo) waits out a stall: every frame drawn, in order, none skipped
class Paced(Show): name = "paced"; paced = True
d = fresh(["Dirt Nerds", "x"])
d.boot([("show", Paced), ("data", 1000)])
show = d._show; assert show.drawn == [0], show.drawn
run(d, 100)                                      # frames 1, 2
faketime.advance(3); d.tick()                    # the board busy 3 s (opening its network)
assert show.drawn == [0, 1, 2, 3], show.drawn    # it goes on from the next frame
while d._show: run(d, 10)
assert show.drawn == list(range(10)), show.drawn
assert d._boot_data, "and the readings follow"
print("paced show OK")

# the power-on show's moving part (intro) plays whole before boot() returns: the slow things after
# it (Wi-Fi) stall on a still picture
class Intro(Show): name = "intro"; intro = 4; paced = True
d = fresh(["Dirt Nerds", "x"]); t0 = faketime.ticks_ms()
d.boot([("card", "", ["X"], 0), ("call", lambda: None), ("show", Intro), ("data", 1000)])
show = d._show
assert show.drawn == [0, 1, 2, 3, 4], show.drawn                       # 0-3 played, 4 from the ticker
assert faketime.ticks_diff(faketime.ticks_ms(), t0) == 4 * (1000 // D.SHOW_FPS)
faketime.advance(5); d.tick()                                          # Wi-Fi: 5 s and no ticks
assert show.drawn == [0, 1, 2, 3, 4, 5], show.drawn                   # still there, going on in order
while d._show: run(d, 10)
assert show.drawn == list(range(10)) and d._boot_data, show.drawn
# only boot()'s first show: one started later by the ticker plays on the clock as ever
d = fresh(["Dirt Nerds", "x"]); d.boot([("data", 100), ("show", Intro)]); run(d, 120)
assert d._show and d._show.drawn == [0], d._show.drawn
print("power-on intro OK")
