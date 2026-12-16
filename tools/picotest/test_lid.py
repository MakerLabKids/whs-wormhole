"""The lid coming off (picolab.LidWatch), off-board:  micropython tools/picotest/test_lid.py
Readings every 500 ms, as the worm bin takes them, on a made-up clock."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import picolab
picolab.log = lambda *a: None

T = [0]
WALL = 1797400000
lid = picolab.LidWatch(wall=lambda: WALL + T[0] // 1000)
def run(mm, secs):
  for _ in range(int(secs * 2)):
    T[0] += 500
    lid.feed(mm, T[0])

run(85, 30)
assert not lid.open and abs(lid.base - 85) < 1 and lid.fields() == {"lid_open": 0, "lid_n": 0}, lid.fields()
run(60, 20)                       # a hand digging in: nearer, not open
assert not lid.open and lid.count == 0
run(85, 120)                      # and the usual distance comes back to the bedding
run(900, 0.5)                     # one far reading: not yet
assert not lid.open
run(900, 1)                       # far for over a second: the lid is off
assert lid.open and lid.count == 1, lid.fields()
f = lid.fields()
assert f["lid_open"] == 1 and f["lid_n"] == 1 and abs(f["lid_last"] - (WALL + T[0] // 1000 - 1)) <= 1 and "lid_secs" not in f, f
opened_at = f["lid_last"]
run(None, 30)                     # off the bin, pointing at the room: nothing in range, still open
assert lid.open
run(86, 1.5)                      # back on: not yet (a second and a half)
assert lid.open
run(86, 1)                        # back on for two seconds: shut, and how long it was off
assert not lid.open, lid.fields()
f = lid.fields()
assert f["lid_open"] == 0 and f["lid_last"] == opened_at and 30 <= f["lid_secs"] <= 33, f
run(86, 60)
run(300, 2)                       # 300 mm from a usual 86: 3.5 times as far and 214 mm more: open
assert lid.open and lid.count == 2
run(86, 3)

deep = picolab.LidWatch()         # a deep bin, 300 mm: 400 mm is only 100 mm more, not the lid
for i in range(40): deep.feed(300, i * 500)
for i in range(40, 60): deep.feed(400, i * 500)
assert not deep.open
for i in range(60, 70): deep.feed(None, i * 500)
assert deep.open and "lid_last" not in deep.fields(), deep.fields()   # no clock: no time to say

late = picolab.LidWatch()         # powered on with the lid off: nothing to learn from until a reading
for i in range(10): late.feed(None, i * 500)
assert late.base is None and not late.open
print("lid OK")
