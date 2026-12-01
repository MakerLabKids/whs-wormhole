"""The sensor jig (tools/jig/jig.py), off-board, with fake sensors:
    micropython tools/picotest/test_jig.py
Covers the verdict rules, the open-joint diagnosis, and both stations'
plug / test / unplug cycle against a fake clock."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "tools/jig")
import faketime
sys.modules["time"] = faketime


# ---- fake one-wire bus, installed before jig imports it ---------------
class Wire:
  roms = []            # what is plugged in
  temps = {}           # rom -> C
  parasite = set()
  garbled = set()
  line = 1
W = Wire


class FakePin:
  OUT = 1; IN = 0; PULL_UP = 1; PULL_DOWN = 2
  def __init__(self, *a, **k): self.v = 0
  def value(self, v=None):
    if v is None: return W.line
    self.v = v


class onewire:
  class OneWire:
    def __init__(self, pin): self.sel = None
    def reset(self, required=False): return bool(W.roms)
    def select_rom(self, rom): self.sel = bytes(rom)
    def writebyte(self, b): pass
    def readbit(self): return 0 if self.sel in W.parasite else 1


class ds18x20:
  class DS18X20:
    def __init__(self, ow): pass
    def scan(self): return list(W.roms)
    def convert_temp(self): pass
    def read_scratch(self, rom):
      if rom in W.garbled or rom not in W.roms: raise Exception("CRC error")
      raw = int(W.temps[rom] * 16) & 0xFFFF
      return bytes([raw & 0xFF, raw >> 8, 0, 0, 0x7F, 0xFF, 0, 0x10, 0])
    def read_temp(self, rom):
      return W.temps[rom]
sys.modules["onewire"] = onewire
sys.modules["ds18x20"] = ds18x20

import jig
jig.machine.Pin = FakePin
check_defaults = (jig.TOF_TARGETS_MM, jig.TEMP_READS)
jig.TOF_TARGETS_MM = (150, 50)                  # the card test; the simple test is further down
rows = []
jig.emit = rows.append
said = []
jig.show = lambda tag, verdict, text, problems: said.append((tag, verdict, text, problems))
n = [0]
def check(cond, what):
  n[0] += 1
  if not cond: raise AssertionError(what)
  print("PASS", what)


# ---- verdict rules ----------------------------------------------------
st, p = jig.judge_tof([(158, True)] * 10, 150)
check(p == [] and st["median"] == 158 and st["err"] == 8 and st["spread"] == 0, "a steady +8 mm unit passes")
st, p = jig.judge_tof([(8190, False)] * 10, 150)
check(jig.worst(p) == jig.FAIL and "film" in p[0][1], "no valid shot: FAIL, mentions the lens film")
st, p = jig.judge_tof([(150 + (i % 2) * 40, True) for i in range(10)], 150)
check(jig.worst(p) == jig.FAIL and "noisy" in p[0][1], "40 mm of wander: FAIL noisy")
st, p = jig.judge_tof([(260, True)] * 10, 150)
check(jig.worst(p) == jig.FAIL, "+110 mm: FAIL")
st, p = jig.judge_tof([(155, True)] * 7 + [(0, False)] * 3, 150)
check(jig.worst(p) == jig.WARN, "7 of 10 valid: WARN")
check(jig.batch_check([{"target": 150, "err": 30}], {150: [8, 9, 7, 10]})[0][0] == jig.WARN, "22 mm from the batch: WARN")
check(jig.batch_check([{"target": 150, "err": 30}], {150: [8, 9]}) == [], "no batch opinion before 4 units")
check(jig.batch_check([{"target": 150, "err": 12}], {150: [8, 9, 7, 10]}) == [], "within the batch: nothing")

D = jig.tof_diagnose
check("SCL joint open" in D((1, 0), (1, 1)), "SDA up, SCL not: SCL joint")
check("SDA joint open" in D((0, 1), (1, 1)), "SCL up, SDA not: SDA joint")
check("SDA held at GND" in D((0, 0), (0, 1)), "SDA low against a pull-up: short")
check("bridged" in D((1, 1), (1, 1), True), "lines move together: bridged")
check("swapped" in D((1, 1), (1, 1), False, True), "answers crossed: swapped")
check("0x3c" in D((1, 1), (1, 1), False, False, [0x3C]), "another address answers")
check("XSHUT" in D((1, 1), (1, 1)), "powered and silent: XSHUT or dead")

rom = bytes([0x28, 1, 2, 3, 4, 0, 0, 9])
sp = bytes([0x60, 0x01, 0, 0, 0x7F, 0xFF, 0, 0x10, 0])
check(jig.scratch_c(sp) == 22.0 and jig.scratch_c(bytes([0x5E, 0xFF])) == -10.125, "scratchpad to C, negative too")
st, p = jig.judge_temp(rom, False, [22.0, 22.0, 22.06], 0, 21.8, sp)
check(p == [] and st["delta_c"] == 0.2 and st["bits"] == 12 and st["clone"] is False, "a good probe passes, genuine pattern")
st, p = jig.judge_temp(rom, True, [85.0] * 3, 0, 21.8, sp)
check(jig.worst(p) == jig.FAIL and any("red" in m for _, m in p) and any("85.0" in m for _, m in p), "parasite + 85.0: FAIL, names the red wire")
st, p = jig.judge_temp(rom, False, [], 3, 21.8, None)
check(jig.worst(p) == jig.FAIL and "CRC" in p[0][1], "every read garbled: FAIL")
st, p = jig.judge_temp(rom, False, [27.0, 26.5, 26.1], 0, 21.8, sp)
check(jig.worst(p) == jig.WARN and len(p) == 2, "warm and still falling: WARN twice, not FAIL")
st, p = jig.judge_temp(bytes([0x28, 1, 2, 3, 4, 5, 6, 9]), False, [22.0] * 3, 0, None, sp)
check(p == [] and st["clone"] is True and "delta_c" not in st, "clone ROM pattern is a note, no reference is fine")
ref, offs = jig.bath_offsets({"a": [5, 5, 0.1, 0.1], "b": [5, 5, -0.3, -0.3], "c": [5, 5, 0.0, 0.0]}, 0)
check(ref == 0 and abs(offs["b"][1] + 0.3) < 1e-9, "bath offsets use the settled half, against the true temperature")
ref, offs = jig.bath_offsets({"a": [21.0, 21.0], "b": [21.4, 21.4], "c": [21.1, 21.1]})
check(ref == 21.1 and abs(offs["b"][1] - 0.3) < 1e-9, "no true temperature: against the group median")


# ---- the distance station, plug to unplug ------------------------------
class Socket:
  pd = (0, 0); pu = (1, 1); acks = False; chip = "VL53L0X"
  dist = 150; offset = 8; dead_after = None; shots = 0
S = Socket
jig.tof_lines = lambda: (S.pd, S.pu)
jig.tof_ack = lambda sda=None, scl=None: (object() if S.acks and sda is None else None)
jig.tof_bus = lambda sda=None, scl=None: object()
jig.tof_deep = lambda: (False, False, [])
jig.tof_chip = lambda bus: S.chip
def fake_open(bus, chip):
  def shot():
    S.shots += 1
    faketime.sleep_ms(200)
    if not S.acks or (S.dead_after is not None and S.shots > S.dead_after): raise OSError(5)
    if S.flip_at and S.shots == S.flip_at: S.dist = S.flip_to
    if S.dist is None: return 8190, False
    return S.dist + S.offset, True
  return shot, lambda: S.__dict__ if False else setattr(S, "fast", True)
jig.tof_open = fake_open
S.flip_at = None; S.flip_to = None

def spin(station, ms):
  t = 0
  while t < ms:
    station.poll(); faketime.sleep_ms(80); t += 80

check(jig.short([(jig.WARN, "still moving"), (jig.FAIL, "running on parasite power: red")]) == "RED WIRE OPEN",
      "the display gets the worst problem in 16 characters")
check(all(len(t) <= 16 for _, t in jig._SHORT), "every short message fits a display line")
led = jig.Led()
scr = jig.Screen()                              # no display attached: records what it would show
tof = jig.TofStation(led, scr)
check(tof.sense, "empty socket at start: line sensing on")
spin(tof, 3000)
check(rows == [] and led.mode == "idle", "empty socket: nothing reported")

S.pd = (1, 0)                                   # board in, SCL joint open
spin(tof, 1000)
check(rows == [], "a half-seated board is given 1.5 s before a verdict")
spin(tof, 1500)
check(scr.t[0] == "DIST #1 FAIL" and scr.t[2] == "SCL JOINT OPEN", "display names the joint")
check(len(rows) == 1 and rows[0]["verdict"] == "FAIL" and "SCL joint" in rows[0]["problems"][0] and led.mode == "FAIL",
      "open SCL joint: FAIL row and fast blink")
spin(tof, 3000)
check(len(rows) == 1, "one row per plug-in, however long it sits there")
S.pd = (0, 0); spin(tof, 600)
check(led.mode == "idle" and scr.t == ["DIST ready", "", "plug one in"], "unplugged: ready again")

def plug(dist, offset, flip_to=None, **kw):
  S.pd = (1, 1); S.acks = True; S.dist = dist; S.offset = offset; S.shots = 0
  S.flip_at = 20 if flip_to is not None else None; S.flip_to = flip_to
  S.dead_after = kw.get("dead_after")
  S.fast = False
  spin(tof, 600)
  r = rows[-1] if rows else None
  if kw.get("stay"): return r
  S.pd = (0, 0); S.acks = False; spin(tof, 600)
  return r

r = plug(50, 9, flip_to=150)                    # unit #2: near first (the card is where #1 left it)
check(r["seq"] == 2 and [s["target"] for s in r["stats"]] == [50, 150], "even units run near then far: one flip per sensor")
check(r["verdict"] == "PASS" and [s["err"] for s in r["stats"]] == [9, 9], "good unit: PASS with both errors logged")
r = plug(150, 9, flip_to=50)
check([s["target"] for s in r["stats"]] == [150, 50] and r["verdict"] == "PASS", "odd units run far then near")
r = plug(50, 9)                                 # the card never moves
check(r["verdict"] == "WARN" and len(r["stats"]) == 1 and "never saw" in r["problems"][0], "card not flipped in 20 s: WARN, one distance logged")
for i in range(3):
  r = plug(150 if tof.seq % 2 == 0 else 50, 8, flip_to=50 if tof.seq % 2 == 0 else 150)
check(r["verdict"] == "PASS", "more good units")
r = plug(150 if tof.seq % 2 == 0 else 50, 35, flip_to=50 if tof.seq % 2 == 0 else 150)
check(r["verdict"] == "WARN" and "odd one out" in r["problems"][0], "a unit 26 mm from the batch: WARN")
check(35 not in tof.batch[150] or tof.batch[150].count(35) == 1, "batch memory kept")
r = plug(150 if tof.seq % 2 == 0 else 50, 8, dead_after=5)
check(r["verdict"] == "FAIL" and "lost contact" in r["problems"][0], "drops off the bus mid-test: FAIL, loose joint")
r = plug(150 if tof.seq % 2 == 0 else 50, 8, flip_to=50 if tof.seq % 2 == 0 else 150, stay=True)
check(S.fast and tof.shot is not None and scr.t[0].endswith("PASS") and scr.t[2] == "+8@%d +8@%d" % tuple(s["target"] for s in r["stats"]),
      "after the test: verdict and both errors on the display, chip switched to fast readings")
k = S.shots; S.dist = 97; spin(tof, 800)
check(S.shots - k >= 4 and scr.t[1] == "105mm" and len(rows) and rows[-1] is r, "left plugged in: live distance, no second row")
S.pd = (0, 0); S.acks = False; spin(tof, 600)
check(tof.shot is None and tof.state == "idle" and scr.t[1] == "", "unplugged: live readout stops, ready")
jig.TOF_TARGETS_MM = check_defaults[0]          # the simple test: no card, no known distance
check(check_defaults == ((), 1), "the default is the simple test")
r = plug(212, 0, stay=True)
check(r["verdict"] == "PASS" and r["stats"][0]["median"] == 212 and "err" not in r["stats"][0] and S.fast,
      "simple test: measures anything in front of it = PASS, fast readings from the start")
check(scr.t[0].endswith("PASS") and scr.t[1] == "212mm" and scr.t[2] == "VL53L0X", "display: PASS, the distance, the chip")
S.dist = 80; spin(tof, 400)
check(scr.t[1] == "80mm", "then live")
S.pd = (0, 0); S.acks = False; spin(tof, 600)
k = len(rows)
plug(None, 0, stay=True)                        # pointing at the ceiling
check(len(rows) == k and scr.t[0].endswith("?") and scr.t[2] == "WAVE A HAND" and led.mode == "WARN",
      "simple test, nothing in range: no verdict yet, asks for a hand")
S.dist = 200; spin(tof, 400)
check(len(rows) == k + 1 and rows[-1]["verdict"] == "PASS" and led.mode == "PASS" and scr.t[0].endswith("PASS") and scr.t[1] == "200mm",
      "a hand in front: PASS, one row")
spin(tof, 800); check(len(rows) == k + 1, "still one row")
S.pd = (0, 0); S.acks = False; spin(tof, 600)
plug(None, 0, stay=True); k = len(rows)
S.pd = (0, 0); S.acks = False; spin(tof, 600)
check(len(rows) == k + 1 and rows[-1]["verdict"] == "FAIL" and "film" in rows[-1]["problems"][0],
      "unplugged without ever measuring: FAIL row, mentions the film")
S.chip = None
r = plug(150, 8)
check(r["verdict"] == "FAIL" and "neither" in r["problems"][0], "wrong chip at 0x29: FAIL")


# ---- the temperature station -------------------------------------------
REF = bytes([0x28, 0xAA, 0, 0, 0, 0, 0, 1]); A = bytes([0x28, 0xBB, 0, 0, 0, 0, 0, 2]); B = bytes([0x28, 0xCC, 0, 0, 0, 0, 0, 3])
W.roms = [REF]; W.temps = {REF: 21.5, A: 21.75, B: 85.0}
del rows[:]
temp = jig.TempStation(led, scr)
check(temp.refs == [REF], "the probe present at start is the reference")
spin(temp, 2000)
check(rows == [], "the reference alone: nothing reported")
check(scr.m == ["TEMP ready", "ref 21.50C"], "the reference alone: its temperature is live on the display")
W.roms = [REF, A]; spin(temp, 500)
check(len(rows) == 1 and rows[0]["verdict"] == "PASS" and rows[0]["delta_c"] == 0.25 and rows[0]["rom"] == jig.rom_hex(A),
      "new probe: tested once against the reference, logged by ROM id")
check(scr.m == ["TEMP #1 PASS", "21.75C +0.25"], "display: temperature and distance from the reference")
W.temps[A] = 23.0; spin(temp, 3000)
check(len(rows) == 1 and led.mode == "PASS", "left plugged in: not tested again, LED holds the verdict")
check(scr.m == ["TEMP #1 PASS", "23.00C +1.50"], "left plugged in: the temperature is live")
W.temps[A] = 21.75
W.roms = [REF]; spin(temp, 500)
check(led.mode == "idle", "unplugged: ready")
W.roms = [REF, B]; W.parasite = {B}; spin(temp, 500)
check(rows[-1]["verdict"] == "FAIL" and any("red" in m for m in rows[-1]["problems"]), "open red wire: FAIL")
check(scr.m == ["TEMP #2 FAIL", "RED WIRE OPEN"], "display names the wire")
spin(temp, 3000)
check(scr.m == ["TEMP #2 FAIL", "RED WIRE OPEN"], "a FAIL keeps its reason on the display")
W.roms = [REF]; spin(temp, 500)
W.roms = [REF, A]; W.garbled = {A}; spin(temp, 500)
check(rows[-1]["verdict"] == "FAIL" and "CRC" in rows[-1]["problems"][0], "garbled reads: FAIL")
W.roms = [REF]; W.garbled = set(); spin(temp, 500)
k = len(rows)
W.line = 0; spin(temp, 1000)
check(len(rows) == k, "a low data line is given 1.5 s")
spin(temp, 1000)
check(len(rows) == k + 1 and "held at GND" in rows[-1]["problems"][0] and led.mode == "FAIL", "data shorted or probe reversed: FAIL, says unplug")
spin(temp, 3000)
check(len(rows) == k + 1, "reported once")
W.line = 1; spin(temp, 300)
check(led.mode == "idle", "short removed: ready")

print("%d checks, 0 failed" % n[0])
