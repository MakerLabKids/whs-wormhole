"""The worm-bin fan (projects/worm-bin/main.py, class Fan), off-board:
    micropython tools/picotest/test_fan.py
Runs the class's own source against the fake clock and a fake pin."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import faketime
sys.modules["time"] = faketime
src = open("projects/worm-bin/main.py").read()
a = src.index("class Fan:"); b = src.index("fan = Fan(")
logs = []
class FakeLab:
  def log(*a): logs.append(" ".join(str(x) for x in a))
class Pin:
  v = 0
  def value(self, x=None):
    if x is None: return self.v
    self.v = x
g = {"time": faketime, "picolab": FakeLab, "FAN_HUMID_PCT": 80, "FAN_EVERY_MIN": 15, "FAN_RUN_S": 60,
     "FAN_ON_S": 0, "FAN_OFF_S": 8, "FAN_BOOT_S": 10}
exec(src[a:b], g)
p = Pin(); f = g["Fan"](p)
def run(s, hum):
  for _ in range(int(s * 2)):
    faketime.advance(0.5); f.poll(hum)
run(59, 95); assert p.v == 0, "no check in the first minute"
run(1, 95); assert p.v == 1, "a minute in: damp, the fan runs"
run(59, 95); assert p.v == 1
run(1.5, 95); assert p.v == 0, "off after 60 s"
run(14 * 60 - 2, 95); assert p.v == 0, "nothing until the next check"
run(3, 95); assert p.v == 1, "15 minutes later, still damp: again"
run(61, 95); assert p.v == 0
run(15 * 60, 70); assert p.v == 0, "dry: stays off"
run(15 * 60, None); assert p.v == 0, "no reading: stays off"
run(15 * 60, 80); assert p.v == 0, "80 is not above 80"
f.run(3000, "power-on check"); assert p.v == 1
run(3.5, 50); assert p.v == 0, "the 3 s power-on run ends"
f.toggle(); assert p.v == 1; f.toggle(); assert p.v == 0
print("fan OK")

# the screen row: when it runs next and on what
p2 = Pin(); f2 = g["Fan"](p2)
assert f2.row(55) == "FAN 1m if>80%", f2.row(55)
faketime.advance(30); assert f2.row(55) == "FAN 30s if>80%", f2.row(55)
assert f2.row(None) == "FAN: no humidity", "no BME280 in the bin: the check can never start it"
faketime.advance(31); f2.poll(95); assert p2.v == 1 and f2.row(95) == "FAN: ON 60s", f2.row(95)
faketime.advance(20); assert f2.row(95) == "FAN: ON 40s"
faketime.advance(41); f2.poll(95); assert f2.row(95) == "FAN 14m if>80%", f2.row(95)
p2.v = 1; assert f2.row(95) == "FAN: ON", "switched on from the page"
p2.v = 0
g["FAN_HUMID_PCT"] = 100; g["FAN_EVERY_MIN"] = 240; f3 = g["Fan"](Pin()); faketime.advance(100); f3.poll(50)
assert len(f3.row(50)) <= 16, f3.row(50)
print("fan row OK")

# the plain timer: 2 s on, 8 s off, with no humidity reading at all
g["FAN_HUMID_PCT"] = 80; g["FAN_EVERY_MIN"] = 15; g["FAN_ON_S"] = 2; g["FAN_OFF_S"] = 8
p4 = Pin(); f4 = g["Fan"](p4)
def run4(s):
  for _ in range(int(s * 4)):
    faketime.advance(0.25); f4.poll(None)
run4(17.5); assert p4.v == 0 and f4.row(None).startswith("FAN: on in"), "the power-on run and one rest first: " + f4.row(None)
run4(1); assert p4.v == 1 and f4.row(None).startswith("FAN: ON"), f4.row(None)
ons = 0
for _ in range(400):                      # 100 s = ten rounds
  faketime.advance(0.25); f4.poll(None); ons += p4.v
assert 72 <= ons <= 88, "about 2 s in every 10 on: %d quarter-seconds of 400" % ons
g["FAN_ON_S"] = 0
print("fan timer OK")


# ---- the power-on test: 2 s on, 2 s off while the first readings are up (10 s), then off ----
g["FAN_ON_S"], g["FAN_OFF_S"] = 60, 840
p5 = Pin(); f5 = g["Fan"](p5); f5.pulse(2000, 2000, 10000)
seen = []
for i in range(48):                     # 12 s in quarter seconds
  assert f5.row(None) == ("FAN: ON (test)" if p5.v else "FAN: off (test)") or i >= 40, f5.row(None)
  seen.append(p5.v); faketime.advance(0.25); f5.poll(None)
assert seen[:40] == ([1] * 8 + [0] * 8) * 2 + [1] * 8, seen
assert seen[40:] == [0] * 8 and f5._pulse is None, "off when the ten seconds are over"
assert f5.row(None).startswith("FAN: on in 1"), f5.row(None)   # then the timer's countdown
g["FAN_ON_S"], g["FAN_OFF_S"] = 0, 8
print("fan power-on test OK")
