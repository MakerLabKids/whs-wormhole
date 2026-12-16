# The library this program uses runs COMPILED (the <name>.mpy files next to this one); the same code
# as readable Python is in /lib. How the two are kept in step, and how to check: /lib/SOURCE.py.
#
# WORM BIN COMMAND CENTER: every sensor in the toolbox, and the
# actuators, running off ONE Pico at the same time.
#
#   2x BME280 (0x76 inside the bin, 0x77 outside)
#   DS18B20 waterproof probes on GP22 (as many as you own, one wire)
#   ADS1115 analog bank at 0x48: A0 + A1 soil moisture
#   GL5528 photoresistor divider on GP28 (native ADC), BH1750 lux at 0x23
#   MAX9814 mic on GP27 (native ADC: it needs the fast sampling)
#   VL53L0X time-of-flight at 0x29 (SOIL COMPACTION: distance from the
#     lid down to the bedding surface. As worms process and the bedding
#     settles, that gap grows; a sudden change flags a disturbance)
#   Big servo GP16, small servo GP17, fan switch (2N2222) on GP15
#   OLED 0x3C: ONE screen built from whatever is reporting (pages only
#     if that overflows)
#
# The Pico opens a Wi-Fi network named PicoLab<N>. Join it and browse
# to http://192.168.4.1 (JSON at /data, actuators at /set).
#
# Everything is optional and hot-pluggable. The truth light runs POST
# codes, one blink per part IN THE ORDER OF THE PARTS LIST BELOW, then
# one slot per DS18B20 probe (always last, so adding a probe grows the
# tail of the pattern without renumbering anything). Short blink = OK,
# long blink = trouble, dark = code not running. Comment out the line of
# any part your bin does not have and its slot disappears.
#
# On the board: main.py, index.html, and from lib/: picolab.py, settings.py,
# ssd1306.py, bme280.py, ads1115.py, vl53l0x.py, bh1750.py.
#
# Project page (docs, wiring, install link): https://github.com/MakerLabKids/whs-wormhole/tree/main/projects/worm-bin

import gc
import time

from machine import ADC, PWM, Pin

import picolab

# ===== CONFIG: the knobs worth turning ================================
# These are the DEFAULTS. Change a bin's own settings on its page (Settings card,
# behind the board's PIN; kept in settings.json, see lib/settings.py), so a code
# update never touches them. Editing a value here still works too.
# Everything below the line is machinery.

# Soil moisture calibration, in VOLTS (the ADS1115 reads volts, not
# Pico counts). To calibrate YOURS: watch moist1_v on the dashboard
# with the probe dry in air (that is DRY), then in a cup of water up to
# the marked line (that is WET). Defaults suit the capacitive v1.2.
MOIST_DRY_V = 2.22   # default 2.22 V
MOIST_WET_V = 0.91   # default 0.91 V
CAL_PUSH_S = 10      # in calibrate mode (the teacher's page) the board checks in this often

# Where things plug in. These are GP numbers, NOT physical pin numbers
# (GP22 is physical pin 29; the wiring diagrams show both).
PROBE_PIN = 22        # DS18B20 one-wire bus + its 4.7k pullup (default GP22)
# The two parts on bare Pico ADC pins cannot tell "unplugged" from "quiet"
# or "dark", so they always report. If your bin does not have one, set its
# pin to None: it leaves the parts list, the truth light, and the screen.
MOIST_PIN = None      # capacitive probe AOUT straight into a Pico ADC pin (26, 27 or 28)
                      # instead of the ADS1115 bank; None = no direct probe
MIC_PIN = 27          # MAX9814 mic; native ADC pin (default GP27), None = not fitted
LIGHT_PIN = 28        # GL5528 photoresistor divider; native ADC pin (default GP28), None = not fitted
SERVO_BIG_PIN = 16    # MG995; own 5V supply, grounds joined (default GP16)
SERVO_SMALL_PIN = 17  # SG90; VBUS power is fine (default GP17)
RELAY_PIN = 15        # relay module IN (default GP15)
# Two buttons, each from its pin to GND (no resistor; nothing fitted = nothing happens). Chosen for
# two-pin buttons that span three holes: each sits with one leg on a GND pin.
#   A: holes 8 (GND) and 10 (GP7)      B: holes 11 (GP8) and 13 (GND)     (side by side, left edge)
# NEVER bridge holes 36-38 or 38-40 (3V3 / VBUS to GND: a short), and 28-30 is a reset button.
#   A            the screen stays on the readings (no shows, no cards)
#   B            the usual cycle again; pressed while cycling: the next show, now
#   A + B, 3 s   the calibrate menu (then A = next item, B = do it; both 3 s again or EXIT = out)
BTN_MODE_PIN = 7      # A
BTN_DO_PIN = 8        # B
# THE FAN hangs off the relay pin above through a 2N2222 transistor switch (a pin gives a few
# mA, the fan wants 200: see the README and docs/wiring/fan.svg).
# Every FAN_EVERY_MIN minutes, if the bin's humidity (the inside BME280) is over
# FAN_HUMID_PCT, the fan runs FAN_RUN_S seconds. At power-on it shows it works:
# FAN_BOOT_DEMO = True toggles it on and off with every screen of the power-on
# sequence; False just runs it FAN_BOOT_S seconds. FAN = False: no fan at all.
FAN = True
FAN_HUMID_PCT = 80    # default 80 %
FAN_EVERY_MIN = 15    # default 15 minutes
FAN_RUN_S = 60        # default 60 seconds
FAN_BOOT_DEMO = False # True: flip it with every power-on screen (short bursts: it only twitches)
FAN_BOOT_S = 10       # power-on test: 2 s on, 2 s off from the first readings on, this many seconds; 0 = no test
# A plain timer instead of the humidity check (for a bin with no BME280, or to test the fan):
# FAN_ON_S seconds on, FAN_OFF_S seconds off, round and round. FAN_ON_S = 0: use the humidity check.
FAN_ON_S = 0          # default 0 = no timer
FAN_OFF_S = 8         # default 8 seconds

# How fast the servos slew to a commanded angle, in degrees per second.
# Motion is ramped and TIME-BASED (not an instant snap) so it looks smooth
# and does not yank current, and the number is the real speed regardless
# of loop load. Raise for snappier, lower for slow-motion. (Matches the
# standalone servo demo.)
SERVO_DPS = 400

