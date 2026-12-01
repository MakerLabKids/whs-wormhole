# jig.py - hot-swap test jig for freshly soldered sensors, on one Pico.
#
# Plug a sensor into the jig, watch the Pico LED, unplug, next one:
#
#   LED on steady while it measures (a few seconds)
#   then:  solid ON   = PASS
#          slow blink = WARN (works, but look at the terminal)
#          fast blink = FAIL (the terminal says which joint or wire)
#   unplug it and the LED goes back to a short blip every 2 s = ready.
#
# The display (SSD1306 at 0x3C, found on any pair in OLED_PAIRS) shows the
# same verdict with a short reason, and the DISTANCE LIVE in big digits for
# as long as the sensor stays plugged in after its test (~20 readings a
# second on a VL53L0X), so you can wave a hand or check the card.
#
# Two stations, both live at once, no mode switch:
#
#   DISTANCE (VL53L0X or VL53L1X, found by chip ID)
#     socket: VIN=3V3, GND, SDA=GP0, SCL=GP1. With the display on its own
#     pair (GP4/GP5) the jig tells an open joint from a dead chip by the
#     sensor board's own pullups. With the display on GP0/GP1 as well,
#     everything else still works, but a sensor with an open SDA/SCL joint
#     just shows nothing. Optional: XSHUT and GPIO1 to two more pins
#     (TOF_XSHUT / TOF_GPIO1 below) to test those two joints as well.
#     Simple test (the default): point it at anything within a metre; it
#     passes if the chip starts and measures, then shows the distance live.
#     Card test (TOF_TARGETS_MM = (150, 50)): a flat white card square to
#     the sensor at each distance, errors logged for a batch calibration.
#     With two distances the jig waits for you to flip the second card in
#     (LED blinks), and alternates the order per sensor, so it is one flip
#     per sensor: far-near, then near-far, then far-near...
#
#   SOIL TEMPERATURE (DS18B20)
#     socket: red=3V3, black=GND, data=GP22, and a 4.7k from GP22 to 3V3 on
#     the JIG (a known-good pullup). Leave one known-good probe plugged in
#     before you start: every probe present at start is a REFERENCE and
#     each new probe is compared with it.
#
# Every sensor ends in one "ROW {...}" line; tools/jig/run.py saves those
# and works out the batch trend (the default calibration for every bin).
#
# MODE = "bath": DS18B20 only. All probes on the wire at once, bundled in a
# cup of water (or ice water: BATH_C = 0), logged for BATH_MINUTES, then
# each probe's offset by its ROM id. That is the real calibration: a probe
# in free air after handling is a degree or two off for minutes.
#
# Run:  tools/jig/run.py            (logs + summary)
#  or:  mpremote mount lib run tools/jig/jig.py

import json
import time

import machine

# ===== CONFIG =====
MODE = "swap"                  # "swap" (hot-swap both stations) or "bath"

TOF_SDA = 0
TOF_SCL = 1
TOF_XSHUT = None               # GP number if the socket wires XSHUT, else None
TOF_GPIO1 = None               # GP number if the socket wires GPIO1, else None
TOF_TARGETS_MM = ()            # () = simple test: does it measure, then live. (150, 50) = card
                               # test at those distances (run.py --targets 150,50), for calibration
TOF_SHOTS = 10                 # measurements kept per distance
TOF_SKIP = 2                   # first shots after init / a flip are thrown away
TOF_BUDGET_US = 200000         # VL53L0X timing budget, the same as the worm bin
TOF_MAX_ERR_MM = 60            # further off than this = FAIL whatever the batch does
TOF_BATCH_TOL_MM = 15          # this far from the batch median = WARN (after 4 units)
TOF_FLIP_TIMEOUT_S = 20        # how long to wait for the second card
TOF_LIVE_BUDGET_US = 20000     # VL53L0X budget for the live readout after the test (20 ms = fastest)

OLED_PAIRS = ((0, 1), (4, 5), (2, 3), (20, 21))   # (SDA, SCL) pairs searched for the display

TEMP_PIN = 22
TEMP_READS = 1                 # conversions per probe in the test (750 ms each); live after that
TEMP_TOL_C = 2.0               # allowed distance from the reference probe
TEMP_RANGE_C = (5.0, 45.0)     # anything outside this on a bench is wrong

BATH_C = None                  # true bath temperature (0 for ice water); None = group median
BATH_MINUTES = 5
# ==================

PASS, WARN, FAIL = "PASS", "WARN", "FAIL"
_RANK = {PASS: 0, WARN: 1, FAIL: 2}


def worst(problems):
  v = PASS
  for level, _ in problems:
    if _RANK[level] > _RANK[v]:
      v = level
  return v


def median(xs):
  s = sorted(xs)
  n = len(s)
  return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2


def emit(row):
  print("ROW " + json.dumps(row))


def show(tag, verdict, text, problems):
  print("%-4s %-4s %s" % (tag, verdict, text))
  for level, msg in problems:
    print("          %s %s" % ("!" if level == FAIL else "~", msg))


