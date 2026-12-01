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
g = {"time": faketime, "picolab": FakeLab, "FAN_HUMID_PCT": 80, "FAN_EVERY_MIN": 15, "FAN_RUN_S": 60}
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