# Height of the bin above sea level, in metres. A BME280 measures the actual
# air pressure where it sits (station pressure), which is a few percent
# lower than the sea-level pressure weather reports quote. With the
# elevation known, press_hpa is corrected to sea level so it matches the
# weather app; press_raw_hpa stays the real reading. 0 = no correction.
# Woodstock High School is 292 m (958 ft); Roswell about 330 m.
ELEVATION_M = 292     # Woodstock High School: 958 ft / 292 m

# Timing.
READ_EVERY_MS = 500   # sensor sweep cadence (default 500 ms)
# The OLED shows one row per part that is reporting; parts that are absent
# take no space. Only if there are more rows than fit (6 under the title)
# does it page, and then the dwell adapts to what is ON the page, so you
# have time to shine a light on a sensor and watch it react.
PAGE_SEC_LIGHT = 10   # a page with a light sensor (shine a light, watch it move)
PAGE_SEC_SENSOR = 5   # any other page
# The screen. Power-on (about 48 s; a step the bin has nothing for is left out):
#   the Woodstock High logo (4 s, while the parts wake up and Wi-Fi joins)
#   the team's name show (shows/team-name.pbm, from the website's Classes page)
#   the readings, START_DATA_MS (the fan 2 s on, 2 s off as its test)
#   CONNECTED, START_LINK_MS: the bin's number and team, its Burrow, the internet, the version;
#     not connected yet: "Looking for a Burrow", START_LOOKING_MS, and CONNECTED goes up between
#     two later steps when it comes
#   the readings, START_DATA_MS
#   the team's picture show (shows/team-picture.pbm), then the readings, START_DATA_MS
#   the teacher's newest message (slot 4 or 5), MESSAGE_S
#   the Maker Lab Kids logo, START_MLK_MS
# The title is just "Bin 40" through it. Then forever: the readings DATA_S, with "Bin 40: Soil
# Keepers" on the title line and the marquee crossing it once; one show (the team's own first,
# then the ten worm shows in lib/wormshow.py; shows.txt picks which and in what order, see
# lib/pbmshow.py), the next one each time round; a message if there is one; the readings again.
# "" turns the marquee off, False the shows.
START_DATA_MS = 5000      # each stretch of readings in the power-on sequence
START_LINK_MS = 8500      # the CONNECTED card (power-on, and whenever the bin connects)
START_LOOKING_MS = 2000   # "Looking for a Burrow" (power-on, not connected yet)
START_MLK_MS = 1500       # the Maker Lab Kids logo, last (0: none)
MARQUEE = "Woodstock High School and Maker Lab Kids - Vermiculture PBL by:"
WORM_SHOWS = True
# Messages from the dashboard (three slots, PIN): one shows after each
# worm show, for this many seconds. They can be set on the board's page,
# on the website (they come down through the Burrow), or over Bluetooth.
DATA_S = 20          # the readings stay up this long between shows (default 20 seconds)
MESSAGE_S = 4
BLUETOOTH = True      # advertise as the board's name; the website's Bluetooth page talks to it
# A phone or laptop sets its owner's name once (it is logged with every
# message) and only this PIN unlocks the name again. The fleet flasher
# puts it in bin.json ("teacher_pin"); this is the fallback. Never on
# the screen.
TEACHER_PIN = ""
# When no Burrow is taking the board's pushes, every cycle shows two NOT
# CONNECTED cards after the worm show, NOT_CONNECTED_MS each: the ways
# in (the board's own Wi-Fi and address; this page over Bluetooth, 16
# characters fit a line, longer splits at a slash).
HELP_URL = "mkrlbs.com/whsbt"     # -> whs.makerlabkids.com/bluetooth (case-insensitive; 16 chars, one line)
NOT_CONNECTED_MS = 2000
# Parts this bin does not have, by the name the page shows (e.g. "BME280 out (0x77)"):
# they leave the parts list, the truth light and the screen.
NOT_FITTED = []
# ===== end of config ==================================================

import settings   # noqa: E402  settings.json on the board, over the defaults above

SETTINGS = settings.Settings(globals(), [
    # (NAME, kind, group, what it is[, lowest, highest])
    ("FAN", "bool", "Fan", "a fan on the fan/relay pin"),
    ("FAN_HUMID_PCT", "int", "Fan", "run it when the bin's humidity is over this %", 30, 100),
    ("FAN_EVERY_MIN", "int", "Fan", "check the humidity every this many minutes", 1, 240),
    ("FAN_RUN_S", "int", "Fan", "then run it this many seconds", 5, 3600),
    ("FAN_ON_S", "int", "Fan", "timer: run this many seconds (0 = use the humidity check)", 0, 3600),
    ("FAN_OFF_S", "int", "Fan", "timer: then rest this many seconds", 1, 86400),
    ("FAN_BOOT_DEMO", "bool", "Fan", "power-on: flip it with every screen (off: a short run)"),
    ("FAN_BOOT_S", "int", "Fan", "power-on test (2 s on, 2 s off with the first readings); 0 = none", 0, 30),
    ("MOIST_DRY_V", "num", "Soil moisture", "probe dry in air, volts", 0, 3.3),
    ("MOIST_WET_V", "num", "Soil moisture", "probe in water, volts", 0, 3.3),
    ("NOT_FITTED", "parts", "Parts", "parts this bin does not have"),
    ("PROBE_PIN", "pin", "Pins", "soil temperature probes (DS18B20) data"),
    ("MOIST_PIN", "adc", "Pins", "a moisture probe straight on a Pico ADC pin"),
    ("MIC_PIN", "adc", "Pins", "microphone out"),
    ("LIGHT_PIN", "adc", "Pins", "photoresistor junction"),
    ("SERVO_BIG_PIN", "pin", "Pins", "big servo signal"),
    ("SERVO_SMALL_PIN", "pin", "Pins", "small servo signal"),
    ("RELAY_PIN", "pin", "Pins", "fan switch (or relay) signal"),
    ("BTN_MODE_PIN", "pin", "Pins", "button A: readings only / next item (to GND)"),
    ("BTN_DO_PIN", "pin", "Pins", "button B: shows / do it (to GND)"),
    ("SERVO_DPS", "int", "Servos", "servo speed, degrees per second", 10, 2000),
    ("ELEVATION_M", "int", "Air", "height above sea level, metres (0 = no correction)", -500, 5000),
    ("MARQUEE", "text", "Screen", "the line that scrolls past (empty = none)", 0, 120),
    ("WORM_SHOWS", "bool", "Screen", "play the shows"),
    ("DATA_S", "int", "Screen", "seconds of readings between shows", 5, 3600),
    ("MESSAGE_S", "int", "Screen", "seconds each message stays up", 1, 60),
    ("PAGE_SEC_SENSOR", "int", "Screen", "seconds per page of readings", 1, 60),
    ("PAGE_SEC_LIGHT", "int", "Screen", "seconds per page with a light sensor", 1, 60),
    ("START_DATA_MS", "int", "Screen", "power-on: each stretch of readings, ms", 0, 60000),
    ("START_LINK_MS", "int", "Screen", "the CONNECTED card, ms", 0, 30000),
    ("START_LOOKING_MS", "int", "Screen", "power-on: Looking for a Burrow, ms", 0, 30000),
    ("START_MLK_MS", "int", "Screen", "power-on: the Maker Lab Kids logo, last, ms", 0, 20000),
    ("NOT_CONNECTED_MS", "int", "Screen", "each NOT CONNECTED card, ms", 0, 60000),
    ("HELP_URL", "text", "Screen", "the help address on the NOT CONNECTED card", 0, 32),
    ("READ_EVERY_MS", "int", "Board", "read the sensors every this many ms", 100, 10000),
    ("BLUETOOTH", "bool", "Board", "the Bluetooth link to the website"),
])


