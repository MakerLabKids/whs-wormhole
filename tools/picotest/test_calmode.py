"""Calibrate mode (lib/calmode.py), off-board, on the fake clock:
    micropython tools/picotest/test_calmode.py"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import faketime
sys.modules["time"] = faketime
import calmode

class Cal:
  def __init__(self): self.data = {}; self.saves = 0
  def save(self): self.saves += 1
  def apply(self, pid, raw):
    e = self.data.get(pid)
    return raw if not e else raw * e["scale"] + e["offset"]

n = [0]
def check(cond, what):
  n[0] += 1
  if not cond: raise AssertionError(what)
  print("PASS", what)

def run(cm, s, **kw):
  """Feed the same readings every 250 ms for s seconds."""
  for _ in range(int(s * 4)):
    faketime.sleep_ms(250); cm.feed(**kw)

def reply(session, mode, **cfg):
  return {"ok": True, "cal": {"session": session, "mode": mode, "cfg": cfg}}

import os
CFG = "/tmp/calcfg-test.json"
try: os.remove(CFG)
except OSError: pass
_real = calmode.CalMode
calmode.CalMode = lambda cal, **kw: _real(cal, cfg_file=CFG, **kw)
cal = Cal(); cm = calmode.CalMode(cal)
first = cm.push_fields()
check(first["calib"]["mode"] == "off" and first["calib"]["data"] == {}, "the first push after a start reports the board's calibration")
cm.on_reply({"ok": True})
check(cm.push_fields() == {} and not cm.active(), "nothing more to report, mode off")
run(cm, 10, dist=190)
check(cal.data == {}, "mode off: nothing is ever captured")

# ---- distance: empty bin by itself, short on the teacher's word -------------
cm.on_reply(reply(7, "base"))
check(cm.active() and cm.lines()[0] == "CALIBRATE", "the page switches the mode on")
run(cm, 3, dist=190)
check("dist_long" not in cm.pts, "three seconds is not steady yet")
run(cm, 3, dist=191)
check(abs(cm.pts["dist_long"] - 190.5) < 1 and cal.data["distance"]["scale"] == 1.0 and abs(cal.data["distance"]["offset"] + 15.5) < 1,
      "empty bin, steady 5 s: one point, an offset to 175")
check("EMPTY ok 19" in cm.lines()[1], "the screen says so: " + cm.lines()[1])
saves = cal.saves
run(cm, 10, dist=120)
check(cal.saves == saves and "dist_short" not in cm.pts, "base mode never takes a short point, however near the reading")
up = cm.push_fields()["calib"]
check(up["s"] == 7 and up["pts"]["dist_long"] > 189 and "distance" in up["data"], "the next push carries the point and the correction")
cm.on_reply(reply(7, "base")); check(cm.push_fields() == {}, "reported once")

cm.on_reply(reply(7, "short"))
check(cm.lines()[0] == "CAL: SHORT DIST" and "SHORT wait" in cm.lines()[2], "the teacher's short step shows on the screen")
run(cm, 8, dist=190)
check("dist_short" not in cm.pts, "still looking at the empty bin: waits")
for i in range(40):                       # a hand going in: never steady
  faketime.sleep_ms(250); cm.feed(dist=80 + (i % 5) * 9)
check("dist_short" not in cm.pts, "a moving reading is never taken")
run(cm, 6, dist=71)
e = cal.data["distance"]
check(abs(190.5 * e["scale"] + e["offset"] - 175) < 0.6 and abs(71 * e["scale"] + e["offset"] - 50) < 0.6,
      "short target steady: a line through both points (empty reads 175, short reads 50)")

# ---- a new session starts over; odd sensors are reported, not saved ---------
cm.on_reply(reply(8, "base"))
check(cm.pts == {}, "a new session forgets the old points (the old correction stays until replaced)")
run(cm, 6, dist=420)
check("dist_long" not in cm.pts and "420" in cm.notes["dist_long"] and abs(cal.data["distance"]["scale"] - e["scale"]) < 1e-9,
      "an empty reading of 420 is refused and reported; the old correction is kept")
check("EMPTY ??" in cm.lines()[1], "screen flags it")
run(cm, 6, dist=None)
cm.on_reply(reply(9, "short"))
run(cm, 6, dist=71)
check("no empty-bin point" in cm.notes.get("dist_short", ""), "short without an empty point this session: refused")
cm.on_reply(reply(10, "base")); run(cm, 6, dist=190)
cm.on_reply(reply(10, "short")); run(cm, 6, dist=176)
check("dist_short" not in cm.pts, "a short reading only 14 mm nearer is not the short target")
run(cm, 6, dist=30)
check("dist_short" in cm.pts, "a real one is")

# ---- the teacher's numbers, not ours -----------------------------------------
cal2 = Cal(); c2 = calmode.CalMode(cal2)
c2.on_reply(reply(1, "base", dist_long_mm=200, dist_short_mm=60, ice_c=0.5, do=["dist", "temp"]))
run(c2, 6, dist=210, moist={"moist1": 2.3})
check(abs(cal2.data["distance"]["offset"] + 10) < 0.01 and "moist1" not in cal2.data, "the page's distances are used; moisture switched off is left alone")

# ---- ice water ----------------------------------------------------------------
cm.on_reply(reply(11, "base"))
run(cm, 30, probes={"28aa": 21.4, "28bb": 21.9})
check("28aa" not in cal.data, "room temperature is not ice water")
for i in range(120):                      # cooling down
  faketime.sleep_ms(250); cm.feed(probes={"28aa": 12 - i * 0.1, "28bb": 21.9})
check("28aa" not in cal.data, "still falling: not steady")
run(cm, 25, probes={"28aa": 0.44, "28bb": 21.9})
check(abs(cal.data["28aa"]["offset"] + 0.44) < 0.01 and "28bb" not in cal.data, "steady near freezing for 20 s: that probe's offset, by its id")
check(cm.lines()[-1].startswith("ICE 1/2") or any(l.startswith("ICE 1/2") for l in cm.lines()), "screen counts the probes done")

# ---- moisture: dry in air, then in water ---------------------------------------
run(cm, 6, moist={"moist1": 2.31, "moist2": 1.6})
check("moist1_dry" in cm.pts and "moist2_dry" not in cm.pts, "steady above the dry line: dry point; an in-between reading is nothing")
m = cal.data["moist1"]
check(abs(2.31 * m["scale"] + m["offset"]) < 0.01 and abs(0.91 * m["scale"] + m["offset"] - 100) < 0.01, "dry alone: 0 % there, the default wet voltage is 100 %")
run(cm, 6, moist={"moist1": 1.02})
m = cal.data["moist1"]
check(abs(2.31 * m["scale"] + m["offset"]) < 0.01 and abs(1.02 * m["scale"] + m["offset"] - 100) < 0.01, "then in water: 0 % dry, 100 % wet, both this probe's own")
check(any(l.startswith("M1 D:ok W:ok") for l in cm.lines()), "screen: " + str(cm.lines()))

# ---- it ends -------------------------------------------------------------------
cm.on_reply({"ok": True})
check(not cm.active(), "a reply without the mode switches it off")
cm.on_reply(reply(12, "base")); faketime.advance(301)
check(not cm.active(), "five minutes without a Burrow: off by itself")
check(all(len(l) <= 16 for l in cm.lines()), "every row fits the screen")

# ---- the board's own two buttons -------------------------------------------------
os.remove(CFG)
cal3 = Cal(); c3 = calmode.CalMode(cal3)
c3.on_reply(reply(20, "base", dist_long_mm=180, dist_short_mm=40)); c3.on_reply({"ok": True})
check(not c3.active(), "the page's session is over")
cal3 = Cal(); c3 = calmode.CalMode(cal3)       # ...and the board restarts
check(c3.cfg["dist_long_mm"] == 180 and c3.cfg["dist_short_mm"] == 40, "the page's last numbers survive a restart (for the buttons)")
check(not c3.active(), "nothing on")
c3.button("mode"); c3.button("do")
check(not c3.active(), "A or B alone never opens the calibrate menu")
c3.button("open")
check(c3.active() and c3.local and c3.mode == "manual" and c3.session < 0, "both buttons held: the menu, calibrate by hand, this bin alone")
c3.feed(dist=195, moist={"moist1": 2.3}, probes={"28aa": 21.0})
check(c3.lines()[:3] == ["CAL BY HAND", "> EMPTY 180mm", "now 195 mm"], "screen: the item, the page's number, the live reading: " + str(c3.lines()[:3]))
run(c3, 10, dist=195)
check("distance" not in cal3.data, "by hand nothing is taken by itself")
c3.on_reply({"ok": True})
check(c3.active(), "a push reply with no mode does not close the menu")
c3.button("do"); run(c3, 1, dist=195)
check("distance" not in cal3.data and c3.lines()[3] == "hold still...", "B: collecting for two seconds")
run(c3, 1.5, dist=195)
check(abs(cal3.data["distance"]["offset"] + 15) < 0.01 and c3.lines()[3] == "saved 195", "then the empty point is saved, with the page's 180")
c3.button("mode")
check(c3.lines()[1] == "> SHORT 40mm", "A: next item")
c3.button("do"); run(c3, 3, dist=190)
check("like the empty" in c3.notes["dist_short"] and cal3.data["distance"]["scale"] == 1.0, "short that reads like the empty bin: refused, said why")
c3.button("do")
for i in range(12):                       # a flaky sensor: the middle reading wins
  faketime.sleep_ms(250); c3.feed(dist=52 if i % 4 else 300)
e = cal3.data["distance"]
check(abs(195 * e["scale"] + e["offset"] - 180) < 0.6 and abs(52 * e["scale"] + e["offset"] - 40) < 0.6, "short point: the line, through the middle reading of a flaky sensor")
up = c3.push_fields()["calib"]
check(up["s"] < 0 and up["mode"] == "manual" and up["pts"]["dist_short"] == 52, "reported to the page like any other session")
c3.button("mode"); check(c3.lines()[1] == "> ICE 0.0C", "next: ice")
c3.button("do"); run(c3, 3, probes={"28aa": 21.0})
check("28aa" not in cal3.data and c3.lines()[3] == "no probe is cold", "ice with a warm probe: refused")
c3.button("do"); run(c3, 3, probes={"28aa": 0.31, "28bb": 20.0})
check(abs(cal3.data["28aa"]["offset"] + 0.31) < 0.01 and "28bb" not in cal3.data and c3.lines()[3] == "saved 1 probe", "ice: the cold probe only")
c3.button("mode"); c3.button("do"); run(c3, 3, moist={"moist1": 2.3})
c3.button("mode"); c3.button("do"); run(c3, 3, moist={"moist1": 1.0})
m = cal3.data["moist1"]
check(abs(2.3 * m["scale"] + m["offset"]) < 0.01 and abs(1.0 * m["scale"] + m["offset"] - 100) < 0.01, "M1 dry then wet")
c3.button("mode")
check(c3.lines()[1] == "> EXIT", "no second moisture probe reading: the menu skips it, EXIT is next")
c3.button("mode"); check(c3.lines()[1] == "> EMPTY 180mm", "and round again")
for _ in range(5): c3.button("mode")
c3.button("do")
check(not c3.active(), "B on EXIT: out")
c3.button("open"); faketime.advance(4 * 60); check(c3.active(), "menu still open 4 minutes after the last press")
faketime.advance(2 * 60); check(not c3.active(), "closed by itself after 5")
c3.button("open"); c3.button("exit")
check(not c3.active(), "both held again: out")
c3.button("open")
c3.on_reply(reply(21, "base"))
check(c3.active() and not c3.local and c3.session == 21 and c3.mode == "base", "the page switching the mode on takes over")
c3.button("mode"); c3.button("do"); c3.button("exit"); c3.button("open")
check(c3.session == 21 and c3.mode == "base", "the buttons leave the page's session alone")
check(all(len(l) <= 16 for l in c3.lines()), "rows fit")

# ---- the two buttons: A, B, and both held 3 s -------------------------------------
class FakePin:
  IN = 0; PULL_UP = 1
  levels = {}
  def __init__(self, n, *a): self.n = n; FakePin.levels.setdefault(n, 1)
  def value(self): return FakePin.levels[self.n]
import machine
machine.Pin = FakePin
bt = calmode.Buttons(7, 8)
def go(a, b, ms):
  """hold the two pins at these levels (0 = pressed) for ms, polling every 20 ms"""
  out = []
  FakePin.levels[7], FakePin.levels[8] = a, b
  for _ in range(ms // 20):
    faketime.sleep_ms(20); r = bt.poll()
    if r: out.append(r)
  return out
check(go(1, 1, 500) == [], "nothing pressed (or nothing fitted): nothing")
check(go(0, 1, 120) == [] and go(1, 1, 100) == ["a"], "A tapped: one 'a', when it is let go")
check(go(1, 0, 120) == [] and go(1, 1, 100) == ["b"], "B tapped: one 'b'")
out = []
for lv in (0, 1, 0, 1, 0):                # contact bounce going down, 20 ms apart
  out += go(lv, 1, 20)
out += go(0, 1, 100) + go(1, 1, 100)
check(out == ["a"], "a bouncing press is one tap: " + str(out))
check(go(0, 1, 2500) == [] and go(1, 1, 100) == ["a"], "A held a long time alone is still just a tap")
check(go(0, 0, 2900) == [], "both down 2.9 s: nothing yet")
check(go(0, 0, 200) == ["both"], "both down 3 s: 'both'")
check(go(0, 0, 4000) == [], "...once, however long they stay down")
check(go(0, 1, 300) == [] and go(1, 1, 300) == [], "letting go one finger at a time: no tap from either")
check(go(1, 1, 400) == [], "quiet for half a second after the release")
check(go(0, 1, 100) == [] and go(1, 1, 100) == ["a"], "then the buttons work as usual")
check(go(0, 1, 300) == [] and go(0, 0, 500) == [] and go(1, 1, 800) == [], "both down too briefly for a hold: nothing at all")
check(go(1, 0, 100) == [] and go(1, 1, 100) == ["b"], "and as usual again")
out = go(0, 0, 3100)
for lv in ((1, 0), (0, 0), (1, 1), (0, 1), (1, 1), (1, 0), (1, 1)):   # a messy, bouncy release
  out += go(lv[0], lv[1], 40)
check(out == ["both"], "a bouncy release after the hold steps nothing: " + str(out))
go(1, 1, 700)
# with real pins the taps arrive by interrupt, between two looks
class IrqPin(FakePin):
  IRQ_FALLING = 2; IRQ_RISING = 1
  handlers = {}
  def irq(self, trigger=None, handler=None): IrqPin.handlers[self.n] = handler
machine.Pin = IrqPin
b2 = calmode.Buttons(7, 8)
def edge(n, level): FakePin.levels[n] = level; IrqPin.handlers[n](None)
faketime.advance(1); edge(7, 0); faketime.advance(0.12); edge(7, 1)       # down and up while the loop was busy
faketime.advance(0.4)
check(b2.poll() == "a" and b2.poll() is None, "a tap that came and went while the loop was busy is still caught")
edge(8, 0); faketime.advance(0.002); edge(8, 1); faketime.advance(0.002); edge(8, 0); faketime.advance(0.1); edge(8, 1)
check(b2.poll() == "b" and b2.poll() is None, "bounce by interrupt: one tap")
machine.Pin = FakePin

print("%d checks, 0 failed" % n[0])
