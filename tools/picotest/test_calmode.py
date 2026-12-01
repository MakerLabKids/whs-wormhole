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
print("%d checks, 0 failed" % n[0])