def sea_level(station_hpa):
  """Station pressure -> sea-level pressure for ELEVATION_M (standard
  atmosphere, the same formula weather stations use)."""
  if not ELEVATION_M:
    return station_hpa
  return station_hpa / (1.0 - 2.25577e-5 * ELEVATION_M) ** 5.25588


def bme(name, addr):
  def connect():
    from bme280 import BME280
    return BME280(picolab.i2c(), address=addr)

  def read(dev):
    temp_c, press_hpa, hum_pct = dev.read()
    return {
        name + "_temp_c": round(temp_c, 1),
        name + "_press_hpa": round(sea_level(press_hpa), 1),
        name + "_press_raw_hpa": round(press_hpa, 1),
        name + "_hum_pct": None if hum_pct is None else round(hum_pct, 1),
    }

  return picolab.Sensor("BME280 %s (0x%02x)" % (name, addr), connect, read)


# Calibration uses the SHARED engine (picolab.Calibration, the same one
# soil-temperature uses), saved in cal.json and driven by the shared
# /cal route + cal.js widget. Moisture probes calibrate two-point: dry
# probe in air = 0%, wet probe in water = 100%. Until a probe is
# calibrated, the default dry/wet volts from the CONFIG block are used.
cal = picolab.Calibration()
PROBE_RAW = {}     # soil probes' raw temperatures by ROM id (hex), newest read


def _moist_pct(pid, v):
  if pid in cal.data:                      # calibrated: engine maps volts -> %
    return max(0.0, min(100.0, cal.apply(pid, v, digits=1)))
  if MOIST_DRY_V == MOIST_WET_V:           # default two-point mapping
    return 0.0
  return round(max(0.0, min(100.0, (MOIST_DRY_V - v) * 100.0 / (MOIST_DRY_V - MOIST_WET_V))), 1)


def analog_bank():
  """ADS1115: two soil-moisture probes, one part. (Light moved to the
  Pico's own GP28 ADC, see photoresistor(), so it works with no ADS1115.)"""

  def connect():
    from ads1115 import ADS1115
    return ADS1115(picolab.i2c())

  def read(dev):
    m1 = dev.read_volts(0)
    m2 = dev.read_volts(1)
    return {
        "moist1_pct": _moist_pct("moist1", m1), "moist1_v": round(m1, 2),
        "moist2_pct": _moist_pct("moist2", m2), "moist2_v": round(m2, 2),
    }

  return picolab.Sensor("ADS1115 bank (0x48)", connect, read)


def soil_probe():
  """One capacitive moisture probe on a bare Pico ADC pin (MOIST_PIN), for a
  bin without the ADS1115 bank. Reports as moist1, same keys and same
  calibration as bank channel A0, so the screen, the dashboard and /cal do
  not care which way it is wired. An ADC pin cannot tell 'unplugged' from
  'dry', so this slot mostly proves it is sampling."""
  if MOIST_PIN is None:
    return None

  def connect():
    return ADC(MOIST_PIN)

  def read(dev):
    total = 0
    for _ in range(16):
      total += dev.read_u16()
    v = total / 16 / 65535 * 3.3
    return {"moist1_pct": _moist_pct("moist1", v), "moist1_v": round(v, 2)}

  return picolab.Sensor("moisture probe (GP%d)" % MOIST_PIN, connect, read)


def photoresistor():
  """GL5528 photoresistor divider on GP28 (Pico ADC): 3V3 - LDR - GP28 -
  10k - GND, the GP28 node rises with light. Same pin the light-basic
  project uses, and no ADS1115 needed. Like the mic, an ADC pin cannot
  tell 'unplugged' from 'dark', so this slot mostly proves it is sampling.
  LIGHT_PIN = None means the bin has no light sensor: no part at all."""
  if LIGHT_PIN is None:
    return None

  def connect():
    return ADC(LIGHT_PIN)

  def read(dev):
    return {"light_pct": round(dev.read_u16() / 65535 * 100, 1)}

  return picolab.Sensor("GL5528 light (GP28)", connect, read)


def microphone():
  """MAX9814 on GP27. An ADC pin cannot detect an unplugged mic, so
  this slot mostly proves the code is sampling. MIC_PIN = None: no mic."""
  if MIC_PIN is None:
    return None

  def connect():
    return ADC(MIC_PIN)

  def read(dev):
    lo, hi = 65535, 0
    start = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), start) < 25:
      v = dev.read_u16()
      if v < lo:
        lo = v
      if v > hi:
        hi = v
    return {"sound_pct": round((hi - lo) / 65535 * 100, 1)}

  return picolab.Sensor("MAX9814 mic (GP27)", connect, read)


def _lid_wall():
  """Unix time for a lid event, once a Burrow (or a phone) has told the board the time; else None."""
  a = globals().get("app")
  if not a:
    return None
  ts, clk = a.wall()
  return ts if clk != "none" else None


LID = picolab.LidWatch(wall=_lid_wall)   # the lid coming off: the distance sensor in it reads long (picolab.LidWatch)