# ------------------------------------------------------------- screen --

_SHORT = (                                 # 16 characters for the display
    ("film", "NO RETURN film?"), ("only", "WEAK RETURN"), ("noisy", "NOISY loose pin"),
    ("far outside", "WAY OFF"), ("odd one out", "ODD vs batch"), ("never saw", "NO CARD FLIP"),
    ("lost contact", "LOST CONTACT"), ("neither", "WRONG CHIP"), ("SCL joint", "SCL JOINT OPEN"),
    ("SDA joint", "SDA JOINT OPEN"), ("bridged together", "SDA-SCL BRIDGE"), ("swapped", "SDA/SCL SWAPPED"),
    ("data line held", "SHORT/REVERSED!"), ("held at GND", "SHORT TO GND"), ("chip is silent", "CHIP SILENT"),
    ("nothing at 0x29", "NOT A VL53?"), ("GPIO1", "GPIO1 OPEN"), ("XSHUT low", "XSHUT OPEN"),
    ("parasite", "RED WIRE OPEN"), ("CRC", "BAD DATA joint"), ("85.0", "NO POWER (85)"),
    ("not a bench", "BAD READING"), ("still moving", "WARM settling"), ("from the reference", "OFF vs REF"),
    ("family", "WRONG CHIP"), ("resolution", "NOT 12 BIT"),
)


def short(problems):
  """The worst problem, in 16 characters."""
  if not problems:
    return ""
  pick = problems[0]
  for p in problems:
    if p[0] == FAIL:
      pick = p
      break
  for key, text in _SHORT:
    if key in pick[1]:
      return text
  return pick[1][:16]


class Screen:
  """Top: distance station (title, big live number, note). Bottom: the
  temperature station (two lines). Never raises; a display knocked off the
  bus by a hot-plug is re-opened."""

  def __init__(self):
    self.oled = None
    self.pair = None
    self.retry_t = 0
    self.t = ["DIST ready", "", "plug one in"]
    self.m = ["TEMP ready", ""]

  def _bus(self, pair):
    P = machine.Pin
    return machine.SoftI2C(sda=P(pair[0]), scl=P(pair[1]), freq=400000, timeout=5000)

  def find(self):
    for pair in OLED_PAIRS:
      try:
        self._bus(pair).writeto(0x3C, b"")
        self.pair = pair
        break
      except OSError:
        pass
    return self.open()

  def open(self):
    if self.pair is None:
      return False
    try:
      from ssd1306 import SSD1306_I2C
      self.oled = SSD1306_I2C(128, 64, self._bus(self.pair))
      self.draw()
    except Exception:
      self.oled = None
    return self.oled is not None

  def tof(self, title=None, big=None, note=None):
    for i, v in enumerate((title, big, note)):
      if v is not None:
        self.t[i] = v
    self.draw()

  def temp(self, l1=None, l2=None):
    for i, v in enumerate((l1, l2)):
      if v is not None:
        self.m[i] = v
    self.draw()

  def draw(self):
    o = self.oled
    if o is None:
      now = time.ticks_ms()
      if self.pair is not None and time.ticks_diff(now, self.retry_t) > 2000:
        self.retry_t = now
        self.open()
      return
    try:
      import framebuf
      o.fill(0)
      o.text(self.t[0][:16], 0, 0, 1)
      big = self.t[1][:5]
      if big:                              # 8x8 font, three times the size
        fb = framebuf.FrameBuffer(bytearray(len(big) * 8), len(big) * 8, 8, framebuf.MONO_HLSB)
        fb.text(big, 0, 0, 1)
        for y in range(8):
          for x in range(len(big) * 8):
            if fb.pixel(x, y):
              o.fill_rect(x * 3, 10 + y * 3, 3, 3, 1)
      o.text(self.t[2][:16], 0, 36, 1)
      o.hline(0, 46, 128, 1)
      o.text(self.m[0][:16], 0, 48, 1)
      o.text(self.m[1][:16], 0, 56, 1)
      o.show()
    except Exception:
      self.oled = None
      self.retry_t = time.ticks_ms()


# ---------------------------------------------------------------- LED --