def compaction():
  # Time-of-flight aimed down from the lid at the bedding surface. The
  # reading is the gap to the surface in mm; watch it grow as bedding
  # settles and compacts, or jump when someone digs in the bin.
  #
  # Shots bounce by a mm or two, so they go through a
  # Smoother: surface_now_mm (a second or two, biased to now) is what the
  # screen and the local page show; surface_mm (the mean of the last
  # minute, one push interval) is what the Burrow records. Both are
  # calibrated through the shared engine ("distance" in cal.json: one
  # point for the offset, two for a line); surface_raw_mm is the
  # uncalibrated short average, the number to type a known distance
  # against when calibrating.
  smooth = picolab.Smoother(alpha=0.5, n=int(60000 / READ_EVERY_MS))

  # The chip measures on its own clock (continuous mode, a 200 ms "high
  # accuracy" budget every 250 ms) and read() just collects the newest
  # result, so the sensor never stalls the loop or the marquee. A result
  # the chip itself flags as untrusted (status != 11) is dropped; no
  # result for 2 s faults the part and the wrapper re-initialises it.
  last = [None, 0]     # (last good raw mm, ticks of the last good result)

  def connect():
    from vl53l0x import VL53L0X
    tof = VL53L0X(picolab.i2c(), timing_budget_us=200000)
    tof.start_continuous(250)
    smooth.reset()
    last[0], last[1] = None, time.ticks_ms()
    return tof

  def read(dev):
    raw = dev.range()
    now_ms = time.ticks_ms()
    if raw is not None and dev.status == 11 and 0 < raw < 8190:
      last[0], last[1] = raw, now_ms
      LID.feed(raw, now_ms)
    elif time.ticks_diff(now_ms, last[1]) > 2000:
      if raw is not None and raw >= 8190:
        # the chip answers, there is just nothing in range (a sensor lying on the desk, pointing at
        # the room). That is a reading, not a fault: no re-initialising (it stalls the screen).
        if not DIST_FAR[0]:
          picolab.log("VL53L0X: nothing in range")
        DIST_FAR[0] = True
        LID.feed(None, now_ms)              # nothing in range: the lid is off (or the sensor is on the desk)
        last[0] = None
        smooth.reset()
        return None
      raise OSError("VL53L0X no measurement (%s, status %d)" % (raw, dev.status))
    if DIST_FAR[0] and last[0] is not None:
      DIST_FAR[0] = False
    if last[0] is None:
      return None          # warming up: the first result or two after init is junk
    raw = last[0]
    now, avg = smooth.feed(raw)
    fix = (lambda x: cal.apply("distance", x, digits=1)) if "distance" in cal.data else (lambda x: x)
    return {"surface_mm": round(fix(avg)), "surface_now_mm": round(fix(now)),
            "surface_raw_mm": round(now), "surface_shot_mm": raw}

  return picolab.Sensor("VL53L0X compaction (0x29)", connect, read)


def lux_meter():
  """BH1750 (GY-302) on the shared I2C bus at 0x23: light in real lux, the
  precise reading next to the photoresistor's rough percent. Both are
  optional and hot-pluggable like everything else."""

  def connect():
    from bh1750 import BH1750
    return BH1750(picolab.i2c())

  def read(dev):
    return {"lux": round(dev.read(), 1)}

  return picolab.Sensor("BH1750 lux (0x23)", connect, read)


def probe_bus():
  """DS18B20 array on GP22, same live-rescan engine as soil-temperature:
  one bad probe faults alone, added probes appear by themselves."""

  def connect():
    import onewire
    import ds18x20

    ds = ds18x20.DS18X20(onewire.OneWire(Pin(PROBE_PIN)))
    roms = picolab.probe_scan(ds)
    if not roms:
      raise OSError("no DS18B20 found on GP22")
    ds.convert_temp()
    time.sleep_ms(750)
    return {"ds": ds, "roms": roms, "due": time.ticks_ms(), "temps": None}

  def read(dev):
    now = time.ticks_ms()
    if time.ticks_diff(now, dev["due"]) >= 0:
      temps = []
      PROBE_RAW.clear()
      for rom in dev["roms"]:
        try:
          pid = "".join("%02x" % b for b in rom)
          raw = dev["ds"].read_temp(rom)
          PROBE_RAW[pid] = raw             # uncalibrated, for calibrate mode (ice water)
          temps.append(round(cal.apply(pid, raw), 1))   # a probe's own offset, by its ROM id
        except Exception:
          temps.append(None)
      if dev["roms"] and all(t is None for t in temps):
        raise OSError("all probes lost")
      try:
        roms = picolab.probe_scan(dev["ds"])
        if roms:
          dev["roms"] = roms
      except Exception:
        pass
      dev["ds"].convert_temp()
      dev["due"] = time.ticks_add(now, 750)
      dev["temps"] = temps
    temps = dev["temps"] or []
    good = [t for t in temps if t is not None]
    return {
        "probes": len(temps),
        "probe_count": len(good),
        "probe_ok": [t is not None for t in temps],
        "probe_temps_c": temps,
    }

  return picolab.Sensor("DS18B20 bus (GP22)", connect, read)


# ---------------------------------------------------------------------
# THE PARTS LIST. Slot order on the truth light = this order, then one
# slot per DS18B20 probe. Comment out what your bin does not have.
# ---------------------------------------------------------------------
PARTS = [p for p in (
    bme("in", 0x76),
    bme("out", 0x77),
    analog_bank(),
    soil_probe(),       # None (no slot) when MOIST_PIN is None
    microphone(),       # None (no slot) when MIC_PIN is None
    photoresistor(),    # None (no slot) when LIGHT_PIN is None
    compaction(),
    lux_meter(),
) if p is not None]
SETTINGS.parts = [p.name for p in PARTS]
for _p in [p for p in PARTS if p.name in NOT_FITTED]:   # the Settings card's "Parts" switches
  PARTS.remove(_p)                                      # (no line here may start with PARTS: lib/ota.py)
DS = probe_bus()   # dynamic slots, always last


# ---- actuators ------------------------------------------------------
class Servo:
  def __init__(self, pin_num, min_us=600, max_us=2400):
    self.pwm = PWM(Pin(pin_num))
    self.pwm.freq(50)
    self.angle = 90.0     # where it is now
    self.target = 90.0    # where it is headed
    self.min_us = min_us
    self.max_us = max_us
    self._last = time.ticks_ms()
    self._write(self.angle)

  def _write(self, angle):
    us = self.min_us + (angle / 180.0) * (self.max_us - self.min_us)
    self.pwm.duty_u16(int(us * 65535 / 20000))

  def set(self, angle):
    # Aim for a new angle; step() ramps toward it (no instant snap).
    self.target = max(0.0, min(180.0, float(angle)))

  def step(self):
    # Move toward the target at SERVO_DPS. Time-based, so it is smooth
    # no matter how often the loop calls it. Call this every loop pass.
    now = time.ticks_ms()
    dt = time.ticks_diff(now, self._last) / 1000.0
    self._last = now
    if self.angle == self.target:
      return
    move = SERVO_DPS * dt
    if self.angle < self.target:
      self.angle = min(self.target, self.angle + move)
    else:
      self.angle = max(self.target, self.angle - move)
    self._write(self.angle)


servo_big = Servo(SERVO_BIG_PIN)     # MG995: its own 5V supply, grounds joined!
servo_small = Servo(SERVO_SMALL_PIN)   # SG90: VBUS is fine
relay = Pin(RELAY_PIN, Pin.OUT)
relay.value(0)


class Fan:
  """The fan on the relay: a humidity check every FAN_EVERY_MIN minutes, a run
  of FAN_RUN_S when the bin is too damp, and the power-on show-off."""

  def __init__(self, pin):
    self.pin = pin
    self.until = None              # ticks when a timed run ends
    self._pulse = None             # (start, on ms, off ms, total ms): the power-on test
    self.next = time.ticks_add(time.ticks_ms(), (FAN_BOOT_S + FAN_OFF_S) * 1000 if FAN_ON_S else 60000)   # first check a minute in: readings settled

  def run(self, ms, why):
    self.pin.value(1)
    self.until = time.ticks_add(time.ticks_ms(), ms)
    picolab.log("Fan on %d s: %s" % (ms // 1000, why))

  def pulse(self, on_ms, off_ms, total_ms):
    """The power-on test: on, off, on... for total_ms, then off (poll() drives it)."""
    self._pulse = (time.ticks_ms(), on_ms, off_ms, total_ms)
    self.pin.value(1)
    picolab.log("Fan test: %d s on, %d s off, for %d s" % (on_ms // 1000, off_ms // 1000, total_ms // 1000))

  def toggle(self):
    self.pin.value(0 if self.pin.value() else 1)

  def off(self):
    self.pin.value(0)
    self.until = None

  def row(self, hum):
    """One screen row (16 characters): running and for how long, else when the
    next check is and what would start it. No humidity reading (no BME280 inside
    the bin) means the check can never start it: say so."""
    now = time.ticks_ms()
    if self._pulse:
      return "FAN: ON (test)" if self.pin.value() else "FAN: off (test)"
    if self.until is not None:
      return "FAN: ON %ds" % max(0, time.ticks_diff(self.until, now) // 1000)
    if self.pin.value():
      return "FAN: ON"
    s = max(0, time.ticks_diff(self.next, now) // 1000)
    if FAN_ON_S:
      return "FAN: on in %s" % ("%dm" % ((s + 59) // 60) if s >= 60 else "%ds" % s)
    if hum is None:
      return "FAN: no humidity"
    return "FAN %s if>%d%%" % ("%dm" % ((s + 59) // 60) if s >= 60 else "%ds" % s, FAN_HUMID_PCT)

  def poll(self, hum):
    now = time.ticks_ms()
    if self._pulse:
      t0, on_ms, off_ms, total = self._pulse
      t = time.ticks_diff(now, t0)
      if t < total:
        self.pin.value(1 if t % (on_ms + off_ms) < on_ms else 0)
        return
      self._pulse = None
      self.off()
    if self.until is not None and time.ticks_diff(now, self.until) >= 0:
      self.off()
      if not FAN_ON_S:
        picolab.log("Fan off")
    if FAN_ON_S:                     # the plain timer: on FAN_ON_S, off FAN_OFF_S, whatever the humidity
      if self.until is None and time.ticks_diff(now, self.next) >= 0:
        self.pin.value(1)
        self.until = time.ticks_add(now, FAN_ON_S * 1000)
        self.next = time.ticks_add(now, (FAN_ON_S + FAN_OFF_S) * 1000)
      return
    if time.ticks_diff(now, self.next) >= 0:
      self.next = time.ticks_add(now, FAN_EVERY_MIN * 60000)
      if hum is not None and hum > FAN_HUMID_PCT:
        self.run(FAN_RUN_S * 1000, "humidity %.0f%% > %d%%" % (hum, FAN_HUMID_PCT))


fan = Fan(relay) if FAN else None


def set_handler(req):
  a = picolab.query_int(req, "big")
  if a is not None:
    servo_big.set(a)
    picolab.log("Web: big servo ->", int(servo_big.target))
  a = picolab.query_int(req, "small")
  if a is not None:
    servo_small.set(a)
    picolab.log("Web: small servo ->", int(servo_small.target))
  a = picolab.query_int(req, "relay")
  if a is not None:
    relay.value(1 if a else 0)
    picolab.log("Web: relay ->", relay.value())
  return {"big": int(servo_big.angle), "small": int(servo_small.angle),
          "relay": relay.value()}


def data_fn():
  d = {"ok": True, "ssid": app.ssid}
  status = []
  for s in PARTS:
    status.append({"name": s.name, "ok": s.ok})
    if s.data:
      d.update(s.data)
  status.append({"name": DS.name, "ok": DS.ok})
  if DS.data:
    d.update(DS.data)
  d["parts"] = status
  d["big"] = int(servo_big.angle)
  d["small"] = int(servo_small.angle)
  d["relay"] = relay.value()
  if fan:
    d["fan"] = fan.row(d.get("in_hum_pct"))[4:].strip(": ")   # "ON 45s" / "on in 6s" / "12m if>80%" / "no humidity"
  d["cal_ids"] = list(cal.data)
  d.update(LID.fields())          # lid_open, lid_n, lid_last, lid_secs: the website logs each opening
  return d


# ---- OLED: one screen built from what is REPORTING --------------------
# Every part with data contributes a row (16 characters, LABEL: value); an
# absent part contributes nothing. Up to 6 rows fit under the title on one
# screen (the display stacks them up from the bottom edge, under the
# underlined title, and tightens the pitch past 5), so a lean bin just sits
# there, readable, and a crowded bin pages, through rows that exist. Rows are in
# priority order; the actuator row only appears once something has been
# commanded, because an idle servo is not data.
ROWS_PER_SCREEN = 6


DIST_FAR = [False]     # the distance sensor answers but sees nothing in range


def title_name():
  """The screen's title: the bin's number and its team, "Bin 40: Soil Keepers" (the team from the
  website's class lists, kept in bin.json). A bin with no team yet, or one whose team is just its own
  name, says "Bin 40". Too long to sit still, it scrolls, and the marquee still gets its turn."""
  team = str((app.bin or {}).get("team") or "").strip()
  if not team or team == app.ssid:
    return app.ssid
  return "%s: %s" % (app.ssid, team)


def fmt(val, pattern="%s"):
  return "--" if val is None else pattern % val


def screen_rows(d):
  """[(text, kind)] for everything that is reporting right now. kind is
  'light' for rows worth lingering on when paging, else 'sensor'."""
  rows = []
  ti, to = d.get("in_temp_c"), d.get("out_temp_c")
  hi, ho = d.get("in_hum_pct"), d.get("out_hum_pct")
  if ti is not None and to is not None:
    rows.append(("IN: %s %s" % (fmt(ti, "%.1fC"), fmt(hi, "%.0f%%")), "sensor"))
    rows.append(("OUT: %s %s" % (fmt(to, "%.1fC"), fmt(ho, "%.0f%%")), "sensor"))
    rows.append(("DT: %+.1fC" % (ti - to), "sensor"))
  elif ti is not None or to is not None:
    which = "in" if ti is not None else "out"
    rows.append(("AIR: %s %s" % (fmt(d.get(which + "_temp_c"), "%.1fC"),
                                fmt(d.get(which + "_hum_pct"), "%.0f%%")), "sensor"))
    rows.append(("PRESS: %s" % fmt(d.get(which + "_press_hpa"), "%.0f hPa"), "sensor"))
  temps = d.get("probe_temps_c") or []
  if len(temps) == 1:
    rows.append(("SOIL: %s" % ("fault!" if temps[0] is None else "%.1fC" % temps[0]), "sensor"))
  elif temps:
    rows.append(("SOIL: " + " ".join("--" if t is None else "%.1f" % t for t in temps[:2])
                 + ("+" if len(temps) > 2 else ""), "sensor"))   # trailing + = more probes
  if d.get("moist1_pct") is not None:
    if d.get("moist2_pct") is None:
      rows.append(("MOIST: %s" % fmt(d["moist1_pct"], "%.0f%%"), "sensor"))
    else:
      rows.append(("MOIST: %s %s" % (fmt(d["moist1_pct"], "%.0f%%"),
                                    fmt(d["moist2_pct"], "%.0f%%")), "sensor"))
  if d.get("light_pct") is not None or d.get("lux") is not None:
    lux = d.get("lux")
    lux_s = None if lux is None else ("%.0fk" % (lux / 1000) if lux >= 10000 else
                                      "%.1fk" % (lux / 1000) if lux >= 1000 else "%.0flx" % lux)
    if lux_s is not None and d.get("light_pct") is not None:
      row = "LIGHT: %s %s" % (fmt(d["light_pct"], "%.0f%%"), lux_s)
      rows.append((row if len(row) <= 16 else row.replace("lx", ""), "light"))   # 100% 999lx
    elif lux_s is not None:
      rows.append(("LIGHT: %s" % lux_s, "light"))
    else:
      rows.append(("LIGHT: %s" % fmt(d["light_pct"], "%.0f%%"), "light"))
  if d.get("sound_pct") is not None:
    rows.append(("SOUND: %s" % fmt(d["sound_pct"], "%.0f%%"), "sensor"))
  if d.get("surface_now_mm") is not None:
    rows.append(("DIST: %s" % fmt(d["surface_now_mm"], "%d mm"), "sensor"))
  elif DIST_FAR[0]:
    rows.append(("DIST: too far", "sensor"))
  big, small, rly = d.get("big", 90), d.get("small", 90), d.get("relay", 0)
  if rly or big != 90 or small != 90:
    rows.append(("SRV: %d/%d%s" % (big, small, " RLY" if rly else ""), "sensor"))   # RLY = relay on
  if not rows:
    rows.append(("no parts found", "sensor"))
    rows.append(("check wiring", "sensor"))
  return rows


def screen_pages(rows):
  """Split rows into screens of ROWS_PER_SCREEN. One screen = no paging."""
  return [rows[i:i + ROWS_PER_SCREEN] for i in range(0, len(rows), ROWS_PER_SCREEN)] or [[]]


def screen_dwell(page_rows):
  return PAGE_SEC_LIGHT if any(k == "light" for _, k in page_rows) else PAGE_SEC_SENSOR


picolab.banner("WORM BIN COMMAND CENTER  v" + picolab.VERSION, [
    "Parts: " + ", ".join(s.name for s in PARTS),
    "Plus: " + DS.name + " (slots at the end)",
    "LED POST: short=OK long=trouble",
])

display = picolab.Display()
display.marquee = MARQUEE
display.MOSTLY_DATA = True              # readings DATA_S seconds, ONE show, readings again
display.HOLD_MS = DATA_S * 1000
if WORM_SHOWS:
  try:
    import wormshow
    try:
      import pbmshow                    # the kids' own pictures and videos (shows/*.pbm, shows.txt picks)
      display.shows = pbmshow.playlist(wormshow.SHOWS)
    except ImportError:
      display.shows = wormshow.SHOWS
  except Exception as e:
    picolab.log("worm shows skipped:", e)
# The power-on sequence (see START_DATA_MS above). The school's logo plays while the parts wake
# up: they are read from here while the board joins Wi-Fi (that takes 15 s or more; picolab.IDLE
# runs in its waits), and by the main loop once that is up. The connection card and the teacher's
# message are made when their turn comes (the Wi-Fi and the message slots may not be there yet).
def boot_rows(d):
  """The readings in the power-on sequence: what fits one screen, -- for the four things every
  bin is built with until they answer."""
  rows = screen_rows(d)
  have = [text.split(":")[0] for text, _ in rows]
  rows += [(k + ": --", "sensor") for k in ("SOIL", "MOIST", "DIST") if k not in have]
  if fan:
    rows.append((fan.row(d.get("in_hum_pct")), "sensor"))
  return [text for text, _ in screen_pages(rows)[0]]


_boot_read = picolab.Throttle(READ_EVERY_MS)
def boot_data():
  """Read the parts all through the power-on sequence, so the readings are there when their
  screen comes up (show() only draws while that step is up)."""
  if display._boot is None or not _boot_read.ready():
    return
  d = {}
  for s in PARTS + [DS]:
    try:
      s.poll()
    except Exception:
      pass
    if s.data:
      d.update(s.data)
  display.show([picolab.station_name()] + boot_rows(d))


def link_lines():
  """The CONNECTED card: which bin, whose, through which Burrow, and the code it runs."""
  a = globals().get("app")
  team = str(((a and a.bin) or {}).get("team") or "").strip()
  lines = [picolab.station_name()]
  if team and team != picolab.station_name():
    lines.append(team[:16])
  lines.append(("Burrow " + str(a.edge_name or "?"))[:16])
  lines.append("Internet: " + ("no" if a.edge_cloud is False else ("yes" if a.edge_cloud else "?")))
  lines.append("v" + picolab.VERSION)
  return lines


def link_card():
  """The power-on sequence's connection card: CONNECTED, or "Looking for a Burrow" briefly (and
  the main loop puts CONNECTED up when it comes)."""
  global link_was
  a = globals().get("app")
  link = a.link() if a else None
  if link in ("ok", "burrow"):
    link_was = display.icon = link                # the main loop need not say it again
    return [("CONNECTED", link_lines(), START_LINK_MS)]
  return [("CONNECTING", [picolab.station_name(), "", "Looking for a", "Burrow..."], START_LOOKING_MS)]


def teacher_card():
  m = globals().get("messages")
  return m.teacher_cards() if m else []


def team_show(name):
  """shows/<name>.pbm, the team's own show the website sent, as a show step; None if not there."""
  try:
    return ("show", pbmshow.ShowFile("%s/%s.pbm" % (pbmshow.SHOW_DIR, name)))
  except Exception:
    return None


def after_start():
  """The cycle's shows go on after the team's, which the power-on sequence just played."""
  shows = display.shows or []
  i = 0
  while i < len(shows) and getattr(shows[i], "name", "") in ("team-name", "team-picture"):
    i += 1
  display._show_idx = i


link_was = None                    # the link state the screen last reflected
display.show([picolab.station_name()] + boot_rows({}))
school = name_show = picture_show = mlk = None
if WORM_SHOWS and display.shows is not None:
  class SchoolLogo(wormshow.SchoolBoot):          # the zoom and the still, 4 s; no Maker Lab Kids at its end
    frames = wormshow.SchoolBoot.intro + wormshow.SchoolBoot.STILL
  school = ("show", SchoolLogo)
  name_show, picture_show = team_show("team-name"), team_show("team-picture")
  if START_MLK_MS:
    class MakerLabFlash(wormshow.MakerLabStill):  # the logo, one frame, up START_MLK_MS (the screen times it by the clock)
      frames = 1
      hold_ms = START_MLK_MS
    mlk = ("show", MakerLabFlash)
data = ("data", START_DATA_MS)
boot_steps = [school, name_show]
if fan and FAN_BOOT_S and not FAN_BOOT_DEMO:
  boot_steps.append(("call", lambda: fan.pulse(2000, 2000, FAN_BOOT_S * 1000)))   # 2 s on, 2 s off with the first readings
boot_steps += [data, ("cards", link_card), data]
if picture_show:
  boot_steps += [picture_show, data]
boot_steps += [("cards", teacher_card), mlk, ("call", after_start)]
boot_steps = [st for st in boot_steps if st]
if fan and FAN_BOOT_DEMO:
  # the fan flips on, off, on... with every screen of the power-on sequence, and ends off
  boot_steps = [x for st in boot_steps for x in (("call", fan.toggle), st)] + [("call", fan.off)]
display.boot(boot_steps)
picolab.IDLE = lambda: (display.tick(), fan and fan.poll(None), boot_data())

light = picolab.StatusLight()
app = picolab.WebApp()
picolab.IDLE = None
messages = picolab.Messages(app, teacher_pin=(app.bin or {}).get("teacher_pin") or TEACHER_PIN)   # the message slots (msg.json)
display.CARD_MS = MESSAGE_S * 1000
# The Burrow's reply to each push carries what the website set for this bin (messages, shows, a
# code update), and the next push carries the acks. Each part is a pair of hooks; one failing
# never stops the others.
_reply_hooks = [messages.on_reply]        # messages set on the website ride down on the reply...
_extra_hooks = [messages.push_fields]     # ...and the acks ride back up with the next push
if WORM_SHOWS:
  try:
    import showsync                  # shows sent from the website (lib/showsync.py)
    shows_sync = showsync.ShowSync(display, wormshow.SHOWS, app)
    _reply_hooks.append(shows_sync.on_reply)
    _extra_hooks.append(shows_sync.push_fields)
  except Exception as e:
    picolab.log("website shows skipped:", e)
cal_mode = buttons = None
try:
  import calmode                     # calibrate mode, switched on from the teacher's page (lib/calmode.py)
  cal_mode = calmode.CalMode(cal, moist_dry_v=MOIST_DRY_V, moist_wet_v=MOIST_WET_V, log=picolab.log)
  _reply_hooks.append(cal_mode.on_reply)
  _extra_hooks.append(cal_mode.push_fields)
  buttons = calmode.Buttons(BTN_MODE_PIN, BTN_DO_PIN)
except Exception as e:
  picolab.log("calibrate mode skipped:", e)
code_ota = None
try:
  import ota                         # code updates over Wi-Fi, settings kept (lib/ota.py, boot.py)
  code_ota = ota.Ota(app)
  _reply_hooks.append(code_ota.on_reply)
  _extra_hooks.append(code_ota.push_fields)
except Exception as e:
  picolab.log("code updates skipped:", e)


def _on_reply(reply):
  for h in _reply_hooks:
    try:
      h(reply)
    except Exception as e:
      picolab.log("reply hook:", e)


def _push_extra():
  d = {}
  for h in _extra_hooks:
    try:
      d.update(h())
    except Exception as e:
      picolab.log("push hook:", e)
  return d


app.on_reply, app.push_extra = _on_reply, _push_extra


def diagnostics():
  """The NOT CONNECTED cards: how to reach this board right now. Two
  cards, NOT_CONNECTED_MS each: its own Wi-Fi, then Bluetooth."""
  ident = app.identity()
  net = ident.get("net") or app.ssid
  ms = NOT_CONNECTED_MS
  wifi = ["No Burrow hears", "this bin. Wi-Fi:", net[:16], ident.get("ip") or app.ap_ip()]
  url = HELP_URL
  if len(url) > 16 and "/" in url:
    cut = url.rfind("/", 0, 17)
    parts = [url[:cut], url[cut:]]
  else:
    parts = [url]
  blue = ["Phone, Chrome:"] + parts + ["then connect to", app.name[:16]]
  return [("NOT CONNECTED", wifi, ms), ("BLUETOOTH", blue, ms)]


def next_card():
  """What follows a worm show: the diagnostics every time no Burrow is
  taking our pushes, then the next message if there is one."""
  cards = diagnostics() if app.link() == "none" else []
  m = messages.next()
  if m:
    cards.append(m)
  return cards


display.cards = next_card
ROUTES = [("/set", set_handler), ("/cal", cal.handle), ("/msg", messages.handle), ("/settings", SETTINGS.handle)]
SETTINGS.app = app
app.routes = ROUTES
ble = None
if BLUETOOTH:
  try:
    import blelink
    ble = blelink.BleLink(app, data_fn)
  except Exception as e:
    picolab.log("Bluetooth off:", e)
tick = picolab.Throttle(READ_EVERY_MS)
heartbeat = picolab.Throttle(5000)
page = 0                         # OLED page (only moves when rows overflow a screen)
page_deadline = time.ticks_ms()

app.announce("Worm Bin Command Center Active!")

# The main loop is wrapped so that however it ends -- a clean stop, an
# unhandled error, or the KeyboardInterrupt a Viper/Thonny "Stop" raises --
# the web socket is closed on the way out and port 80 is free for the next
# run. (A hard reset or brownout skips the finally, but that frees the port
# by itself.) This is what stops the "address already in use" headache.
_loop_t0 = time.ticks_ms()
_settings_ok = False
_parked = None                    # the shows, marquee and cards, put aside while the screen is readings-only or the calibrate menu
data_only = False                 # button A: the screen stays on the readings
try:
  while True:
    if not _settings_ok and time.ticks_diff(time.ticks_ms(), _loop_t0) > 60000:
      SETTINGS.started()                # a minute of running: these settings are fine
      _settings_ok = True
    if code_ota and time.ticks_diff(time.ticks_ms(), _loop_t0) > 60000:
      code_ota.confirm()                # a minute of running: a fresh code update is a keeper
      code_ota = None
    light.poll()
    app.poll(data_fn, routes=ROUTES)
    if ble:
      ble.poll()          # a phone's line over Bluetooth, same requests as the page
    servo_big.step()      # ramp the servos toward their targets every pass
    servo_small.step()
    display.tick()        # the title marquee and the worm shows, between sensor sweeps
    if fan and fan._pulse:
      fan.poll(None)                    # the power-on test keeps its 2 s beat between sensor reads
    ev = buttons.poll() if buttons else None
    if ev:
      in_cal = cal_mode.active()
      if ev == "both":                     # held 3 s: the calibrate menu, or out of it
        cal_mode.button("exit" if in_cal else "open")
      elif in_cal:
        cal_mode.button("mode" if ev == "a" else "do")
      elif ev == "a":                      # the readings, and nothing else
        if data_only:
          ev = None                        # already there: leave the readings on the screen
        data_only = True
      elif data_only:                      # B: the usual cycle again
        data_only = False
      else:                                # B while cycling: the next show, now
        display.next_show()
        ev = None
      if ev:
        display.interrupt()
        if cal_mode.active() or data_only:
          if _parked is None:              # no shows, marquee or cards over it
            _parked = (display.shows, display.marquee, display.cards)
            display.shows = display.marquee = display.cards = None
        elif _parked is not None:
          display.shows, display.marquee, display.cards = _parked
          _parked = None
        if cal_mode.active():
          display.show(cal_mode.lines())
        elif in_cal:
          display.flash("CALIBRATE", ["", "closed"])
        elif ev == "a":
          display.flash("READINGS ONLY", ["", "B: shows again"])
        else:
          display.flash("SHOWS ON", ["", "B again: next show"])
    if not tick.ready():
      continue

    for s in PARTS:
      s.poll()
    DS.poll()

    slots = [s.ok for s in PARTS]
    dsd = DS.data
    if dsd and dsd.get("probes"):
      slots.extend(dsd["probe_ok"])
    else:
      slots.append(DS.ok)
    picolab.status(light, slots, display, app)
    link = app.link()                  # the status icon, and a card when the link comes or goes
    if link != link_was:
      display.icon = link
      if link in ("ok", "burrow"):
        display.notice("CONNECTED", link_lines(), START_LINK_MS)   # between two power-on steps, or after the show
      elif link == "none" and link_was in ("ok", "burrow"):
        display.notice(*diagnostics()[0])
      link_was = link

    d = data_fn()
    if fan:
      fan.poll(d.get("in_hum_pct"))
    if cal_mode and cal_mode.active():
      # Calibrate mode: raw readings in, the screen shows what has been taken,
      # and the board checks in every CAL_PUSH_S so the teacher's page keeps up.
      cal_mode.feed(dist=d.get("surface_raw_mm"),
                    moist=dict((k[:-2], d[k]) for k in ("moist1_v", "moist2_v") if d.get(k) is not None),
                    probes=dict(PROBE_RAW))
      app._push_due = min(app._push_due, picolab.uptime_s() + CAL_PUSH_S)
      if _parked is None:                # no worm shows or marquee over the calibrate screen
        _parked = (display.shows, display.marquee, display.cards)
        display.shows = display.marquee = display.cards = None
      display.show(cal_mode.lines())
      gc.collect()
      continue
    if _parked is not None and not data_only:   # calibrate mode ended (the page's, or its own time ran out)
      display.shows, display.marquee, display.cards = _parked
      _parked = None
    # One screen if everything reporting fits; otherwise page through what
    # exists, advancing only when the current page's dwell has elapsed.
    rows = screen_rows(d)
    if fan:
      rows.append((fan.row(d.get("in_hum_pct")), "sensor"))   # when it runs next, and on what
    pages = screen_pages(rows)
    now = time.ticks_ms()
    if page >= len(pages):
      page = 0
    if len(pages) > 1 and time.ticks_diff(now, page_deadline) >= 0:
      page = (page + 1) % len(pages)
      page_deadline = time.ticks_add(now, screen_dwell(pages[page]) * 1000)
    name = title_name()
    title = name if len(pages) == 1 else name + " %d/%d" % (page + 1, len(pages))
    lines = [title] + [text for text, _ in pages[page]]
    if display._boot is not None:      # the power-on sequence: "Bin 40", one screen, -- if missing
      lines = [picolab.station_name()] + boot_rows(d)
    display.show(lines)

    if heartbeat.ready():
      bad = [s.name for s in PARTS if not s.ok] + ([] if DS.ok else [DS.name])
      picolab.log("all parts OK" if not bad else "TROUBLE: " + ", ".join(bad))
      picolab.log("screen %d/%d:" % (page + 1, len(pages)), " | ".join(lines))

    gc.collect()
finally:
  app.close()      # release port 80 on ANY exit (clean, error, or Stop)