class Led:
  def __init__(self):
    self.pin = machine.Pin("LED", machine.Pin.OUT)
    self.mode = "idle"

  def set(self, mode):
    self.mode = mode
    self.poll()

  def poll(self):
    t = time.ticks_ms()
    if self.mode == PASS or self.mode == "busy":
      v = 1
    elif self.mode == WARN:
      v = (t // 500) % 2
    elif self.mode == FAIL:
      v = (t // 100) % 2
    else:                                  # idle: a blip every 2 s = alive
      v = 1 if t % 2000 < 60 else 0
    self.pin.value(v)


# ----------------------------------------------------------- distance --

def judge_tof(shots, target):
  """shots: [(mm, valid)]. Returns (stats, problems)."""
  good = [mm for mm, ok in shots if ok]
  st = {"target": target, "n": len(shots), "valid": len(good)}
  problems = []
  if not good:
    problems.append((FAIL, "no valid measurement at %d mm: protective film still on the lens, "
                           "lens dirty, or nothing in front of it" % target))
    return st, problems
  med = median(good)
  spread = max(good) - min(good)
  st["median"] = med
  st["err"] = med - target
  st["spread"] = spread
  if len(good) * 10 < len(shots) * 8:
    problems.append((WARN, "only %d of %d shots valid at %d mm (weak return: film on the lens? card too dark?)"
                     % (len(good), len(shots), target)))
  if spread > max(12, target * 0.08):
    problems.append((FAIL, "noisy at %d mm: readings wander %d mm (loose joint, or the target moved)"
                     % (target, spread)))
  if abs(med - target) > TOF_MAX_ERR_MM:
    problems.append((FAIL, "reads %d at %d mm (%+d): far outside anything a calibration should fix"
                     % (med, target, med - target)))
  return st, problems


def judge_free(shots):
  """The simple test, no known distance: does it measure at all?"""
  good = [mm for mm, ok in shots if ok]
  st = {"target": None, "n": len(shots), "valid": len(good)}
  problems = []
  if not good:
    problems.append((FAIL, "no valid measurement: protective film still on the lens, or nothing "
                           "within a metre in front of it"))
    return st, problems
  st["median"] = median(good)
  st["spread"] = max(good) - min(good)
  if len(good) * 10 < len(shots) * 8:
    problems.append((WARN, "only %d of %d shots valid (weak return: film on the lens? nothing in front?)"
                     % (len(good), len(shots))))
  return st, problems


def wait_for_move(shot, prev_target, prev_median, target, timeout_ms, blink=None):
  """True once three shots in a row have moved 35% of the way from the
  previous distance to the next one."""
  ref = prev_median if prev_median is not None else prev_target
  sign = 1 if target > prev_target else -1
  need = abs(target - prev_target) * 0.35
  hits = 0
  t0 = time.ticks_ms()
  while time.ticks_diff(time.ticks_ms(), t0) < timeout_ms:
    mm, ok = shot()
    if blink:
      blink()
    hits = hits + 1 if ok and (mm - ref) * sign >= need else 0
    if hits >= 3:
      return True
  return False


def tof_sequence(shot, order, flip=None, blink=None, busy=None):
  """Measure at each distance in `order`. shot() -> (mm, valid)."""
  stats, problems = [], []
  prev = None
  for i, target in enumerate(order):
    if i:
      print("     >> now the card at %d mm" % target)
      if flip:
        flip(target)
      if not wait_for_move(shot, prev[0], prev[1], target, TOF_FLIP_TIMEOUT_S * 1000, blink):
        problems.append((WARN, "never saw the target move to %d mm in %d s: only %d mm was checked"
                         % (target, TOF_FLIP_TIMEOUT_S, prev[0])))
        break
      if busy:
        busy()
    for _ in range(TOF_SKIP):
      shot()
    st, probs = judge_tof([shot() for _ in range(TOF_SHOTS)], target)
    stats.append(st)
    problems += probs
    prev = (target, st.get("median"))
  return stats, problems


def batch_check(stats, batch):
  """Compare this unit's error at each distance with the units before it.
  batch: {target: [err, ...]}. Returns problems; does not modify batch."""
  problems = []
  for st in stats:
    seen = batch.get(st["target"], [])
    if "err" in st and len(seen) >= 4:
      mid = median(seen)
      if abs(st["err"] - mid) > TOF_BATCH_TOL_MM:
        problems.append((WARN, "odd one out at %d mm: this one is %+d, the batch is %+d"
                         % (st["target"], st["err"], mid)))
  return problems


def tof_diagnose(pd, pu, bridged=False, swapped=False, others=()):
  """Why a plugged-in board does not answer at 0x29.
  pd / pu: (SDA, SCL) levels read with the Pico's pull-downs / pull-ups.
  The sensor board's own pullups win against a pull-down, so a line that
  reads high with pull-down is connected to a powered board."""
  if pu[0] == 0 and pu[1] == 0:
    return "SDA and SCL both held at GND: bridge to the GND pin, or VIN and GND reversed (unplug it)"
  if pu[0] == 0:
    return "SDA held at GND: solder bridge between SDA and a neighbour (GND?)"
  if pu[1] == 0:
    return "SCL held at GND: solder bridge between SCL and a neighbour (GND?)"
  if pd == (1, 0):
    return "SDA is connected, SCL is not: SCL joint open or cold"
  if pd == (0, 1):
    return "SCL is connected, SDA is not: SDA joint open or cold"
  if bridged:
    return "SDA and SCL are bridged together (they move as one)"
  if swapped:
    return "SDA and SCL are swapped: the chip answers with the two wires crossed (jig wiring or the wrong socket position)"
  if others:
    return "something answers at %s but nothing at 0x29: not a VL53 board?" % ", ".join("0x%02x" % a for a in others)
  return ("board is powered and both lines are up, but the chip is silent: XSHUT bridged to GND, "
          "or a dead chip")


def tof_lines():
  """(SDA, SCL) with pull-downs, then with pull-ups. Each line is driven to
  0 V first: an RP2350 input that has been high can sit at ~2 V against its
  own pull-down (erratum E9) and would read as 'connected' for ever. SCL goes
  low first and comes up last so the chip never sees a START."""
  P = machine.Pin
  scl = P(TOF_SCL, P.OUT, value=0)
  sda = P(TOF_SDA, P.OUT, value=0)
  sda.init(P.IN, P.PULL_DOWN)
  scl.init(P.IN, P.PULL_DOWN)
  time.sleep_ms(1)
  pd = (sda.value(), scl.value())
  sda.init(P.IN, P.PULL_UP)
  scl.init(P.IN, P.PULL_UP)
  time.sleep_ms(1)
  return pd, (sda.value(), scl.value())


def tof_bus(sda=None, scl=None):
  P = machine.Pin
  return machine.SoftI2C(sda=P(TOF_SDA if sda is None else sda), scl=P(TOF_SCL if scl is None else scl),
                         freq=100000, timeout=5000)


def tof_ack(sda=None, scl=None):
  """The bus if something answers at 0x29, else None."""
  try:
    bus = tof_bus(sda, scl)
    bus.writeto(0x29, b"")
    return bus
  except OSError:
    return None


def tof_deep():
  """Extra checks for 'powered, both lines up, no answer'."""
  P = machine.Pin
  sda = P(TOF_SDA, P.IN, P.PULL_UP)
  scl = P(TOF_SCL, P.OUT, value=0)
  time.sleep_ms(1)
  bridged = sda.value() == 0
  scl.init(P.IN, P.PULL_UP)
  time.sleep_ms(1)
  swapped, others = False, []
  if not bridged:
    swapped = tof_ack(TOF_SCL, TOF_SDA) is not None
    if not swapped:
      try:
        others = tof_bus().scan()
      except OSError:
        pass
  return bridged, swapped, others


def tof_chip(bus):
  # VL53L0X first: its ID read only writes a register INDEX. The VL53L1X's
  # 16-bit read, sent to a VL53L0X, would write 0x0F into register 0x01.
  try:
    if bus.readfrom_mem(0x29, 0xC0, 1)[0] == 0xEE:
      return "VL53L0X"
  except OSError:
    pass
  d = bus.readfrom_mem(0x29, 0x010F, 2, addrsize=16)
  if d[0] == 0xEA and d[1] == 0xCC:
    return "VL53L1X"
  return None


def tof_extra_pins(problems):
  """XSHUT and GPIO1 joints, if the socket wires them. The bins use
  neither, so a bad one is a WARN."""
  P = machine.Pin
  if TOF_GPIO1 is not None:
    g = P(TOF_GPIO1, P.OUT, value=0)
    g.init(P.IN, P.PULL_DOWN)
    time.sleep_ms(1)
    if not g.value():
      problems.append((WARN, "GPIO1 pin reads low: joint open (not used by the bins)"))
  if TOF_XSHUT is not None:
    x = P(TOF_XSHUT, P.OUT, value=0)
    time.sleep_ms(10)
    still = tof_ack() is not None
    x.init(P.IN)
    time.sleep_ms(10)
    if still:
      problems.append((WARN, "chip keeps answering with XSHUT low: XSHUT joint open (not used by the bins)"))


def tof_open(bus, chip):
  """Start the chip; returns (shot, fast): shot() -> (mm, valid), fast()
  switches to the quickest readings the chip does, for the live display."""
  if chip == "VL53L0X":
    from vl53l0x import VL53L0X
    dev = VL53L0X(bus, timing_budget_us=TOF_BUDGET_US)

    def shot():
      mm = dev.ping()
      return mm, dev.status == 11 and 0 < mm < 8190
    return shot, lambda: dev.set_timing_budget(TOF_LIVE_BUDGET_US)
  from vl53l1x import VL53L1X
  dev = VL53L1X(bus, roi=8)

  def shot():
    time.sleep_ms(110)                     # the chip free-runs at ~10 Hz
    return dev.read()
  return shot, lambda: None


class TofStation:
  def __init__(self, led, screen=None, shared=False):
    self.led = led
    self.screen = screen or Screen()
    self.shot = None                       # live readout while a tested sensor stays in
    self.pending = None                    # simple test: chip is fine, waiting to see a first target
    self.seq = 0
    self.state = "idle"
    self.gone = 0
    self.sig = None
    self.sig_t = 0
    self.batch = {}
    pd, pu = tof_lines()
    # Lines already high with nothing answering: the jig bus has pullups of
    # its own (an OLED?), so line levels say nothing. Fall back to "does
    # 0x29 answer".
    self.sense = not shared and not (pd != (0, 0) and tof_ack() is None)
    if not self.sense and not shared:
      print("DISTANCE: GP%d/GP%d are pulled up by something else on the jig; open-joint "
            "diagnosis is off (a sensor that never answers is just ignored)." % (TOF_SDA, TOF_SCL))

  def _done(self, verdict):
    self.state = "wait"
    self.gone = 0
    self.led.set(verdict)

  def poll(self):
    pd, pu = tof_lines() if self.sense else ((1, 1), (1, 1))
    bus = tof_ack() if pd == (1, 1) and pu == (1, 1) else None
    if self.state == "wait":               # verdict showing until it is unplugged
      if self.shot and bus is not None:
        try:
          self.live(self.shot())
          self.gone = 0
          return
        except Exception:
          self.shot = None
      if bus is None and (not self.sense or pd == (0, 0)):
        self.gone += 1
        if self.gone >= 3:
          self.state = "idle"
          self.sig = None
          self.shot = None
          if self.pending:                 # unplugged without ever measuring anything
            self.finish(self.pending, [], [(FAIL, "never measured anything: protective film still on "
                                                  "the lens? (a hand 10-30 cm in front should read)")], False)
          self.led.set("idle")
          self.screen.tof("DIST ready", "", "plug one in")
      else:
        self.gone = 0
      return
    if bus is not None:
      time.sleep_ms(400)                   # let it seat
      bus = tof_ack()
      if bus is not None:
        self.run(bus)
      return
    if not self.sense or (pd == (0, 0) and pu == (1, 1)):
      self.sig = None                      # socket empty
      return
    now = time.ticks_ms()
    if (pd, pu) != self.sig:               # something is there; wait for it to settle
      self.sig, self.sig_t = (pd, pu), now
      return
    if time.ticks_diff(now, self.sig_t) < 1500:
      return
    deep = tof_deep() if pd == (1, 1) and pu == (1, 1) else (False, False, [])
    if deep[1] is False and tof_ack() is not None:
      return                               # it started answering after all
    self.seq += 1
    msg = tof_diagnose(pd, pu, *deep)
    show("TOF", FAIL, "#%d  no answer at 0x29" % self.seq, [(FAIL, msg)])
    self.screen.tof("DIST #%d FAIL" % self.seq, "", short([(FAIL, msg)]))
    emit({"kind": "tof", "seq": self.seq, "chip": None, "verdict": FAIL, "stats": [], "problems": [msg]})
    self._done(FAIL)

  def live(self, reading):
    mm, ok = reading
    self.screen.tof(big="%dmm" % mm if ok else "----")
    if self.pending:
      seen = self.pending.setdefault("seen", [])
      if ok:
        seen.append(mm)
      else:
        del seen[:]
      if len(seen) >= 5:                   # five valid in a row: it measures
        chip = self.pending
        self.pending = None
        self.finish(chip, [{"target": None, "n": 5, "valid": 5, "median": median(seen),
                            "spread": max(seen) - min(seen)}], [], True)
    return reading

  def finish(self, chip, stats, problems, plugged):
    chip = chip.get("chip") if isinstance(chip, dict) else chip
    verdict = worst(problems)
    text = "#%d  %s" % (self.seq, chip or "?")
    for st in stats:
      if "err" in st:
        text += "   %d mm: %d (%+d, spread %d, %d/%d)" % (
            st["target"], st["median"], st["err"], st["spread"], st["valid"], st["n"])
      elif "median" in st:
        text += "   measures (%d mm, %d/%d valid)" % (st["median"], st["valid"], st["n"])
    show("TOF", verdict, text, problems)
    emit({"kind": "tof", "seq": self.seq, "chip": chip, "verdict": verdict, "stats": stats,
          "problems": [m for _, m in problems]})
    if plugged:
      self.screen.tof("DIST #%d %s" % (self.seq, verdict), None,
                      short(problems) or " ".join("%+d@%d" % (st["err"], st["target"]) for st in stats if "err" in st)
                      or chip or "")
      self.led.set(verdict)

  def run(self, bus):
    self.seq += 1
    self.shot = None
    self.led.set("busy")
    self.screen.tof("DIST #%d test" % self.seq, "", "")
    chip, stats, problems = None, [], []
    order = list(TOF_TARGETS_MM)
    if self.seq % 2 == 0:
      order.reverse()                      # the card is where the last sensor left it
    try:
      chip = tof_chip(bus)
      if chip is None:
        problems.append((FAIL, "answers at 0x29 but is neither a VL53L0X nor a VL53L1X"))
      else:
        tof_extra_pins(problems)
        raw, fast = tof_open(tof_bus(), chip)
        shot = lambda: self.live(raw())
        led = self.led.pin
        if order:
          self.screen.tof(note="%s card %dmm" % (chip[4:], order[0]))
          stats, more = tof_sequence(shot, order, blink=lambda: led.value(not led.value()),
                                     busy=lambda: led.value(1),
                                     flip=lambda t: self.screen.tof(note=">> CARD TO %dmm" % t))
          fast()
        else:
          fast()
          for _ in range(TOF_SKIP):
            shot()
          st, more = judge_free([shot() for _ in range(TOF_SHOTS)])
          stats = [st]
        problems += more
        self.shot = shot
    except Exception as e:
      problems.append((FAIL, "lost contact during the test (%s): a joint that only touches" % e))
    if worst(problems) != FAIL:
      problems += batch_check(stats, self.batch)
      for st in stats:
        if "err" in st:
          self.batch.setdefault(st["target"], []).append(st["err"])
    self.state = "wait"
    self.gone = 0
    if not order and chip and stats and stats[0]["valid"] == 0 and len(problems) == 1:
      # Simple test with nothing in range (pointing at the ceiling): the chip
      # is alive, so wait for a first target instead of failing it.
      self.pending = {"chip": chip}
      print("TOF  ...  #%d  %s answers, nothing in range yet: hand 10-30 cm in front of it" % (self.seq, chip))
      self.screen.tof("DIST #%d ?" % self.seq, "----", "WAVE A HAND")
      self.led.set(WARN)
      return
    self.finish(chip, stats, problems, True)


# -------------------------------------------------------- temperature --

def rom_hex(rom):
  return "".join("%02x" % b for b in rom)


def scratch_c(sp):
  raw = sp[0] | (sp[1] << 8)
  if raw & 0x8000:
    raw -= 0x10000
  return raw / 16


def judge_temp(rom, parasite, reads, crc_errors, ref_c, scratch):
  """reads: temperatures in C from good conversions. Returns (stats, problems)."""
  st = {"rom": rom_hex(rom), "reads": len(reads), "crc_errors": crc_errors}
  problems = []
  if rom[0] != 0x28:
    problems.append((FAIL, "family code 0x%02x: not a DS18B20" % rom[0]))
  if parasite:
    problems.append((FAIL, "running on parasite power: the red (3V3) wire is not reaching the chip"))
  if crc_errors:
    problems.append((FAIL, "%d of %d reads garbled (CRC): data joint that only touches, or a missing pullup"
                     % (crc_errors, crc_errors + len(reads))))
  if not reads:
    return st, problems
  c = median(reads)
  st["temp_c"] = round(c, 2)
  st["spread_c"] = round(max(reads) - min(reads), 2)
  if scratch is not None:
    st["bits"] = 9 + ((scratch[4] >> 5) & 3)
    if st["bits"] != 12:
      problems.append((WARN, "set to %d-bit resolution, not 12" % st["bits"]))
    # Maxim parts: ROM bytes 5 and 6 are 00, scratchpad byte 5 is FF and 7 is 10.
    st["clone"] = not (rom[5] == 0 and rom[6] == 0 and scratch[5] == 0xFF and scratch[7] == 0x10)
  if all(r == 85.0 for r in reads):
    problems.append((FAIL, "reads exactly 85.0: the power-on value, the conversion never ran (power wire)"))
  elif not (TEMP_RANGE_C[0] <= c <= TEMP_RANGE_C[1]):
    problems.append((FAIL, "reads %.1f C: not a bench temperature" % c))
  else:
    if st["spread_c"] > 0.3:
      problems.append((WARN, "still moving (%.2f C over %d reads): warm from soldering or your hand"
                       % (st["spread_c"], len(reads))))
    if ref_c is not None:
      st["ref_c"] = round(ref_c, 2)
      st["delta_c"] = round(c - ref_c, 2)
      if abs(c - ref_c) > TEMP_TOL_C:
        problems.append((WARN, "%+.1f C from the reference: let it cool and plug it in again; "
                               "if it stays, it is a bad probe" % (c - ref_c)))
  return st, problems


class TempStation:
  def __init__(self, led, screen=None):
    import ds18x20
    import onewire
    self.led = led
    self.screen = screen or Screen()
    self.pin = machine.Pin(TEMP_PIN)
    self.ow = onewire.OneWire(self.pin)
    self.ds = ds18x20.DS18X20(self.ow)
    self.seq = 0
    self.low_t = None
    self.low_told = False
    self.present = {}                      # rom -> scans missed in a row
    self.conv_t = None                     # live readout: when the running conversion started
    self.live_ok = False                   # a FAIL keeps its reason on the display
    self.refs = self.scan()
    if not self.pin.value():
      print("TEMPERATURE: GP%d reads low with nothing under test: the jig needs a 4.7k "
            "from GP%d to 3V3." % (TEMP_PIN, TEMP_PIN))
    elif self.refs:
      print("TEMPERATURE: %d reference probe(s): %s" % (len(self.refs), " ".join(rom_hex(r) for r in self.refs)))
    else:
      print("TEMPERATURE: no reference probe (none plugged in at start): probes are only "
            "checked against %d-%d C." % (TEMP_RANGE_C[0], TEMP_RANGE_C[1]))

  def scan(self):
    try:
      return [bytes(r) for r in self.ds.scan()]
    except Exception:
      return []

  def poll(self):
    now = time.ticks_ms()
    if not self.pin.value():               # idle bus must be high
      if self.low_t is None:
        self.low_t = now
      elif not self.low_told and time.ticks_diff(now, self.low_t) > 1500:
        self.low_told = True
        self.seq += 1
        msg = ("data line held at GND: data shorted to the black wire, or red and black reversed "
               "(UNPLUG IT, a reversed probe gets hot)")
        show("TEMP", FAIL, "#%d  bus dead" % self.seq, [(FAIL, msg)])
        self.screen.temp("TEMP #%d FAIL" % self.seq, short([(FAIL, msg)]))
        emit({"kind": "temp", "seq": self.seq, "verdict": FAIL, "problems": [msg]})
        self.led.set(FAIL)
      return
    if self.low_told:
      self.led.set("idle")
      self.screen.temp("TEMP ready", "")
    self.low_t, self.low_told = None, False
    roms = self.scan()
    for rom in list(self.present):
      if rom in roms:
        self.present[rom] = 0
      else:
        self.present[rom] += 1
        if self.present[rom] >= 2:
          del self.present[rom]
          if not self.present:
            self.led.set("idle")
            self.screen.temp("TEMP ready", "")
    new = [r for r in roms if r not in self.refs and r not in self.present]
    if not new:
      self.live()
      return
    self.conv_t = None
    time.sleep_ms(300)                     # let it seat
    roms = self.scan()
    for rom in new:
      if rom in roms:
        self.test(rom)

  def live(self):
    """The probe under test, re-read about once a second without blocking."""
    if (self.present and not self.live_ok) or not (self.present or self.refs):
      self.conv_t = None
      return
    now = time.ticks_ms()
    try:
      if self.conv_t is None:
        self.ds.convert_temp()
        self.conv_t = now
        return
      if time.ticks_diff(now, self.conv_t) < 760:
        return
      self.conv_t = None
      if not self.present:                 # only the reference is in: show it
        line = "ref %.2fC" % self.ds.read_temp(self.refs[0])
      else:
        c = scratch_c(self.ds.read_scratch(list(self.present)[0]))
        line = "%.2fC" % c
        if self.refs:
          line += " %+.2f" % (c - self.ds.read_temp(self.refs[0]))
    except Exception:
      self.conv_t = None
      line = "BAD DATA joint"
    self.screen.temp(None, line)

  def test(self, rom):
    self.seq += 1
    self.led.set("busy")
    self.screen.temp("TEMP #%d test" % self.seq, rom_hex(rom)[2:14])
    ow, ds = self.ow, self.ds
    reads, refs, crc, scratch, parasite = [], [], 0, None, False
    try:
      ow.reset()
      ow.select_rom(rom)
      ow.writebyte(0xB4)                   # READ POWER SUPPLY: 0 = parasite
      parasite = ow.readbit() == 0
    except Exception:
      pass
    for _ in range(TEMP_READS):
      try:
        ds.convert_temp()
      except Exception:
        pass
      time.sleep_ms(760)
      try:
        scratch = bytes(ds.read_scratch(rom))
        reads.append(scratch_c(scratch))
      except Exception:
        crc += 1
      for r in self.refs:
        try:
          refs.append(ds.read_temp(r))
        except Exception:
          pass
    st, problems = judge_temp(rom, parasite, reads, crc, median(refs) if refs else None, scratch)
    verdict = worst(problems)
    text = "#%d  %s" % (self.seq, st["rom"])
    if "temp_c" in st:
      text += "   %.2f C" % st["temp_c"]
    if "delta_c" in st:
      text += "  (%+.2f vs reference %.2f)" % (st["delta_c"], st["ref_c"])
    if st.get("clone"):
      text += "  [clone chip]"
    show("TEMP", verdict, text, problems)
    line = "%.2fC" % st["temp_c"] if "temp_c" in st else ""
    if problems:
      line = short(problems)
    elif "delta_c" in st:
      line += " %+.2f" % st["delta_c"]
    self.screen.temp("TEMP #%d %s" % (self.seq, verdict), line)
    st.update({"kind": "temp", "seq": self.seq, "verdict": verdict, "problems": [m for _, m in problems]})
    emit(st)
    self.present[rom] = 0
    self.live_ok = verdict != FAIL
    self.led.set(verdict)


def bath_offsets(samples, true_c=None):
  """samples: {rom_hex: [temps]}. Uses the second half of each probe's
  readings. Returns (reference, {rom_hex: (mean, offset)})."""
  means = {}
  for rom, xs in samples.items():
    tail = xs[len(xs) // 2:]
    if tail:
      means[rom] = sum(tail) / len(tail)
  if not means:
    return None, {}
  ref = true_c if true_c is not None else median(list(means.values()))
  return ref, {rom: (m, m - ref) for rom, m in means.items()}


def bath(led, screen):
  import ds18x20
  import onewire
  ow = onewire.OneWire(machine.Pin(TEMP_PIN))
  ds = ds18x20.DS18X20(ow)
  roms = [bytes(r) for r in ds.scan()]
  print("BATH: %d probes on GP%d, %d minutes, reference = %s" % (
      len(roms), TEMP_PIN, BATH_MINUTES, "group median" if BATH_C is None else "%.2f C" % BATH_C))
  if not roms:
    print("no probes found: check the 4.7k pullup and the common wires")
    screen.tof("BATH", "", "no probes found")
    return
  samples = {rom_hex(r): [] for r in roms}
  crc = {rom_hex(r): 0 for r in roms}
  t0 = time.ticks_ms()
  led.set("busy")
  while time.ticks_diff(time.ticks_ms(), t0) < BATH_MINUTES * 60000:
    ds.convert_temp()
    time.sleep_ms(760)
    now = []
    for r in roms:
      try:
        c = ds.read_temp(r)
        samples[rom_hex(r)].append(c)
        now.append(c)
      except Exception:
        crc[rom_hex(r)] += 1
    if now:
      screen.tof("BATH %d/%d probes" % (len(now), len(roms)), "%.1fC" % median(now),
                 "%d of %d s" % (time.ticks_diff(time.ticks_ms(), t0) // 1000, BATH_MINUTES * 60))
      print("  %3d s  %d/%d probes  median %.2f  min %.2f  max %.2f" % (
          time.ticks_diff(time.ticks_ms(), t0) // 1000, len(now), len(roms), median(now), min(now), max(now)))
    time.sleep_ms(4240)
  ref, offs = bath_offsets(samples, BATH_C)
  print("BATH RESULT (reference %.2f C)" % ref if ref is not None else "BATH RESULT: no readings")
  bad = False
  for rom in sorted(samples):
    problems = []
    row = {"kind": "bath", "rom": rom, "crc_errors": crc[rom], "n": len(samples[rom])}
    if crc[rom]:
      problems.append((FAIL, "%d garbled reads" % crc[rom]))
    if rom in offs:
      mean, off = offs[rom]
      row.update({"temp_c": round(mean, 3), "offset_c": round(off, 3), "ref_c": round(ref, 3)})
      if abs(off) > 1.0:
        problems.append((FAIL, "%+.2f C off: outside anything a DS18B20 should do" % off))
      elif abs(off) > 0.5:
        problems.append((WARN, "%+.2f C off: outside the +-0.5 C a genuine part promises" % off))
    else:
      problems.append((FAIL, "never gave a reading"))
    verdict = worst(problems)
    bad = bad or verdict != PASS
    show("BATH", verdict, "%s   %s" % (rom, "%.2f C  offset %+.2f" % offs[rom] if rom in offs else "-"), problems)
    row.update({"verdict": verdict, "problems": [m for _, m in problems]})
    emit(row)
  led.set(WARN if bad else PASS)
  screen.tof("BATH done", None, "%d not PASS" % sum(1 for r in sorted(samples) if r not in offs or abs(offs[r][1]) > 0.5 or crc[r])
             if bad else "all PASS")
  while True:
    led.poll()
    time.sleep_ms(50)


def main():
  led = Led()
  screen = Screen()
  print("== sensor jig ==  mode %s" % MODE)
  if screen.find():
    print("DISPLAY: on GP%d/GP%d" % screen.pair)
  else:
    print("DISPLAY: none found (LED and terminal only)")
  if MODE == "bath":
    return bath(led, screen)
  print("DISTANCE: SDA=GP%d SCL=GP%d, %s" % (TOF_SDA, TOF_SCL,
        "card at %s mm" % " then ".join(str(t) for t in TOF_TARGETS_MM) if TOF_TARGETS_MM
        else "simple test: anything within a metre in front of it"))
  shared = screen.pair == (TOF_SDA, TOF_SCL)
  if shared:
    print("DISTANCE: the display shares GP%d/GP%d, so an open SDA/SCL joint cannot be told from an "
          "empty socket: a sensor that shows nothing within 3 s has a bad joint. Display on GP4/GP5 "
          "brings the joint-by-joint diagnosis back." % (TOF_SDA, TOF_SCL))
  tof = TofStation(led, screen, shared)
  temp = TempStation(led, screen)
  print("Ready. Plug one in. LED: steady = PASS, slow blink = WARN, fast blink = FAIL.")
  print("(Nothing happens within 3 s: no power or no data reaching it. Distance: VIN or GND joint."
        " Temperature: data or black wire.)")
  temp_at = time.ticks_ms()
  while True:
    tof.poll()
    if time.ticks_diff(time.ticks_ms(), temp_at) >= 0:
      temp.poll()
      temp_at = time.ticks_add(time.ticks_ms(), 300)
    led.poll()
    if not tof.shot:                       # live distance: as fast as the chip goes
      time.sleep_ms(80)


if __name__ == "__main__":
  main()
