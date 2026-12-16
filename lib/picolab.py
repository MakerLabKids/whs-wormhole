# picolab.py - shared plumbing for Maker Lab Kids Pico 2 W demos.
#
# The rules every demo keeps:
#   * Nothing crashes for a missing or flaky part; the OLED is optional, retried if absent or dead.
#   * Sensors are hot-pluggable: one plugged in mid-run reports within seconds, no restart.
#   * Terminal: a banner and first readings at once, then a slow heartbeat.
#   * The onboard LED is a truth light (StatusLight): blink codes name the unhappy part.
#   * A PERMANENT identity from the hardware serial: "PicoLab<4hex>" (or name.txt), with IP at /data.
#   * Web demos JOIN a network (wifi.json, rescue ladder) or open an access point (index.html, /data).

import json
import os
import socket
import time
import machine
from machine import I2C, Pin, unique_id

# Version of the code ON THE PICO (framework, programs, drivers): bump on ANY on-Pico change, not
# for docs/website. 0.1.x patch, bumped freely; 0.2.0 minor: ASK THE OWNER; 1.0.0 go-live, no
# breaking changes after. Shown by the self-test and the worm-bin startup screen.
VERSION = "0.2.18"

_i2c = None

# Candidate I2C pin pairs, (controller, SDA, SCL), tried in this order. The
# sensor bank works on ANY of these, so a bin can be wired to whichever pair
# is convenient and it is found automatically. These are exactly the pairs
# that do NOT collide with the worm-bin actuator/analog/1-wire pins:
#   EXCLUDED on purpose: GP16/17 (servos), GP14/15 (relay),
#                        GP26/27 (mic on GP27 + spare ADC GP26).
#   GP22 (1-wire) and GP28 (light ADC) are not usable I2C pairs anyway.
# If you move an actuator, update this list to match.
I2C_CANDIDATES = [
    (0, 0, 1),     # primary
    (0, 20, 21),   # first backup: nearest the 3V3/GND pins, no conflicts
    (0, 4, 5), (0, 8, 9), (0, 12, 13),
    (1, 2, 3), (1, 6, 7), (1, 10, 11), (1, 18, 19),
]


def _open_i2c(controller, sda, scl):
  return I2C(controller, sda=Pin(sda), scl=Pin(scl), freq=400000)


def i2c():
  """The shared I2C bus, AUTO-LOCATED. Scans the candidate pin pairs
  (I2C_CANDIDATES) once and uses the FIRST pair that has a device on it, so
  the sensor bank works whichever clean pair it is plugged into. A bare board
  (no devices on any pair) falls back to GP0/GP1 so hot-plug still works."""
  global _i2c
  if _i2c is not None:
    return _i2c
  for controller, sda, scl in I2C_CANDIDATES:
    try:
      bus = _open_i2c(controller, sda, scl)
      if bus.scan():
        if (sda, scl) != (0, 1):
          log("I2C bus located on GP%d/GP%d (not the default GP0/GP1)." % (sda, scl))
        _i2c = bus
        return _i2c
    except Exception:
      pass
  # Nothing found anywhere: (re)open the primary so a later hot-plug onto
  # GP0/GP1 is picked up by the per-sensor retry loops.
  _i2c = _open_i2c(0, 0, 1)
  return _i2c


_UP = [time.ticks_ms(), 0]   # last ticks sample, accumulated ms (wrap-safe)


def uptime_s():
  """Seconds since boot. ticks_ms() wraps every ~12 days; this accumulates
  across the wrap as long as it is called at least that often (poll() does)."""
  now = time.ticks_ms()
  _UP[1] += time.ticks_diff(now, _UP[0])
  _UP[0] = now
  return _UP[1] // 1000


def _uptime():
  return uptime_s()


def _bump_boot():
  """Boot counter in a file: the n-th power-up or reset of this board."""
  n = 0
  try:
    with open(BOOT_FILE) as f:
      n = int(f.read().strip() or 0)
  except Exception:
    pass
  n += 1
  try:
    with open(BOOT_FILE, "w") as f:
      f.write(str(n))
  except Exception:
    pass
  return n


def _read_clock():
  """A starting point for wall time when no Burrow has spoken yet: the
  RTC if a previous boot of this power cycle set it, else the time saved
  in CLOCK_FILE (so the estimate is late by the length of the power cut
  plus up to 10 min; the Burrow corrects that when the rows arrive)."""
  try:
    t = int(time.time())
    if t > 1700000000:
      return t - uptime_s()
  except Exception:
    pass
  try:
    with open(CLOCK_FILE) as f:
      return int(f.read().strip())
  except Exception:
    return None


# ---- the journal: what this board logged, for people who are not at its USB port ----
# log() prints to the USB port, which nobody sees in a classroom. So the last lines are also
# kept here and ride up with the board's pushes (WebApp: d["log"]); the Burrow passes them to
# the website (Devices, "What the bins say"). The lines from just before a restart for a code
# update are saved to JOURNAL_FILE first and sent after it. Nothing here may ever raise.
JOURNAL_KEEP = 40          # lines kept, oldest dropped
JOURNAL_SEND = 12          # at most this many on one push
JOURNAL_FILE = "journal.txt"
_journal = []              # [(seq, line)]
_journal_seq = 0


# The worm bin's heartbeat (every few seconds): printed, never kept for a push (2026-12-07).
JOURNAL_SKIP = ("screen ", "TROUBLE: ", "all parts OK")


def log(*args):
  global _journal_seq
  text = " ".join([str(a) for a in args])
  line = "[%4ds] " % _uptime() + text
  print(line)
  try:
    for skip in JOURNAL_SKIP:            # (no tuple for startswith here)
      if text.startswith(skip):
        return
    _journal_seq += 1
    _journal.append((_journal_seq, line[:140]))
    if len(_journal) > JOURNAL_KEEP:
      del _journal[0]
  except Exception:
    pass


def say(*args):
  """Print only (USB): for lines that repeat all day. They must never ride on a push."""
  print("[%4ds] " % _uptime() + " ".join([str(a) for a in args]))


def journal_take():
  """(seq, lines): the oldest lines not yet delivered, and the seq to hand journal_sent()
  once a Burrow has accepted them."""
  part = _journal[:JOURNAL_SEND]
  return (part[-1][0] if part else 0), [x[1] for x in part]


def journal_sent(seq):
  while _journal and _journal[0][0] <= seq:
    del _journal[0]


def journal_save():
  """Before a restart on purpose (a code update): keep the undelivered lines on flash."""
  try:
    with open(JOURNAL_FILE, "w") as f:
      json.dump([x[1] for x in _journal[-JOURNAL_KEEP:]], f)
  except Exception:
    pass


def journal_load():
  """After a start: the lines saved before the restart come first, marked; the file goes."""
  global _journal_seq
  try:
    with open(JOURNAL_FILE) as f:
      old = json.load(f)
    os.remove(JOURNAL_FILE)
    kept = [x[1] for x in _journal]
    del _journal[:]
    for line in [("before the restart: " + str(x))[:140] for x in old[-JOURNAL_KEEP:]] + kept:
      _journal_seq += 1
      _journal.append((_journal_seq, line))
    del _journal[:-JOURNAL_KEEP]
  except Exception:
    pass


# ---- hardware watchdog ----------------------------------------------
# A wedged board in a worm bin reboots itself; a board on a laptop does not
# fight the person at the keyboard. The RP2 watchdog cannot be disarmed once
# started, so it is only armed when NO USB host is attached (a plain power
# supply never asserts CONNECTED). Every wait in this file that can exceed a
# couple of seconds calls feed(); demo loops feed through WebApp.poll().
WATCHDOG_MS = 8000        # the RP2040/RP2350 hardware maximum is about 8.3 s
_wdt = None


def usb_host_attached():
  """True when a computer is on the USB port (Viper, Thonny, mpremote),
  False on a power-only supply. USB SIE_STATUS bit 16 = CONNECTED."""
  try:
    return bool(machine.mem32[0x50110000 + 0x50] & (1 << 16))
  except Exception:
    return True            # cannot tell: assume a human, stay out of the way


def arm_watchdog(force=False):
  """Start the hardware watchdog unless a USB host is attached (or force)."""
  global _wdt
  if _wdt:
    return True
  if usb_host_attached() and not force:
    log("USB host attached: hardware watchdog left off")
    return False
  try:
    _wdt = machine.WDT(timeout=WATCHDOG_MS)
    log("hardware watchdog armed: a stuck board reboots after %d s" % (WATCHDOG_MS // 1000))
    return True
  except Exception as e:
    log("watchdog unavailable:", e)
    return False


def feed():
  """Pat the watchdog. Cheap; safe to call when it is not armed."""
  if _wdt:
    _wdt.feed()


def banner(title, lines=()):
  print("\n" + "=" * 40)
  print(title)
  for ln in lines:
    print("  " + ln)
  print("=" * 40)


class LidWatch:
  """The lid coming off, from the distance sensor in it (aimed down at the bedding): a reading
  much further than usual, or nothing in range at all, for OPEN_MS is the lid open; back near
  usual for CLOSE_MS is the lid back on. "Usual" is learned from the readings while it is shut
  (a slow average, so the bedding settling is followed and a hand digging in barely moves it).

    lid = LidWatch(wall=lambda: unix_time_or_None)
    lid.feed(mm)        # every reading; None = nothing in range
    lid.fields()        # for the push: lid_open (0/1), lid_n (openings since power-on),
                        #   lid_last (unix time the last one began), lid_secs (how long it was open)
  """
  OPEN_MM = 150        # this much further than usual...
  OPEN_X = 1.5         # ...and this many times as far (a bin 80 mm deep: 230 mm; 300 mm deep: 450 mm)
  OPEN_MS = 1000
  CLOSE_MS = 2000
  BASE_ALPHA = 0.02    # the usual distance follows the shut readings this fast (per reading)

  def __init__(self, wall=None):
    self.wall = wall
    self.base = None
    self.open = False
    self._since = None             # when the current run of far (or, open, of near) readings began
    self._opened = None            # ticks when the lid came off
    self.count = 0
    self.last_ts = None
    self.last_s = None

  def _far(self, mm):
    return mm is None or (mm >= self.base + self.OPEN_MM and mm >= self.base * self.OPEN_X)

  def feed(self, mm, now=None):
    now = time.ticks_ms() if now is None else now
    if self.base is None:
      if mm is not None:
        self.base = float(mm)      # the first reading: usual, until the readings say otherwise
      return
    far = self._far(mm)
    if not self.open:
      if far:
        if self._since is None:
          self._since = now
        elif time.ticks_diff(now, self._since) >= self.OPEN_MS:
          self.open, self._opened, self.count = True, self._since, self.count + 1
          ts = None
          try:
            ts = self.wall() if self.wall else None
          except Exception:
            ts = None
          self.last_ts = (int(ts) - time.ticks_diff(now, self._since) // 1000) if ts else None
          self.last_s = None
          self._since = None
          log("lid: off (the distance went from %d mm to %s)" % (int(self.base), "nothing in range" if mm is None else "%d mm" % mm))
      else:
        self._since = None
        self.base += (mm - self.base) * self.BASE_ALPHA
    else:
      if not far:
        if self._since is None:
          self._since = now
        elif time.ticks_diff(now, self._since) >= self.CLOSE_MS:
          self.open = False
          self.last_s = max(0, time.ticks_diff(self._since, self._opened) // 1000)
          self._since = None
          log("lid: back on after %d s" % self.last_s)
      else:
        self._since = None

  def fields(self):
    d = {"lid_open": 1 if self.open else 0, "lid_n": self.count}
    if self.last_ts:
      d["lid_last"] = self.last_ts
    if self.last_s is not None:
      d["lid_secs"] = self.last_s
    return d


class Smoother:
  """Two views of a noisy reading: `now`, an exponential average biased to
  the latest samples (alpha 0.5 at 2 samples/s is a second or two: what
  a screen should show), and `avg`, the plain mean of the last `n`
  samples (120 at 2/s = a minute: what the record should keep). feed()
  returns (now, avg). reset() on a reconnect so a stale history does not
  drag a fresh part."""

  def __init__(self, alpha=0.5, n=120):
    self.alpha, self.n = alpha, n
    self.reset()

  def reset(self):
    self.now = None
    self._ring, self._i, self._sum, self.count = [0] * self.n, 0, 0, 0

  def feed(self, x):
    self.now = x if self.now is None else self.now + self.alpha * (x - self.now)
    if self.count < self.n:
      self.count += 1
    else:
      self._sum -= self._ring[self._i]
    self._ring[self._i] = x
    self._sum += x
    self._i = (self._i + 1) % self.n
    return self.now, self.avg

  @property
  def avg(self):
    return None if not self.count else self._sum / self.count


class Throttle:
  """True at most once every interval_ms. First call is True immediately."""

  def __init__(self, interval_ms):
    self.interval = interval_ms
    self._next = time.ticks_ms()

  def ready(self):
    now = time.ticks_ms()
    if time.ticks_diff(now, self._next) >= 0:
      self._next = time.ticks_add(now, self.interval)
      return True
    return False


class StatusLight:
  """The onboard LED as a truth light. Poll it; it never blocks.

  If code is running, the light is doing something. Modes:

    set_ok(bool)    Simplest demos: solid ON means working, OFF means not.
    set_slots(list) POST blinks: one blink per entry, in a fixed order,
                    then a pause, then repeat. Short blink = that part is
                    OK. Long blink = that part is in trouble. So with five
                    probes, ". . . _ ." means probe 4 has a problem.
    set_number(n)   Blink a number 0-999 by place, so a board with NO
                    display can still tell you its address. LONG blinks =
                    hundreds, MEDIUM = tens, SHORT = ones, a zero place is
                    skipped, and the blink SPEED tells you the place so
                    skipping is never ambiguous. 203 = two long, (skip),
                    three short. 42 = four medium, two short. Big pause
                    between repeats. Read the last octet of the IP this
                    way and you can browse straight to the station.

  No blinking at all means the code is not running. Call poll() every
  trip through the main loop (50 ms or faster keeps the blinks crisp).
  """

  SHORT_MS = 110
  MED_MS = 330
  LONG_MS = 640
  GAP_MS = 240          # between blinks within one place
  GROUP_GAP_MS = 780    # between places (hundreds -> tens -> ones)
  PAUSE_MS = 1400       # between repeats of a slot pattern
  NUM_PAUSE_MS = 2600   # longer, so a number's repeat boundary is obvious

  def __init__(self):
    try:
      self.led = Pin("LED", Pin.OUT)
      self.led.off()
    except Exception:
      self.led = None
    self._solid = None
    # A schedule is a list of (on_ms, gap_after_ms) pulses, played in
    # order, then _pause, then repeat. set_slots/set_number build one.
    self._sched = [(self.SHORT_MS, self.GAP_MS)]
    self._pause = self.PAUSE_MS
    self._cycle = None
    self._i = 0
    self._lit = False
    self._until = time.ticks_ms()

  def set_ok(self, ok):
    self._solid = bool(ok)

  def set_slots(self, slots):
    self._solid = None
    sl = [bool(s) for s in slots] or [False]
    self._sched = [(self.SHORT_MS if s else self.LONG_MS, self.GAP_MS) for s in sl]
    self._pause = self.PAUSE_MS

  def set_number(self, n):
    self._solid = None
    n = max(0, min(999, int(n)))
    sched = []
    for count, dur in ((n // 100, self.LONG_MS),
                       (n // 10 % 10, self.MED_MS),
                       (n % 10, self.SHORT_MS)):
      for k in range(count):
        gap = self.GROUP_GAP_MS if k == count - 1 else self.GAP_MS
        sched.append((dur, gap))
    self._sched = sched or [(self.SHORT_MS, self.GAP_MS)]  # 0 -> a lone blip
    self._pause = self.NUM_PAUSE_MS

  def poll(self):
    if not self.led:
      return
    if self._solid is not None:
      self.led.value(1 if self._solid else 0)
      return
    now = time.ticks_ms()
    if time.ticks_diff(now, self._until) < 0:
      return
    if self._lit:
      self.led.off()
      self._lit = False
      _, gap = self._cycle[self._i]
      self._i += 1
      if self._i >= len(self._cycle):
        self._cycle = None
        self._until = time.ticks_add(now, self._cyclepause)
      else:
        self._until = time.ticks_add(now, gap)
    else:
      if self._cycle is None:
        self._cycle = self._sched[:]      # snapshot so mid-play edits are clean
        self._cyclepause = self._pause
        self._i = 0
      on, _ = self._cycle[self._i]
      self.led.on()
      self._lit = True
      self._until = time.ticks_add(now, on)


class Display:
  """SSD1306 wrapper that never raises. Retries the display every 3 s."""

  HOLD_MS = 5000      # the title shows (still, or scrolling if long) this long between marquee runs
  # MOSTLY_DATA = True (the worm bin): the readings stay up HOLD_MS, then ONE show plays, then the
  # readings again. The marquee crosses the title row during the readings' time (after
  # MARQUEE_AFTER_MS), not as a turn of its own, so it never costs a reading its screen.
  MOSTLY_DATA = False
  MARQUEE_AFTER_MS = 3000
  SCROLL_PX_S = 50    # scrolling text moves this fast (~6 letters/s; a 60-char line crosses in ~12 s),
                      #    on the wall clock, so the pace is the same however fast the loop runs
  SHOW_FPS = 20       # a show's frames come this fast (an I2C refresh is ~25 ms, so this is the ceiling)
  SHOW_HOLD_MS = 600  # ...and its last frame lingers this long
  CARD_MS = 4000      # a card (a message from `cards`) stays this long after a show

  def __init__(self, addr=0x3C):
    self.addr = addr
    self.oled = None
    self._retry = Throttle(3000)
    self._was_ok = False
    # The title row. A name that fits (16 chars) sits centered; a longer
    # one scrolls through. With `marquee` set (and tick() called every
    # pass): show the name HOLD_MS, scroll the marquee through, repeat.
    # With `shows` set too (a list of classes with .frames and .draw(o, t),
    # see lib/wormshow.py) the two take turns after each hold: name,
    # marquee, name, a show, name, marquee, name, the next show...
    # `cards`: a function returning a card, a list of cards, or None, asked
    # after every show (or in a show's turn when there are no shows). A
    # card is (title, lines) or (title, lines, ms); it stays ms (default
    # CARD_MS); a list shows one after another. See Messages.
    self.marquee = None
    self.shows = None
    self.cards = None
    self._card = None                 # the card on screen, else None
    self._card_at = 0                 # when it went up
    self._card_ms = self.CARD_MS      # how long this one stays
    self._card_queue = []             # the cards after it
    # icon: "ok" / "burrow" / "none" / None, drawn in the bottom-right corner
    self.icon = None
    self._notice = None               # a card to show at the next chance (notice())
    # boot(steps): a one-off sequence played before the cycle starts; see boot()
    self._boot = None
    self._boot_data = False       # a "data" boot step is up: show() draws the readings
    self._boot_at = 0
    self._boot_ms = 0
    self._lost = False                # a show lost the screen (a write failed): tick() reconnects
    self._show = None                 # the show now playing (an instance), else None
    self._show_t = 0                  # its next frame
    self._show_drawn = 0              # frames drawn so far (fewer than frames when the loop stalled)
    self._show_at = 0                 # when it started
    self._show_idx = 0                # which show plays next (in order, so it is predictable)
    self._show_next = False           # True: the next hold ends with a show, False: the marquee
    self._mq = False                  # True while the marquee text is crossing
    self._mq_for = None               # MOSTLY_DATA: the hold (its start time) the marquee already crossed in
    self._x = None                    # x of whatever is scrolling (None: nothing yet)
    self._hold_at = time.ticks_ms()   # when the current hold began
    self._scroll_at = self._hold_at   # when the current scrolling pass entered from the right
    self._lines, self._bar, self._title = None, None, True
    self._title_seen = False

  @property
  def present(self):
    return self.oled is not None

  def _connect(self):
    try:
      import ssd1306

      o = ssd1306.SSD1306_I2C(128, 64, i2c(), addr=self.addr)
      # Clear display RAM snow and wake charge pump
      o.poweroff()
      time.sleep_ms(50)
      o.poweron()
      time.sleep_ms(50)
      o.fill(0)
      o.show()
      self.oled = o
      if not self._was_ok:
        log("OLED connected.")
      self._was_ok = True
    except Exception:
      self.oled = None

  FONT = 8            # the built-in 8x8 font
  PANEL = 64
  BAR_Y = 58          # the 6 px bar sits on rows 58..63
  RULE_Y = 9          # the title's underline, one blank row under the glyphs

  @staticmethod
  def layout(count, title=True, bar=False):
    """y of each of `count` rows on the 64 px panel.

    Row 0 is the title: it sits at the top with an underline. The rest are
    the readings, stacked up from the bottom edge (or from above the bar)
    at a roomy 11 px pitch, so whatever is left over is air under the
    title. Only when the top reading would run into the underline does the
    pitch tighten, to 10 then 9 px (six readings at 9 px start at y=11, one
    blank row under the rule). title=False: plain rows from the top, no
    rule, for a card like the splash.
    """
    D = Display
    if not title:
      pitch = 11 if count <= 5 else (10 if count == 6 else 9)
      return [idx * pitch for idx in range(count)]
    n = count - 1
    if n <= 0:
      return [0][:count]
    floor = D.BAR_Y if bar else D.PANEL
    for pitch in (11, 10, 9):
      top = floor - D.FONT - (n - 1) * pitch
      if top >= D.RULE_Y + 2:
        break
    return [0] + [top + idx * pitch for idx in range(n)]

  def show(self, lines, bar=None, title=True):
    """Draw text rows plus an optional 0.0-1.0 bar at the bottom.

    See layout() for where they go. With a bar, 5 rows max; else 7.
    """
    if title and not self._title_seen:          # the first titled screen starts the first hold
      self._title_seen, self._hold_at = True, time.ticks_ms()
    self._lines, self._bar, self._title = lines, bar, title
    if not self._show and not self._card and (not self._boot or self._boot_data):   # a show, a card or the boot sequence keeps the screen
      self._draw()

  def interrupt(self):
    """Drop whatever is playing (a show, a card, the power-on sequence) so the
    next show() is on the screen at once: a button was pressed."""
    self._show = None
    self._card = None
    self._card_queue = []
    self._notice = None
    self._boot = None
    self._boot_data = False
    self._mq, self._x = False, None
    self._hold_at = time.ticks_ms()

  def next_show(self):
    """Play the next show now (a button asked for it); the usual schedule
    carries on after it. False when there are no shows."""
    if not self.shows or not self.oled:
      return False
    self.interrupt()
    self._start_show(self.shows[self._show_idx % len(self.shows)], time.ticks_ms())
    self._show_idx += 1
    return True

  def flash(self, title, lines, ms=1500):
    """A short card right now (what a button press just did), then the screen as it was."""
    if self.oled:
      self._put_card((title, lines, ms), time.ticks_ms())

  def notice(self, title, lines, ms=None):
    """Show a card as soon as nothing is playing (now, if the name or the
    marquee is up; after the current show, card or step of the power-on
    sequence otherwise). ms: how long it stays (default CARD_MS)."""
    self._notice = (title, lines, ms)
    if not self._show and not self._card and self._boot is None and self.oled:
      self._pop_notice(time.ticks_ms())

  def _pop_notice(self, now):
    if not self._notice:
      return False
    card, self._notice = self._notice, None
    self._put_card(card, now)
    return True

  def _put_card(self, card, now):
    """Show a card: (title, lines) or (title, lines, ms)."""
    self._card, self._card_at = (card[0], card[1]), now
    self._card_ms = card[2] if len(card) > 2 and card[2] else self.CARD_MS
    log("card: %s | %s" % (card[0], " | ".join(str(t) for t in card[1])))
    self._draw_card()

  def boot(self, steps):
    """Play a one-off sequence, then start the cycle with a fresh hold.
    Each step is one of
      ("hold", ms)                  keep whatever is on the screen
      ("data", ms)                  the readings, live: every show() draws (data before logos)
      ("card", title, lines, ms)    a card like a message's (title "" for none)
      ("show", cls)                 a show, full length
      ("cards", fn)                 fn() -> [(title, lines) or (title, lines, ms)], CARD_MS each
                                    unless it says (the connection card, the teacher's message)
      ("call", fn)                  run fn() and go straight on (the fan's toggle on each screen)
      ("cycle",)                    the end, and straight into what follows a stretch of readings
                                    (a show), not a fresh HOLD_MS of them
    A notice() that comes in while it plays (CONNECTED) goes up between two steps.
    tick() drives it, so the loop keeps running underneath."""
    self._boot, self._first = list(steps), 1
    self._boot_next(time.ticks_ms())
    self._first = 0

  def _boot_next(self, now):
    """Start the next boot step; at the end, the cycle."""
    self._boot_data = False
    if self._boot and not self._first and self._pop_notice(now):
      return                                    # a notice (CONNECTED) between two steps; the next one after it
    while self._boot:
      step = self._boot.pop(0)
      kind = step[0]
      if kind in ("hold", "data"):
        if step[1] > 0:
          self._boot_at, self._boot_ms = now, step[1]
          self._boot_data = kind == "data"
          if self._boot_data and self._lines:
            self._draw()
          return
      elif kind == "card":
        if step[3] > 0:
          self._put_card((step[1], step[2], step[3]), now)
          return
      elif kind == "show":
        self._start_show(step[1], now, self._first)
        return
      elif kind == "cards":
        try:
          cards = list(step[1]() or [])
        except Exception as e:
          log("boot cards:", e)
          cards = []
        if cards:
          self._boot[0:0] = [("card", c[0], c[1], (c[2] if len(c) > 2 and c[2] else self.CARD_MS)) for c in cards]
      elif kind == "call":
        try:
          step[1]()
        except Exception as e:
          log("boot call:", e)
      elif kind == "cycle":
        self._boot = None
        self._hold_at, self._x = now, None
        if not self._pop_notice(now) and not self._after_hold(now) and self._lines:
          self._draw()
        return
    self._boot = None
    self._hold_at, self._x = now, None
    if self._pop_notice(now):
      return
    if self._lines:
      self._draw()

  def tick(self):
    """Call every loop pass: scrolls a long title, runs the marquee and
    plays the shows."""
    if not self.oled and self._lost and self._retry.ready():
      self._connect()                           # a write timed out mid-show (2026-12-16, bin 41 froze on its
      if self.oled:                             # team's name in the power-on sequence): the screen again, and on
        lost, self._lost = self._lost, False
        now = time.ticks_ms()
        if lost == "show":
          self._hold_at, self._x = now, None
          if self._boot is not None:
            self._boot_next(now)                # the step after the lost show
          elif not self._pop_notice(now) and self._lines:
            self._draw()
        elif self._card:
          self._draw_card()                     # a card keeps its time
        elif self._lines:
          self._draw()
    if not self.oled or (self._boot is None and (not self._title or not self._lines)):
      return
    now = time.ticks_ms()
    if self._show:
      self._show_tick(now)
      return
    if self._card:
      if time.ticks_diff(now, self._card_at) >= self._card_ms:
        self._card = None
        if self._boot is not None:
          self._boot_next(now)
        elif self._card_queue:
          self._put_card(self._card_queue.pop(0), now)
        elif not self._pop_notice(now):
          self._hold_at, self._x = now, None
          self._draw()
      return
    if self._boot is not None:                  # a "hold" step
      if time.ticks_diff(now, self._boot_at) >= self._boot_ms:
        self._boot_next(now)
      return
    name = str(self._lines[0])
    long = len(name) * self.FONT > 128
    if (self.MOSTLY_DATA and self.marquee and not self._mq and not long and self._mq_for != self._hold_at
        and time.ticks_diff(now, self._hold_at) >= self.MARQUEE_AFTER_MS):
      self._mq, self._x, self._mq_for = True, None, self._hold_at     # once per hold, over the readings
    if not self._mq and not long:               # a short name holds still
      if time.ticks_diff(now, self._hold_at) < self.HOLD_MS or not self._after_hold(now):
        return
    else:                                       # something is crossing, on the wall clock
      text = self.marquee if self._mq else name
      if self._x is None:                       # a pass begins: enter from the right
        self._x, self._scroll_at = 128, now
      else:
        x = 128 - (time.ticks_diff(now, self._scroll_at) * self.SCROLL_PX_S) // 1000
        if x == self._x:
          return                                # not a pixel further yet
        self._x = x
      if self._x + len(text) * self.FONT <= 0:  # this pass has left the screen
        if self._mq and self.MOSTLY_DATA:
          self._mq = False                      # back to the name; the readings' time keeps running
        elif self._mq:
          self._mq, self._hold_at = False, now  # back to the name
        elif (self.MOSTLY_DATA and self.marquee and self._mq_for != self._hold_at
              and time.ticks_diff(now, self._hold_at) >= self.MARQUEE_AFTER_MS):
          self._mq, self._mq_for = True, self._hold_at   # a long name ("Bin 40: Soil Keepers") has crossed: the marquee's turn
        elif time.ticks_diff(now, self._hold_at) >= self.HOLD_MS:
          self._after_hold(now)                 # the name has had its HOLD_MS
        self._x, self._scroll_at = 128, now
    if not self._show:
      self._draw()

  def _after_hold(self, now):
    """The name has had its HOLD_MS: start what follows it. The marquee
    and the shows take turns; with only one of them set it is always that
    one. False when there is nothing to follow it."""
    turn = self._show_next or not self.marquee or self.MOSTLY_DATA
    if turn and self.shows:
      self._start_show(self.shows[self._show_idx % len(self.shows)], now)
      self._show_idx += 1
      self._show_next = False
      return True
    if turn and self._start_card(now):          # no shows: a card takes the show's turn
      self._show_next = False
      return True
    if self.marquee and not self.MOSTLY_DATA:
      self._mq, self._x, self._scroll_at, self._show_next = True, 128, now, True
      return True
    if self.MOSTLY_DATA:
      self._hold_at = now                       # nothing to play: a fresh stretch of readings (and the marquee again)
    return False

  def _start_show(self, cls, now, first=0):
    s, p, n = cls(), 1000 // self.SHOW_FPS, 0
    try:              # power-on: the moving part plays whole first; a stall after holds a still
      while first and self.oled and n < getattr(s, "intro", 0):
        a = time.ticks_ms()
        self.oled.fill(0); s.draw(self.oled, n); self.oled.show(); n += 1
        time.sleep_ms(max(0, p - time.ticks_diff(time.ticks_ms(), a)))
    except Exception:
      pass
    if n:
      now = time.ticks_ms()
    self._show, self._show_t, self._show_at, self._show_drawn = s, n, time.ticks_add(now, -n * p), n
    self._show_tick(now)

  def _show_tick(self, now):
    """The running show, on the wall clock: frame elapsed // period, so a
    sensor sweep that stalls the loop skips frames rather than slowing the
    show down, and every show takes its frames / SHOW_FPS seconds plus
    SHOW_HOLD_MS on the last frame. Then the name again. paced: waits out a stall."""
    s = self._show
    period = 1000 // getattr(s, "fps", self.SHOW_FPS)               # a kid's video sets its own speed
    elapsed = time.ticks_diff(now, self._show_at)
    if getattr(s, "paced", False) and self._show_t < s.frames and elapsed > (self._show_t + 2) * period:
      self._show_at = time.ticks_add(now, -self._show_t * period)
      elapsed = self._show_t * period
    if elapsed >= (s.frames - 1) * period + getattr(s, "hold_ms", self.SHOW_HOLD_MS):   # and a picture its time
      say("%s: %d of %d frames in %d ms" % (getattr(s, "name", "show"), self._show_drawn, s.frames, elapsed))
      self._show, self._hold_at, self._x = None, now, None
      if self._boot is not None:
        self._boot_next(now)
      elif not self._pop_notice(now) and not self._start_card(now):   # a notice, else a message, after the show
        self._draw()
      return
    t = min(elapsed // period, s.frames - 1)
    if t < self._show_t:
      return
    o = self.oled
    if o is None:                               # no screen: no show to lose
      self._show = None
      return
    try:
      o.fill(0)
      s.draw(o, t)
      o.show()
    except Exception as e:
      log("show lost:", e)
      self._show, self.oled = None, None
      self._lost = "show"                       # tick() brings the screen back and carries on from here
      return
    self._show_t, self._show_drawn = t + 1, self._show_drawn + 1

  def _start_card(self, now):
    if not self.cards or not self.oled:
      return False
    try:
      cards = self.cards()
    except Exception as e:
      log("card:", e)
      return False
    if not cards:
      return False
    if isinstance(cards, tuple):
      cards = [cards]
    cards = [c for c in cards if c]
    if not cards:
      return False
    self._card_queue = cards[1:]
    self._put_card(cards[0], now)
    return True

  def _draw_card(self):
    """A message: its title centered and underlined like the name, its
    lines centered in the space below."""
    title, lines = self._card
    try:
      o = self.oled
      o.fill(0)
      title = str(title)[:16]
      rows = [str(t)[:16] for t in lines[:5]]
      top = 0
      if title:
        w = len(title) * self.FONT
        x = (128 - w) // 2
        o.text(title, x, 0)
        o.hline(x, self.RULE_Y, w, 1)
        top = self.RULE_Y + 2
      pitch = 10
      block = len(rows) * pitch - (pitch - self.FONT)
      y = top + max(0, (self.PANEL - top - block) // 2)
      for text in rows:
        o.text(text, (128 - len(text) * self.FONT) // 2, y)
        y += pitch
      o.show()
    except Exception as e:
      log("OLED lost:", e)
      self.oled, self._lost = None, self._lost or True

  def _draw_icon(self, o):
    """The link, bottom right: a filled dot (Burrow + internet), a hollow
    one (Burrow, no internet), an X (no Burrow). Drawn over whatever is
    there (the last character of a full-width bottom row, or the bar)."""
    k = self.icon
    if not k:
      return
    o.fill_rect(120, 56, 8, 8, 0)
    if k == "ok":
      o.ellipse(124, 60, 3, 3, 1, True)
    elif k == "burrow":
      o.ellipse(124, 60, 3, 3, 1)
    else:
      o.line(121, 57, 127, 63, 1)
      o.line(127, 57, 121, 63, 1)

  def _draw(self):
    if not self.oled and self._retry.ready():
      self._connect()
    if not self.oled:
      return
    lines, bar, title = self._lines, self._bar, self._title
    try:
      o = self.oled
      o.fill(0)
      rows = [str(t)[:16] for t in (lines[:5] if bar is not None else lines[:7])]
      for text, y in zip(rows, self.layout(len(rows), title, bar is not None)):
        if y == 0 and title and len(rows) > 1:
          continue                              # the title row is drawn below
        o.text(text, 0, y)
      if title and len(rows) > 1:
        text = self.marquee if self._mq else str(lines[0])
        w = len(text) * self.FONT
        if not self._mq and w <= 128:           # a name that fits: centered, held still
          x = (128 - w) // 2
        else:                                   # scrolling: tick() moves it
          x = 0 if self._x is None else self._x
        o.text(text, x, 0)                      # framebuf clips what is off-screen
        o.hline(max(0, x), self.RULE_Y, min(128, x + w) - max(0, x), 1)
      if bar is not None:
        width = int(min(1.0, max(0.0, bar)) * 128)
        o.rect(0, 58, 128, 6, 1)
        o.fill_rect(0, 58, width, 6, 1)
      if title and len(rows) > 1:
        self._draw_icon(o)
      o.show()
    except Exception as e:
      log("OLED lost:", e)
      self.oled, self._lost = None, self._lost or True


class Sensor:
  """Hot-pluggable sensor wrapper.

  connect() must return a device object (raise if the part is absent).
  read(dev) must return a dict of values (raise if the part vanished).
  poll() keeps .data fresh and never raises; .ok says if the part is alive.
  """

  def __init__(self, name, connect, read, retry_ms=2000):
    self.name = name
    self._connect = connect
    self._read = read
    self.dev = None
    self.data = None
    self._retry = Throttle(retry_ms)

  @property
  def ok(self):
    return self.dev is not None

  def poll(self):
    if self.dev is None:
      if not self._retry.ready():
        return self.data
      try:
        self.dev = self._connect()
      except Exception:
        self.dev = None
        return self.data
      try:
        self.data = self._read(self.dev)
        log(self.name, "connected. First reading:", self.data)
      except Exception:
        self.data = None
      return self.data
    try:
      self.data = self._read(self.dev)
    except Exception as e:
      log(self.name, "lost:", e)
      self.dev = None
      self.data = None
    return self.data


def probe_scan(ds, most=16):
  """The DS18B20s on a 1-Wire bus, like ds.scan(), but never slow. With no probe and no pull-up
  the pin floats, and the stock search walks 256 phantom devices (4.8 s each time, the screen
  frozen meanwhile). Here the search stops at the first answer whose checksum is wrong."""
  ow = ds.ow
  roms, rom, diff = [], False, 65
  for _ in range(most):
    rom, diff = ow._search_rom(rom, diff)
    if not rom or ow.crc8(rom):
      break
    if rom[0] in (0x10, 0x22, 0x28):
      roms.append(rom)
    if diff == 0:
      break
  return roms


class Placements:
  """Labels + positions for probes, persisted on the board.

  Any probe with a stable id can be placed: a DS18B20's ROM serial
  (burned in at the factory, survives rewiring), an ADS1115 channel
  ("A0"), whatever. The file (default placements.json) maps
  id -> {"label": str, "pos": [x, y, z] or None} and can be edited
  from a dashboard (see handle()) or by hand in the Viper file panel,
  so a sticky label on the wire stays in sync either way.
  """

  def __init__(self, path="placements.json"):
    self.path = path
    try:
      with open(path) as f:
        self.data = json.load(f)
    except Exception:
      self.data = {}

  def get(self, pid):
    ent = self.data.get(pid, {})
    return ent.get("label") or pid[-4:], ent.get("pos")

  def save(self):
    try:
      with open(self.path, "w") as f:
        json.dump(self.data, f)
    except Exception as e:
      log("placements save failed:", e)

  def handle(self, req):
    """Route handler for /place?id=X&label=Y&x=0&y=1&z=2 (label and
    position each optional; empty x clears the position)."""
    pid = query_str(req, "id")
    if not pid:
      return {"error": "no id"}
    ent = self.data.get(pid, {})
    label = query_str(req, "label")
    if label is not None:
      ent["label"] = label
    xs = query_str(req, "x")
    if xs is not None:
      try:
        ent["pos"] = [float(query_str(req, a, "0") or 0) for a in "xyz"]
      except ValueError:
        ent["pos"] = None
      if xs == "":
        ent["pos"] = None
    self.data[pid] = ent
    self.save()
    log("placed", pid, "->", ent)
    return {"ok": True, "id": pid, "ent": ent}


class Calibration:
  """Per-sensor linear calibration, persisted on the board (cal.json).

  value = raw * scale + offset, applied AT THE SOURCE so the OLED, the
  JSON, and every dashboard agree. Keyed by the same permanent ids as
  Placements. Two-point (ice slurry = 0, boiling = 100) or one-point
  (offset to a known-true value), and resettable. The file is read at
  boot; no file = no correction.
  """

  def __init__(self, path="cal.json"):
    self.path = path
    try:
      with open(path) as f:
        self.data = json.load(f)
    except Exception:
      self.data = {}

  def apply(self, pid, raw, digits=2):
    if raw is None:
      return None
    ent = self.data.get(pid)
    if not ent:
      return raw
    return round(raw * ent.get("scale", 1.0) + ent.get("offset", 0.0), digits)

  def save(self):
    try:
      with open(self.path, "w") as f:
        json.dump(self.data, f)
    except Exception as e:
      log("cal save failed:", e)

  def handle(self, req):
    """Route handler. /cal?id=X&reset=1 clears. Two-point:
    /cal?id=X&raw1=..&act1=..&raw2=..&act2=..  One-point offset:
    /cal?id=X&raw1=<reading>&act1=<true value>."""
    pid = query_str(req, "id")
    if not pid:
      return {"error": "no id"}
    if query_str(req, "reset") is not None:
      self.data.pop(pid, None)
      self.save()
      log("cal reset", pid)
      return {"ok": True, "id": pid, "cal": None}
    try:
      r1 = float(query_str(req, "raw1"))
      a1 = float(query_str(req, "act1"))
    except (TypeError, ValueError):
      return {"error": "need raw1 and act1"}
    r2s = query_str(req, "raw2")
    a2s = query_str(req, "act2")
    if r2s and a2s:
      try:
        r2 = float(r2s)
        a2 = float(a2s)
      except ValueError:
        return {"error": "bad raw2/act2"}
      if r2 == r1:
        return {"error": "two points need different raw readings"}
      scale = (a2 - a1) / (r2 - r1)
      offset = a1 - scale * r1
    else:
      scale = 1.0
      offset = a1 - r1
    self.data[pid] = {"scale": round(scale, 6), "offset": round(offset, 4)}
    self.save()
    log("cal", pid, "->", self.data[pid])
    return {"ok": True, "id": pid, "cal": self.data[pid]}


# ---------------------------------------------------------------------
# Web app + board identity.
# ---------------------------------------------------------------------
NAME_FILE = "name.txt"

HEADER_HTML = b"HTTP/1.0 200 OK\r\nContent-Type: text/html\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
HEADER_JSON = b"HTTP/1.0 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
HEADER_403 = HEADER_JSON.replace(b"200 OK", b"403 Forbidden")

_CTYPES = {"js": "application/javascript", "css": "text/css", "html": "text/html",
           "svg": "image/svg+xml", "json": "application/json", "txt": "text/plain"}


def _req_path(req):
  """Pull the path out of a raw 'GET /path HTTP/1.0' request."""
  try:
    text = req.decode() if isinstance(req, bytes) else req
    parts = text.split(" ", 2)
    return parts[1] if len(parts) > 1 else None
  except Exception:
    return None


def _static_header(name):
  ext = name.rsplit(".", 1)[-1] if "." in name else ""
  ct = _CTYPES.get(ext, "application/octet-stream")
  return ("HTTP/1.0 200 OK\r\nContent-Type: " + ct
          + "\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n").encode()


# Called over and over while the board waits on Wi-Fi at power-on (the join can take 15 s or more),
# so the screen's power-on sequence keeps playing instead of freezing on its first card.
IDLE = None


def idle_ms(ms):
  """Wait ms, feeding the watchdog and running IDLE every ~20 ms."""
  start = time.ticks_ms()
  while True:
    left = ms - time.ticks_diff(time.ticks_ms(), start)
    if left <= 0:
      return
    if IDLE:
      try:
        IDLE()
      except Exception as e:
        log("idle:", e)
    feed()
    time.sleep_ms(min(20, left))


def _fresh_station(sta):
  """Before a join: the station off and on, so the join asks the network it lands on for an
  address (as at power-on). The fixed <subnet>.<bin> set on one network otherwise outlives a soft
  reset and every rejoin: 2026-12-09 bin 36, 192.168.80.36, restarted onto the 192.168.81 network
  and kept .80.36, where no Burrow answers, for minutes, until a rejoin landed on the 80 one again."""
  try:
    sta.active(False)
    time.sleep_ms(100)
    sta.active(True)
  except Exception:
    pass


def _try_join(sta, ssid, password, attempts=2, wait_s=12, bssid=None):
  """Try to join one network a couple of times. Returns True on success.
  Two tries because a single attempt at weak signal is a coin flip."""
  for _ in range(attempts):
    try:
      if bssid:
        sta.connect(ssid, password, bssid=bssid)
      else:
        sta.connect(ssid, password)
      for _ in range(wait_s * 2):
        if sta.isconnected():
          return True
        idle_ms(500)
    except Exception:
      pass
    if sta.isconnected():
      return True
    try:
      sta.disconnect()
    except Exception:
      pass
    idle_ms(1000)
  return sta.isconnected()


def status(light, slots, display, app):
  """Drive the truth light for a web station. Normally POST codes for the
  parts (slots). But if the OLED is MISSING, the light instead blinks the
  board's locator number (IP octet, or AP number) so you can still reach
  the web interface. Sensors do not matter if you can't find the page."""
  if display.present:
    light.set_slots(slots)
  else:
    light.set_number(app.locate())


def board_uid():
  """The board's PERMANENT, globally-unique id: the factory-burned flash
  serial (16 hex chars). Same every boot, survives a re-flash and a
  wiped filesystem. This is the identity to TRUST when it must be
  unique. It is long, so it is not what you read off the screen."""
  return "".join("%02x" % b for b in unique_id())


def board_num():
  """A SHORT, stable number (0-999) derived from the permanent uid: the
  friendly tag you read off the OLED and type into a rescue-hotspot
  name. Same forever (survives re-flash). Not guaranteed unique in a
  big room (a collision or two among 50 boards is possible); when it
  matters, board_uid() is the unique id and name.txt lets you rename."""
  return int(board_uid()[-6:], 16) % 1000


def station_name():
  """A short, STABLE, human-friendly name for this board.

  Default: 'PicoLab' + board_num(), e.g. 'PicoLab742'. Same forever, no
  file needed. To give a board a real name, write it into name.txt on
  the board (Viper file panel): 'Bin-P3-4' becomes its name everywhere."""
  try:
    with open(NAME_FILE) as f:
      custom = f.read().strip()
      if custom:
        return custom
  except Exception:
    pass
  return "PicoLab" + str(board_num())


RENAME_CONFIRM_S = 180     # a proposed rename waits this long for its new PIN
RENAME_TRIES = 3           # wrong confirmations before the rename is cancelled


class RenameGate:
  """The two-step rename: propose(name, new_pin, now) -> the reply with the
  new PIN; confirm(name, typed, now) -> {"ok", "renamed"} only if the typed
  PIN is the proposed one, in time, for the same name. Kept apart from the
  web server so it can be tested on its own."""

  def __init__(self):
    self.pending = None      # [name, new_pin, deadline, wrong_tries]

  def propose(self, name, new_pin, now):
    self.pending = [name, new_pin, now + RENAME_CONFIRM_S, 0]
    return {"ok": True, "pending": True, "name": name, "new_pin": new_pin, "confirm_s": RENAME_CONFIRM_S}

  def confirm(self, name, typed, now):
    p = self.pending
    if not p or p[0] != name or now > p[2]:
      self.pending = None
      return {"error": "no rename waiting: start again", "cancelled": True}
    if str(typed).strip() != p[1]:
      p[3] += 1
      if p[3] >= RENAME_TRIES:
        self.pending = None
        return {"error": "confirm", "cancelled": True}
      return {"error": "confirm", "tries_left": RENAME_TRIES - p[3]}
    self.pending = None
    return {"ok": True, "renamed": True, "name": name, "new_pin": p[1], "restart_s": 2}


def pin_for(name, ip):
  """The board's PIN, from what is written on its screen: its name and
  the address you browse to. Two numbers glued together: the 2nd letter
  of the name as a number (a=1 ... z=26) plus the FIRST digit of the
  address's last octet, then the 2nd-to-last letter plus the LAST digit.
  'The Wrigglers' at 192.168.4.16: h=8 + 1 = 9, r=18 + 6 = 24 -> '924'.
  Letters only count (spaces, digits, punctuation are skipped); a one-
  letter name uses that letter twice. Guessable by someone who reads the
  rule, which is the point: a low wall that rewards effort."""
  letters = [c for c in name.lower() if "a" <= c <= "z"] or ["a"]
  second = letters[1] if len(letters) > 1 else letters[0]
  penult = letters[-2] if len(letters) > 1 else letters[0]
  octet = str(ip).rsplit(".", 1)[-1]
  digits = [int(c) for c in octet if c.isdigit()] or [0]
  return "%d%d" % (ord(second) - 96 + digits[0], ord(penult) - 96 + digits[-1])


PIN_MAX_FAILS = 5          # wrong PINs in a row before...
PIN_LOCK_S = 60            # ...every PIN-gated request is refused for this long


MSG_FILE = "msg.json"
WHO_FILE = "who.json"      # device id -> {name, at, via}: who is behind each phone/laptop that touched the slots
MSG_LOG = "msglog.txt"     # the last MSG_LOG_KEEP changes: ts, door, name, slot, what, title
MSG_LOG_KEEP = 60
TEACHER_SLOT = 3       # slots 4-5 (index 3, 4) are the teacher's
MSG_SLOTS = 5          # 1-3 the team's, 4-5 the teacher's (the website enforces who; the PIN opens all)
MSG_TEAM_SLOTS = 3
MSG_NAME_MAX = 32
MSG_LINES = 5
MSG_WIDTH = 16         # the 8 px font: 16 characters across the screen


def _msg_text(s):
  """A message field: printable ASCII (what the font has), trimmed to the screen."""
  return "".join(c for c in str(s or "") if 32 <= ord(c) < 127).strip()[:MSG_WIDTH]


def _short_name(s):
  """The name a device is recorded under: first name and last initial only ("Ada Lovelace" ->
  "Ada L."), so a board never holds a student's full name."""
  w = _msg_text(s).split()
  if not w:
    return ""
  if len(w) == 1:
    return w[0]
  return w[0] + " " + w[-1][0].upper() + "."


class Messages:
  """Message slots for the screen (three for the team, two for the
  teacher), set from the dashboard, kept in msg.json. A slot has a title
  and up to 5 lines (16 characters each), and optionally a start and/or
  end time (unix seconds) or a number of showings (0 or absent: forever).
  The Display shows one after each worm show, taking the live slots in
  turn (display.cards = messages.next); a slot flagged `boot` shows in
  the power-on sequence instead (boot_cards()).

  /msg is PIN-gated like every change (so is reading it: the page asks
  once). /msg -> the slots and the board's clock; /msg?slot=1&title=..
  &l1=..&l5=..&start=..&end=..&count=..&now=.. sets slot 1;
  /msg?slot=1&clear=1 empties it. `now` is the phone's clock: a board no
  Burrow has told the time takes it, so dated messages work on the hotspot.

  Who: every call carries me=<device id> (a random id the browser keeps).
  The first name a device sends (&name=) is recorded against it and
  cannot be changed from that device again; only a call with the teacher
  PIN (&tpin=, bin.json "teacher_pin") renames it. No name, no changes:
  the page makes a kid set it before the editor opens, saying it will be
  logged. Each slot keeps who set it and through which door (by, via, at),
  and msglog.txt keeps the last changes. The website's door comes with
  its own login name (apply(): by, via "web").
  """

  def __init__(self, app=None, path=MSG_FILE, teacher_pin=None):
    self.app = app
    self.path = path
    self.teacher_pin = str(teacher_pin) if teacher_pin else None
    self.slots = [None] * MSG_SLOTS
    self.acks = {}                    # slot -> the last seq applied from the web (negative: refused)
    self.who = {}                     # device id -> {"name", "at", "via"}
    self.rev = 0                      # bumps on every change to the slots; the website compares it
    self._sent_rev = -1               # the rev the last accepted push carried the slots at
    self._push_rev = -1               # the rev the push in flight carries
    self._rot = 0
    try:
      with open(path) as f:
        data = json.load(f)
      if isinstance(data, dict):
        self.acks = data.get("acks") or {}
        self.rev = int(data.get("rev") or 0)
        data = data.get("slots") or []
      for i in range(min(MSG_SLOTS, len(data))):
        self.slots[i] = data[i] or None
    except Exception:
      pass
    try:
      with open(WHO_FILE) as f:
        self.who = json.load(f) or {}
    except Exception:
      pass
    # names saved before the first-name-and-initial rule are cut down the same way
    cut = False
    for w in self.who.values():
      if isinstance(w, dict) and w.get("name") and _short_name(w["name"]) != w["name"]:
        w["name"] = _short_name(w["name"])
        cut = True
    if cut:
      self._save_who()

  def _save_who(self):
    try:
      with open(WHO_FILE, "w") as f:
        json.dump(self.who, f)
    except Exception as e:
      log("who save failed:", e)

  def _log(self, via, by, slot, what, title=""):
    """Append a line to msglog.txt and keep it short."""
    ts, _ = self._now()
    line = "%d\t%s\t%s\t%s\t%s\t%s\n" % (int(ts), via, by, slot, what, title)
    try:
      try:
        with open(MSG_LOG) as f:
          lines = f.read().split("\n")
      except OSError:
        lines = []
      lines = [x for x in lines if x][-(MSG_LOG_KEEP - 1):]
      with open(MSG_LOG, "w") as f:
        f.write("\n".join(lines) + ("\n" if lines else "") + line)
    except Exception as e:
      log("msglog:", e)

  def changes(self, n=20):
    """The last n changes, newest first, as dicts."""
    out = []
    try:
      with open(MSG_LOG) as f:
        lines = [x for x in f.read().split("\n") if x]
    except OSError:
      return out
    for x in lines[-n:]:
      p = x.split("\t")
      if len(p) >= 5:
        out.append({"ts": int(p[0]), "via": p[1], "by": p[2], "slot": p[3], "what": p[4], "title": p[5] if len(p) > 5 else ""})
    out.reverse()
    return out

  def save(self, changed=True):
    """Write the file; a change to the slots bumps the revision."""
    if changed:
      self.rev += 1
    try:
      with open(self.path, "w") as f:
        json.dump({"slots": self.slots, "acks": self.acks, "rev": self.rev}, f)
    except Exception as e:
      log("messages save failed:", e)

  # ---- from the website, through a Burrow ------------------------------
  def on_reply(self, reply):
    """Hook for WebApp.on_reply: the push was accepted (the slots it
    carried are known upstream now), and the reply may carry messages."""
    self._sent_rev = self._push_rev
    items = reply.get("messages") if isinstance(reply, dict) else None
    if items:
      self.apply(items)

  def push_fields(self):
    """Hook for WebApp.push_extra. Every push carries the revision and the
    acks (msg_seq: {slot: seq}, negative = refused); the slots themselves
    ride along only when the revision changed since the last accepted
    push (and on the first push after a boot), so the website shows what
    is really on the board without the archive filling with messages."""
    d = {"msg_rev": self.rev}
    if self.acks:
      d["msg_seq"] = dict(self.acks)
    if self.rev != self._sent_rev:
      d["msgs"] = self.slots
      self._push_rev = self.rev
    return d

  def apply(self, items):
    """Messages set on the website: each {slot, seq, pin, clear} or {slot,
    seq, pin, title, lines, start, end, count}. The PIN must be this
    board's (the web form asks for it, like the page does); a seq already
    answered is skipped, so a resend is harmless. True if anything changed."""
    changed = False
    for it in items or []:
      try:
        slot, seq = int(it.get("slot")), int(it.get("seq"))
      except (TypeError, ValueError, AttributeError):
        continue
      if not 1 <= slot <= MSG_SLOTS or seq <= 0:
        continue
      key = str(slot)
      if self.acks.get(key) in (seq, -seq):
        continue
      if not self.app or str(it.get("pin", "")) != self.app.pin():
        self.acks[key] = -seq
        log("message %d from the web refused: wrong PIN" % slot)
        changed = True
        continue
      by = _msg_text(it.get("by"))[:MSG_NAME_MAX] or "the website"
      if it.get("clear"):
        self.slots[slot - 1] = None
        self._log("web", by, slot, "cleared")
        log("message %d cleared from the web by %s" % (slot, by))
      else:
        title = _msg_text(it.get("title"))
        lines = [_msg_text(t) for t in list(it.get("lines") or [])[:MSG_LINES]]
        while lines and not lines[-1]:
          lines.pop()
        if not title and not any(lines):
          self.slots[slot - 1] = None
        else:
          new = {"title": title, "lines": lines, "shown": 0}
          for k in ("start", "end", "count"):
            try:
              v = int(it.get(k) or 0)
            except (TypeError, ValueError):
              v = 0
            if v > 0:
              new[k] = v
          if it.get("boot"):
            new["boot"] = True
          ts, _ = self._now()
          new["by"], new["via"], new["at"] = by, "web", int(ts)
          self.slots[slot - 1] = new
          self._log("web", by, slot, "set", title or lines[0])
          log("message %d set from the web by %s: %s" % (slot, by, title or lines[0]))
      self.acks[key] = seq
      changed = True
    if changed:
      self.save()
    return changed

  def _now(self):
    return self.app.wall() if self.app else (0, "none")

  def active(self, i):
    """Is slot i due now? (Dated slots need a clock: none until a Burrow
    or a phone has set one.)"""
    s = self.slots[i]
    if not s or not (s.get("title") or any(s.get("lines") or [])):
      return False
    if s.get("count") and s.get("shown", 0) >= s["count"]:
      return False
    if s.get("start") or s.get("end"):
      ts, clk = self._now()
      if clk == "none":
        return False
      if s.get("start") and ts < s["start"]:
        return False
      if s.get("end") and ts > s["end"]:
        return False
    return True

  def next(self):
    """The next message due, as (title, lines), counted as shown; None if none."""
    for k in range(MSG_SLOTS):
      i = (self._rot + k) % MSG_SLOTS
      if self.active(i) and not self.slots[i].get("boot"):
        self._rot = i + 1
        return self._shown(i)
    return None

  def _shown(self, i):
    s = self.slots[i]
    s["shown"] = s.get("shown", 0) + 1
    if s.get("count"):                          # a counted slot keeps its count across a reboot
      self.save(changed=False)
    return s.get("title", ""), list(s.get("lines") or [])

  def teacher_cards(self):
    """The power-on sequence's message: the teacher's newest live slot (4-5), then any other
    slot flagged for power-on; each counted as shown."""
    t = [i for i in range(TEACHER_SLOT, MSG_SLOTS) if self.active(i)]
    t.sort(key=lambda i: -(self.slots[i].get("at") or 0))
    pick = t[:1] + [i for i in range(MSG_SLOTS) if i not in t[:1] and self.active(i) and self.slots[i].get("boot")]
    return [self._shown(i) for i in pick]

  def boot_cards(self):
    """The live slots flagged for the power-on sequence, each counted as shown."""
    return [self._shown(i) for i in range(MSG_SLOTS) if self.active(i) and self.slots[i].get("boot")]

  def status(self, me=None):
    ts, clk = self._now()
    d = {"slots": self.slots, "active": [self.active(i) for i in range(MSG_SLOTS)], "now": int(ts), "clk": clk,
         "rev": self.rev, "changes": self.changes(10), "teacher_pin": bool(self.teacher_pin)}
    if me:
      w = self.who.get(me)
      d["me"] = w["name"] if w else None
    return d

  def handle(self, req):
    """Route handler, see the class note."""
    hint = query_int(req, "now")
    if hint and self.app and hasattr(self.app, "clock_hint"):
      self.app.clock_hint(hint)
    via = "bluetooth" if b"X-Via: ble" in req else "wifi"
    me = (query_str(req, "me") or "").strip()[:48]
    name = _short_name(query_str(req, "name"))[:MSG_NAME_MAX] if query_str(req, "name") is not None else None
    if me and name is not None:
      tpin = query_str(req, "tpin")
      have = self.who.get(me)
      if have and have.get("name") != name and name:
        if not (self.teacher_pin and tpin == self.teacher_pin):
          return {"error": "this device's name is set; a teacher can change it", "me": have["name"]}
        self._log(via, have["name"], "-", "renamed by a teacher to " + name)
      if name and (not have or have.get("name") != name):
        ts, _ = self._now()
        self.who[me] = {"name": name, "at": int(ts), "via": via}
        self._save_who()
        if not have:
          self._log(via, name, "-", "set their name")
    slot = query_int(req, "slot")
    if slot is None:
      return self.status(me)
    if not 1 <= slot <= MSG_SLOTS:
      return {"error": "slot 1-%d" % MSG_SLOTS}
    who = self.who.get(me) if me else None
    if not who:
      return {"error": "set your name first", "me": None}
    by = who["name"]
    i = slot - 1
    if query_str(req, "clear") is not None:
      self.slots[i] = None
      self.save()
      self._log(via, by, slot, "cleared")
      log("message %d cleared by %s (%s)" % (slot, by, via))
      return self.status(me)
    title = _msg_text(query_str(req, "title"))
    lines = [_msg_text(query_str(req, "l%d" % n)) for n in range(1, MSG_LINES + 1)]
    while lines and not lines[-1]:
      lines.pop()
    if not title and not any(lines):
      return {"error": "an empty message"}
    s = {"title": title, "lines": lines, "shown": 0}
    for key in ("start", "end", "count"):
      v = query_int(req, key)
      if v:
        s[key] = v
    if query_int(req, "boot"):
      s["boot"] = True
    ts, _ = self._now()
    s["by"], s["via"], s["at"] = by, via, int(ts)
    self.slots[i] = s
    self.save()
    self._log(via, by, slot, "set", title or lines[0])
    log("message %d set by %s (%s): %s" % (slot, by, via, title or lines[0]))
    return self.status(me)


def query_str(req, key, default=None):
  """Pull ?key=some%20text out of a raw request, urldecoded. Matches the
  whole key only (?key= or &key=), so 'label' never matches 'xlabel'."""
  try:
    text = req.decode() if isinstance(req, bytes) else req
    idx = -1
    for lead in ("?", "&"):
      try:
        idx = text.index(lead + key + "=")
        break
      except ValueError:
        pass
    if idx < 0:
      return default
    start = idx + len(key) + 2
    end = start
    while end < len(text) and text[end] not in "& \r\n":
      end += 1
    raw = text[start:end].replace("+", " ")
    out = ""
    i = 0
    while i < len(raw):
      if raw[i] == "%" and i + 2 < len(raw) + 1:
        try:
          out += chr(int(raw[i + 1:i + 3], 16))
          i += 3
          continue
        except ValueError:
          pass
      out += raw[i]
      i += 1
    return out
  except Exception:
    return default


def query_int(req, key, default=None):
  """Pull ?key=123 out of a raw request. Returns default on any trouble."""
  try:
    marker = key + "="
    text = req.decode() if isinstance(req, bytes) else req
    start = text.index(marker) + len(marker)
    end = start
    while end < len(text) and (text[end].isdigit() or text[end] == "-"):
      end += 1
    return int(text[start:end])
  except Exception:
    return default



# ---------------------------------------------------------------------
# Fleet plumbing: identity file, the push loop, and the RAM history ring.
# All opt-in through files on the board; demos without them behave as before.
# ---------------------------------------------------------------------
BIN_FILE = "bin.json"      # {"team": "Dirt Vader", "period": 3, "bin": 7, "room": 1}
# The bin number IS the board's address: 192.168.4.<bin> on its own hotspot
# and <tunnel subnet>.<bin> (static, not a DHCP lease) on the classroom
# network, so the number on the lid, the screen, the PIN and the URL agree.
# Numbers a bin cannot have: 1 (the router), 10 (the Burrow), 16-23 (the
# hotspot hands those to phones), 100+ (the Tunnels' DHCP pool).
AP_NET = "192.168.4."


def valid_octet(n):
  try:
    n = int(n)
  except (TypeError, ValueError):
    return False
  return 2 <= n <= 99 and n != 10 and not 16 <= n <= 23


def ident_card(card, ident):
  """The team card after the website's class lists had their say, or None when
  nothing changes. `ident` rides on the Burrow's reply to a push: {"team",
  "period", "teacher", "group", "tbin"}, set on the website's Classes page
  (tbin is the number the teacher gave the bin; "bin" stays the number written
  on this board). Only those five are taken: the board's number (its address), room, edges and teacher
  PIN are the flash script's, and the hotspot name and PIN (name.txt) stay."""
  if not isinstance(ident, dict):
    return None
  new = dict(card or {})
  for k, kind, most in (("team", str, 32), ("teacher", str, 24), ("period", int, 12), ("group", int, 40), ("tbin", int, 9999)):
    v = ident.get(k)
    if kind is str:
      if not isinstance(v, str) or not v.strip():
        continue
      v = " ".join(v.split())[:most]
    else:
      if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= most:
        continue
    new[k] = v
  return None if new == (card or {}) else new

PORT = 80                  # web port (tests override)
PUSH_EVERY_S = 60          # how often a joined station POSTs /ingest to its Burrow
PUSH_TIMEOUT_S = 3         # per attempt; the loop stalls at most this long
AP_AFTER_LOST_S = 60       # open our own hotspot this long after losing the network
RESCAN_EVERY_S = 120       # while on the hotspot: look for the ladder networks this often
DEAD_NET_S = 300           # joined, but no Burrow has accepted a push this long: leave and rejoin elsewhere
DEAD_NET_FRESH_S = 90      # ...this long when none ever has since power-on (a restart that landed on a bad AP)
AP_FILE = "ap.txt"         # the access point that last carried our pushes: a restart goes back to it
AP_KEEP_DB = 15            # ...unless it is this much weaker than the strongest one with the name
BAD_AP_S = 1800            # an access point we left that way is avoided this long
JOIN_STAGGER_S = 10        # the first join after power-on waits a random 0..this many seconds
AP_HOLD_MAX_S = 600        # ...unless a phone is on the hotspot: then wait up to this long
# NOTE: the Pico W cannot run the hotspot and the station at the same time
# (MicroPython's rp2 port does not route between two active interfaces), so
# the board ALTERNATES: hotspot while lost, a ~15 s switch to station mode
# every RESCAN_EVERY_S to look for the ladder, back to the hotspot if nothing.
# The flash buffer: every push the Burrows did not get, kept on the board
# until one does. A month with every Burrow dark is the design case (spring
# break): at one record a minute and ~12 bytes a record that is ~500 KB.
BUF_DIR = "buf"
BUF_MAX_BYTES = 1500000    # then the oldest file is thinned 4x, again, then dropped
BUF_FILE_RECORDS = 720     # a new file every 12 h of records (or when the field set changes)
BUF_BATCH = 60             # rows per /ingest/batch POST...
BUF_BATCHES_PER_TICK = 8   # ...and POSTs per push tick while catching up (~8 h of rows a minute)
BUF_SCALE = 10             # values are stored as tenths
CLOCK_FILE = "clock.txt"   # the last unix time a Burrow told us, saved every 10 min
BOOT_FILE = "boot.txt"     # boot counter: records say which boot's clock they were stamped by
HIST_STEP_S = 300          # history ring: one sample every 5 min...
HIST_SLOTS = 288           # ...for 24 hours
HIST_MAX_METRICS = 24
HIST_SKIP = ("big", "small", "relay", "probes", "probe_count", "up", "buffered")


def _flatten_numeric(d, out):
  """Numeric top-level fields of a /data dict, lists of numbers as name_i.
  Booleans, strings, dicts and the actuator fields are skipped."""
  for k in d:
    if k in HIST_SKIP:
      continue
    v = d[k]
    if isinstance(v, bool):
      continue
    if isinstance(v, (int, float)):
      out[k] = v
    elif isinstance(v, list):
      for i in range(len(v)):
        x = v[i]
        if isinstance(x, (int, float)) and not isinstance(x, bool):
          out["%s_%d" % (k, i)] = x
  return out


# ---- varint / zigzag helpers for the buffer records -----------------
def _vw(out, n):
  while n >= 0x80:
    out.append((n & 0x7F) | 0x80)
    n >>= 7
  out.append(n)


def _vr(buf, i):
  n, shift = 0, 0
  while True:
    b = buf[i]
    i += 1
    n |= (b & 0x7F) << shift
    if not b & 0x80:
      return n, i
    shift += 7


def _zz(n):
  return n * 2 if n >= 0 else -n * 2 - 1


def _unzz(u):
  return (u >> 1) if not (u & 1) else -((u + 1) >> 1)


def _fixed(v):
  return int(round(v * BUF_SCALE))


def _unfixed(n):
  return n // BUF_SCALE if n % BUF_SCALE == 0 else n / BUF_SCALE


class Buffer:
  """Pushes the Burrows did not get, packed on flash until one does.

  One file at a time is open for appending; a file holds up to
  BUF_FILE_RECORDS records with one field set (a JSON header line names
  the fields, the boot, and the scale). A record is: varint(seconds since
  the previous record), a flags byte (bit 0 = the clock was an estimate,
  bit 1 = no clock at all), varint(presence bitmask), then one zigzag
  varint per present field holding the change since that field's last
  stored value. Steady readings cost a byte a field; a whole record of a
  lean bin is about 12 bytes.

  Sending: batch() hands the oldest rows (from the cursor), ack() moves
  the cursor (persisted, so a reboot mid-file resends at most one
  batch) and deletes a file once every row of it was accepted.

  Eviction: over max_bytes the oldest file is rewritten keeping every
  4th record; a file thinned to 1-in-64 (hourly) is deleted instead.
  """

  def __init__(self, path=BUF_DIR, max_bytes=BUF_MAX_BYTES):
    self.path = path
    self.max_bytes = max_bytes
    self._cur = None          # [name, fields, last_ts, last_vals(list), n]
    try:
      os.mkdir(path)
    except OSError:
      pass
    self.counts = self._read_json("index.json") or {}
    self.cursor = self._read_json("cursor.json")   # {"file": name, "i": n}
    self.files = sorted(f for f in os.listdir(path) if f.endswith(".rec"))
    self.size = 0
    for f in self.files:
      self.size += self._size_of(f)
      if f not in self.counts or f == self.files[-1]:
        self.counts[f] = sum(1 for _ in self.records(f))   # the file open at the last boot
    for f in list(self.counts):
      if f not in self.files:
        del self.counts[f]
    self.seq = (int(self.files[-1][:8]) + 1) if self.files else 1
    if self.cursor and self.cursor.get("file") not in self.files:
      self.cursor = None

  # ---- small files ---------------------------------------------------
  def _p(self, name):
    return self.path + "/" + name

  def _size_of(self, name):
    try:
      return os.stat(self._p(name))[6]
    except OSError:
      return 0

  def _read_json(self, name):
    try:
      with open(self._p(name)) as f:
        return json.load(f)
    except Exception:
      return None

  def _write_json(self, name, obj):
    try:
      with open(self._p(name), "w") as f:
        json.dump(obj, f)
    except OSError as e:
      log("buffer: write", name, "failed:", e)

  def total(self):
    return sum(self.counts.values())

  def pending(self):
    """Rows not yet acknowledged."""
    n = self.total()
    if self.cursor:
      n -= self.cursor.get("i", 0)
    return n

  # ---- writing -------------------------------------------------------
  def _rotate(self, fields, boot, thin=1):
    name = "%08d.rec" % self.seq
    self.seq += 1
    head = json.dumps({"v": 1, "boot": boot, "fields": fields, "scale": BUF_SCALE, "thin": thin}) + "\n"
    with open(self._p(name), "w") as f:
      f.write(head)
    self.files.append(name)
    self.counts[name] = 0
    self.size += len(head)
    self._cur = [name, fields, 0, [0] * len(fields), 0]
    self._write_json("index.json", self.counts)
    return name

  @staticmethod
  def _encode(fields, last_ts, last_vals, ts, clk, vals):
    rec = bytearray()
    _vw(rec, max(0, ts - last_ts))
    rec.append(0 if clk == "ok" else (1 if clk == "est" else 2))
    mask = 0
    for i in range(len(fields)):
      if vals.get(fields[i]) is not None:
        mask |= 1 << i
    _vw(rec, mask)
    for i in range(len(fields)):
      if mask & (1 << i):
        v = _fixed(vals[fields[i]])
        _vw(rec, _zz(v - last_vals[i]))
        last_vals[i] = v
    return rec

  def add(self, ts, clk, boot, d):
    vals = _flatten_numeric(d, {})
    if not vals:
      return                                    # nothing measured yet (parts still connecting)
    cur = self._cur
    # A file's field list only grows: a reading that is absent for a while
    # (a probe unplugged) is a gap in the mask, not a new file. A field
    # never seen in this file starts a new one with the union.
    if cur is None or cur[4] >= BUF_FILE_RECORDS:
      self._rotate(sorted(vals), boot)
      cur = self._cur
    elif any(k not in cur[1] for k in vals):
      self._rotate(sorted(set(cur[1]) | set(vals)), boot)
      cur = self._cur
    rec = self._encode(cur[1], cur[2], cur[3], ts, clk, vals)
    try:
      with open(self._p(cur[0]), "ab") as f:
        f.write(rec)
    except OSError as e:
      log("buffer: append failed:", e)
      return
    cur[2] = max(cur[2], ts)
    cur[4] += 1
    self.counts[cur[0]] = cur[4]
    self.size += len(rec)
    if self.size > self.max_bytes:
      self._evict()

  # ---- reading -------------------------------------------------------
  def _head_and_body(self, name):
    with open(self._p(name), "rb") as f:
      data = f.read()
    nl = data.find(b"\n")
    head = json.loads(data[:nl])
    return head, data, nl + 1

  def records(self, name):
    """Yield (ts, clk, boot, d) for every record in a file."""
    try:
      head, data, i = self._head_and_body(name)
    except Exception as e:
      log("buffer: unreadable", name, e)
      return
    fields, boot, scale = head["fields"], head.get("boot"), head.get("scale", BUF_SCALE)
    last_vals = [0] * len(fields)
    ts = 0
    end = len(data)
    while i < end:
      try:
        dt, i = _vr(data, i)
        flags = data[i]
        i += 1
        mask, i = _vr(data, i)
        d = {}
        for k in range(len(fields)):
          if mask & (1 << k):
            u, i = _vr(data, i)
            last_vals[k] += _unzz(u)
            d[fields[k]] = _unfixed(last_vals[k]) if scale == BUF_SCALE else last_vals[k] / scale
      except IndexError:
        break                                     # torn tail (power cut mid-record)
      ts += dt
      yield ts, ("ok", "est", "none")[flags & 3], boot, d

  def batch(self, n=BUF_BATCH):
    """(file, start_index, rows) for the oldest unsent rows, rows being
    dicts ready for /ingest/batch. ([], when nothing is waiting.)"""
    while self.files:
      name = self.files[0]
      start = self.cursor["i"] if self.cursor and self.cursor.get("file") == name else 0
      rows = []
      k = 0
      for ts, clk, boot, d in self.records(name):
        if k >= start:
          rows.append({"ts": ts, "clk": clk, "boot": boot, "d": d})
          if len(rows) >= n:
            break
        k += 1
      if rows or (self._cur and self._cur[0] == name):
        return name, start, rows
      # The oldest file has nothing left and is not the open one: done with. (It used to stay
      # first in line after a restart, and the rows behind it were never sent, 2026-12-07.)
      self._drop(name)
    return None, 0, []

  def _drop(self, name):
    """Forget a file whose rows are all delivered (or unreadable)."""
    try:
      os.remove(self._p(name))
    except OSError:
      pass
    self.size -= self._size_of(name)
    if name in self.files:
      self.files.remove(name)
    self.counts.pop(name, None)
    if self.cursor and self.cursor.get("file") == name:
      self.cursor = None
      try:
        os.remove(self._p("cursor.json"))
      except OSError:
        pass
    self._write_json("index.json", self.counts)

  def ack(self, name, upto):
    """Rows [0, upto) of `name` were accepted."""
    if name not in self.counts:
      return
    if upto >= self.counts[name] and (self._cur is None or self._cur[0] != name):
      self._drop(name)
    else:
      self.cursor = {"file": name, "i": upto}
      self._write_json("cursor.json", self.cursor)

  # ---- eviction ------------------------------------------------------
  def _evict(self):
    while self.size > self.max_bytes and self.files:
      name = self.files[0]
      if self._cur and self._cur[0] == name:
        return                                    # only the open file left: let it grow
      try:
        head = self._head_and_body(name)[0]
      except Exception:
        head = {"thin": 64}
      thin = head.get("thin", 1)
      if thin >= 64:
        log("buffer: full, dropping", name)
        self.ack(name, self.counts.get(name, 0))
        continue
      kept = []
      for k, rec in enumerate(self.records(name)):
        if k % 4 == 0:
          kept.append(rec)
      fields = head["fields"]
      body = bytearray()
      last_ts, last_vals = 0, [0] * len(fields)
      for ts, clk, boot, d in kept:
        body += self._encode(fields, last_ts, last_vals, ts, clk, d)
        last_ts = ts
      head["thin"] = thin * 4
      newhead = json.dumps(head) + "\n"
      try:
        with open(self._p(name), "wb") as f:
          f.write(newhead.encode())
          f.write(body)
      except OSError as e:
        log("buffer: thin failed:", e)
        return
      self.size = sum(self._size_of(f) for f in self.files)
      self.counts[name] = len(kept)
      if self.cursor and self.cursor.get("file") == name:
        self.cursor = {"file": name, "i": self.cursor["i"] // 4}
        self._write_json("cursor.json", self.cursor)
      self._write_json("index.json", self.counts)
      log("buffer: full, thinned", name, "to 1 in", thin * 4)


class History:
  """A 24-hour ring of 5-minute samples kept in RAM, served at /history so a
  bin that cannot reach anything still shows graphs to a phone on its hotspot.
  array('f') per metric: 288 slots x 24 metrics ~ 28 KB."""

  def __init__(self, step_s=HIST_STEP_S, slots=HIST_SLOTS):
    from array import array
    self._array = array
    self.step = step_s
    self.n = slots
    self.t = array("I", [0] * slots)     # uptime seconds at each sample
    self.m = {}                          # metric -> array('f')
    self.i = 0                           # next slot to write
    self.count = 0
    self._due = 0                        # uptime of the next capture

  def tick(self, data, up):
    if up < self._due:
      return False
    self._due = up - (up % self.step) + self.step
    vals = _flatten_numeric(data, {})
    nan = float("nan")
    for k in vals:
      if k not in self.m:
        if len(self.m) >= HIST_MAX_METRICS:
          continue
        self.m[k] = self._array("f", [nan] * self.n)
      self.m[k][self.i] = vals[k]
    for k in self.m:
      if k not in vals:
        self.m[k][self.i] = nan
    self.t[self.i] = up
    self.i = (self.i + 1) % self.n
    if self.count < self.n:
      self.count += 1
    return True

  def _order(self):
    if self.count < self.n:
      return range(0, self.count)
    return [(self.i + j) % self.n for j in range(self.n)]

  def send(self, cl, up, ts):
    """Stream the ring as JSON without building one big string."""
    order = self._order()
    cl.sendall(HEADER_JSON)
    cl.sendall(('{"step":%d,"n":%d,"up":%d,"ts":%s,"t":[' % (
        self.step, self.count, up, "null" if ts is None else str(ts))).encode())
    cl.sendall(",".join(str(self.t[j]) for j in order).encode())
    cl.sendall(b'],"m":{')
    first = True
    for k in self.m:
      arr = self.m[k]
      cl.sendall(('%s"%s":[' % ("" if first else ",", k)).encode())
      first = False
      parts = []
      for j in order:
        v = arr[j]
        parts.append("null" if v != v else ("%.4g" % v))
      cl.sendall(",".join(parts).encode())
      cl.sendall(b"]")
    cl.sendall(b"}}")


def _send_all(s, data):
  """socket.send() may take only part of a big buffer (a short write) and say so in its
  return value. A backfill batch (60 rows, many KB) did exactly that on 2026-11-01: the
  Burrow waited for the rest, the Bin for a reply, and every batch timed out."""
  mv = memoryview(data)
  while len(mv):
    n = s.send(mv)
    if n is None:          # some ports return None for "all of it"
      return
    if n <= 0:
      raise OSError("send stalled")
    mv = mv[n:]


# The most of a Burrow's reply that is read. It was 2048 until 2026-12-07: a reply carrying a
# code update's whole file list (2.6 KB) was cut off, did not parse, and the board took that for
# "no Burrow" and never updated. A reply is a few hundred bytes; this is room to spare.
REPLY_MAX = 32 * 1024


def _http_post_json(host, port, path, body, timeout=PUSH_TIMEOUT_S):
  """Tiny blocking POST. Returns (status, parsed-json-or-None). Raises on
  network trouble; the caller decides what that means."""
  addr = socket.getaddrinfo(host, port)[0][-1]
  s = socket.socket()
  s.settimeout(timeout)
  try:
    s.connect(addr)
    head = ("POST %s HTTP/1.0\r\nHost: %s\r\nContent-Type: application/json\r\n"
            "Content-Length: %d\r\nConnection: close\r\n\r\n" % (path, host, len(body)))
    _send_all(s, head.encode())
    _send_all(s, body)
    resp = b""
    while len(resp) < REPLY_MAX:      # to the end: the Burrow closes the connection after its reply
      chunk = s.recv(512)
      if not chunk:
        break
      resp += chunk
  finally:
    s.close()
  sep = resp.find(b"\r\n\r\n")
  if sep < 0:
    raise OSError("bad reply")
  status = int(resp[:sep].split(b" ")[1])
  payload = resp[sep + 4:]
  try:
    return status, (json.loads(payload) if payload else None)
  except ValueError:
    return status, None


def _ap_tag(bssid):
  """An access point, short: the last three bytes of its address ("?" when unknown)."""
  return ":".join("%02x" % c for c in bssid[-3:]) if bssid else "?"


def _read_ap():
  """(ssid, bssid) from AP_FILE, or None."""
  try:
    with open(AP_FILE) as f:
      name, hx = f.read().split("\n")[:2]
    hx = hx.strip()
    return (name, bytes([int(hx[i:i + 2], 16) for i in range(0, 12, 2)])) if len(hx) == 12 else None
  except Exception:
    return None


def _edge_candidates(ip, override=None):
  """Where to push: the Burrow on our own subnet (.10), then the Portal's
  own Burrow (burrow0 at 192.168.80.10, reachable from every Tunnel's
  network and the one that never depends on a Tunnel), then the three
  Tunnels' WAN addresses (each forwards 8080 to its Burrow). A dead Pi on
  our own subnet must never strand a bin (2026-10-31)."""
  if override:
    return list(override)
  out = []
  try:
    out.append(ip.rsplit(".", 1)[0] + ".10:8080")
  except Exception:
    pass
  for n in (10, 21, 22, 23):
    cand = "192.168.80.%d:8080" % n
    if cand not in out:
      out.append(cand)
  return out

class WebApp:
  def __init__(self, import_network=True, index="index.html"):
    arm_watchdog()
    import network

    # Where this app's dashboard lives. Under the EVERYTHING install a
    # project's files sit in their own folder (bme280/index.html); when
    # a project is installed alone, its index.html is at the root. We
    # try the given path first and fall back to the root copy.
    self.index = index
    # Identity: uid is the permanent hardware serial, name is the stable
    # human-friendly handle (both survive re-flashing). ssid = name.
    self.uid = board_uid()
    self.name = station_name()
    self.ssid = self.name
    self.ip = "192.168.4.1"
    self.ap = None
    self.joined = None
    self.rescue_target = None

    journal_load()                # what was logged just before a restart for a code update
    # Fleet identity (team card), written by the flash script. Optional.
    self.bin = None
    self.num = None               # the bin number = the address's last octet (see AP_NET)
    try:
      with open(BIN_FILE) as f:
        b = json.load(f)
        if isinstance(b, dict):
          self.bin = b
          if valid_octet(b.get("bin")):
            self.num = int(b["bin"])
          elif b.get("bin") is not None:
            log("bin.json: bin %r cannot be an address (2-99, not 10, not 16-23): DHCP + 192.168.4.1" % (b.get("bin"),))
    except Exception:
      pass

    # Wi-Fi state machine + push loop + history ring (see _net_tick).
    self.sta = None
    self.creds = None
    self.ladder = []
    self._net_state = "idle"      # idle | connecting
    self._net_try_i = 0
    self._net_candidates = []
    self._net_deadline = 0
    self._net_other = False       # this rejoin already moved to another access point of the network
    self._net_next = 0            # uptime of the next rescan while lost
    self._lost_at = None          # uptime when the link went away
    self._joined_at = 0           # uptime when the current network was joined
    self._bad_aps = {}            # bssid -> uptime we gave up on it (a network whose Burrows were all dead)
    self._ap = None               # (bssid, rssi) of the access point we joined, when we chose it
    self._good_ap = _read_ap()    # (ssid, bssid): the one that last carried our pushes, kept on flash
    self._fresh_fail = set()      # Burrows that failed since this join while none had answered (logged once)
    self.net_leaves = 0           # how often we walked away from a network with no working Burrow
    self._joined_at = None        # uptime when the link came (back)
    self._ap_hold_since = None    # uptime when we first deferred a rescan for a hotspot user
    self.edges = []
    self._edge_i = 0
    self.edge = None              # "host:port" that last accepted a push
    self.edge_ok = False
    self.edge_name = None         # that Burrow's name ("burrow1")
    self.edge_cloud = None        # whether it had the internet when it last answered
    self.pushes = 0               # push attempts so far (0: too early to call the link down)
    self.last_push = None         # uptime of the last accepted push
    self.edge_ts = None           # (unix ts from the Burrow, uptime when received)
    self.routes = None            # the gated routes poll() was given (Bluetooth uses them too)
    self.on_reply = None          # hook: called with each accepted /ingest reply (messages ride on it)
    self.push_extra = None        # hook: dict merged into every push (acks, say)
    self.edge_addr = None         # (host, port) of the Burrow that took the last push
    self._push_due = 0
    self.push = True
    self.history = None
    self.buffer = None
    self._pin_fails = 0
    self._pin_locked_until = 0
    self._restart_at = None         # uptime at which to reset (after a rename)
    self.boot = _bump_boot()
    self._clock_est = _read_clock()   # unix time at boot if a Burrow ever told us (else None)
    self._clock_saved = 0

    # Mission-control mode: if wifi.json exists on the board
    # ({"ssid": "WormHole", "password": "supersecret"}), JOIN that
    # network so every station lives on one router and an aggregator
    # can find them all. No file, the file is bad, or the join fails
    # after retries: open our own AP, so a board is ALWAYS reachable
    # one way or the other. Delete wifi.json to force AP mode.
    creds = None
    try:
      with open("wifi.json") as f:
        creds = json.load(f)
    except Exception:
      pass
    if creds and creds.get("ssid"):
      self.creds = creds
      self.push = creds.get("push", True) is not False
      if creds.get("history", True) is not False:
        self.history = History()
      if self.push and creds.get("buffer", True) is not False:
        try:
          self.buffer = Buffer()
          if self.buffer.total():
            log("buffer: %d rows waiting for a Burrow" % self.buffer.total())
        except Exception as e:
          log("buffer: disabled:", e)
      try:
        sta = network.WLAN(network.STA_IF)
        _fresh_station(sta)
        self.sta = sta
        password = creds.get("password", "")

        # The join ladder, highest priority first. rescue nets share the
        # password and let a teacher intervene: bring up "wormmaster<X>"
        # (X = this board's 4-hex tag) and ONLY this board hops over;
        # bring up plain "wormmaster" (a phone hotspot) and EVERY board
        # hops over. Neither present: join the real classroom network.
        rescue = creds.get("rescue", "wormmaster")
        tag = str(board_num())
        ladder = []
        if rescue:
          ladder.append(rescue + tag)   # 1: just me
          ladder.append(rescue)         # 2: all boards (phone hotspot)
        ladder.append(creds["ssid"])    # 3: the real network
        self.rescue_target = (rescue + tag) if rescue else None
        self.ladder = ladder

        # Scan so we only dial networks that actually exist (blind-
        # dialing dead SSIDs would waste ~30 s each before the fallback).
        present = None
        scan = None
        try:
          scan = sta.scan()
          seen = set(s[0].decode() for s in scan if s[0])
          present = [n for n in ladder if n in seen]
        except Exception:
          present = ladder      # scan failed: just try them all in order

        if present and JOIN_STAGGER_S:
          # fifty bins coming back from a power cut should not all hit the
          # access point and the DHCP server in the same second
          import random
          idle_ms(random.randrange(JOIN_STAGGER_S * 1000))
        for name in present:
          if self._join(sta, name, password, scan):
            self._on_joined(name)
            break
          log("could not join", name, "- next in the ladder...")
        if not self.joined:
          log("no network joined - opening own AP; will keep looking every %ds." % RESCAN_EVERY_S)
          sta.active(False)
          self._lost_at = uptime_s() - AP_AFTER_LOST_S
          self._net_next = uptime_s() + RESCAN_EVERY_S
      except Exception as e:
        log("Wi-Fi join errored (" + str(e) + ") - opening own AP instead.")
        try:
          self.sta.active(False)
        except Exception:
          pass
        self._net_next = uptime_s() + RESCAN_EVERY_S

    if not self.joined:
      self._open_ap(network)

    self.server = None
    self._init_server()

  # ---- Wi-Fi state machine ------------------------------------------
  def _open_ap(self, network=None):
    """Open our hotspot. The station must be off first (rp2 cannot run both)."""
    if self.ap:
      return
    if network is None:
      import network
    try:
      if self.sta:
        try:
          self.sta.active(False)
        except Exception:
          pass
      # ORDER MATTERS (MicroPython 1.29, seen on a real board 2026-12-01): naming the hotspot
      # restarts it at 192.168.4.1, so the name goes first and the address LAST, once it is up.
      # The other way round the screen said .48 while the page answered on .1.
      self.ap = network.WLAN(network.AP_IF)
      self.ap.config(essid=self.ssid, security=0)
      self.ap.active(True)
      for _ in range(50):
        if self.ap.active():
          break
        time.sleep(0.1)
      ip = self.ap_ip()
      self.ap.ifconfig((ip, "255.255.255.0", ip, ip))
      got = self.ap.ifconfig()[0]
      if got != ip:                 # never show an address the page is not on
        log("hotspot address is", got, "not", ip)
        ip = got
      self.ip = ip
      self._ap_hold_since = None
      log("hotspot '" + self.ssid + "' open at http://" + ip)
    except Exception as e:
      log("could not open hotspot:", e)
      self.ap = None

  def _close_ap(self):
    if not self.ap:
      return
    try:
      self.ap.active(False)
    except Exception:
      pass
    self.ap = None

  def _ap_in_use(self):
    """Is a phone or laptop on our hotspot right now?"""
    try:
      return bool(self.ap and self.ap.status("stations"))
    except Exception:
      return False

  def ap_ip(self):
    """Our hotspot address: 192.168.4.<bin>, or .1 for a board with no card."""
    return AP_NET + str(self.num if self.num else 1)

  def link(self):
    """How the board is doing upstream, for the screen's status icon:
    "ok" (a Burrow takes our pushes and has the internet, or does not say),
    "burrow" (takes them, says it has no internet), "none" (no Burrow is taking them), or None while it
    is too early to say (no Burrows configured, or no push tried yet)."""
    if not (self.push and self.creds):
      return None
    if not self.joined:                        # on our own hotspot: no Burrow can hear us
      return "none"
    if not self.pushes:
      return None
    if not self.edge_ok:
      return "none"
    return "burrow" if self.edge_cloud is False else "ok"   # an older Burrow says nothing about it: not "no"

  def _fix_address(self, name):
    """On the classroom network, trade the DHCP lease for <subnet>.<bin>
    (same mask, gateway and DNS the lease came with). Only there: a
    rescue hotspot's pool is unknown, so its lease stays."""
    if not self.num or not self.creds or name != self.creds.get("ssid"):
      return
    try:
      ip, mask, gw, dns = self.sta.ifconfig()
      want = ip.rsplit(".", 1)[0] + "." + str(self.num)
      if want == ip:
        return
      if gw.rsplit(".", 1)[-1] == str(self.num):
        log("address: .%d is the gateway here; keeping the lease %s" % (self.num, ip))
        return
      self.sta.ifconfig((want, mask, gw, dns))
      log("address: lease", ip, "-> static", want, "(bin %d)" % self.num)
    except Exception as e:
      log("address: could not set the static address:", e)

  def _on_joined(self, name):
    self.joined = name
    self._fix_address(name)
    self.ip = self.sta.ifconfig()[0]
    self._joined_at = uptime_s()
    self._lost_at = None
    self._net_state = "idle"
    self.edges = _edge_candidates(self.ip, (self.bin or {}).get("edges") or (self.creds or {}).get("edges"))
    self._edge_i = 0
    self._push_due = uptime_s() + 5        # first push soon after joining
    self._fresh_fail = set()
    via = (" via access point %s (%d dBm)" % (_ap_tag(self._ap[0]), self._ap[1])) if self._ap else ""
    log("Joined " + name + " as " + self.ip + via + " - browse http://" + self.ip)

  def _net_tick(self):
    """Keep the station on the ladder, without ever blocking for long while
    joined. Joined -> lost: quick non-blocking retries for AP_AFTER_LOST_S,
    then the hotspot opens (station off). On the hotspot: every
    RESCAN_EVERY_S switch to the station for a few seconds to look for the
    ladder (deferred while someone is using the hotspot, at most
    AP_HOLD_MAX_S), rejoin if found, else back to the hotspot."""
    if not self.sta:
      return
    up = uptime_s()
    if self.joined:
      try:
        ok = self.sta.isconnected()
      except Exception:
        ok = False
      if ok and self._net_dead(up):
        ok = False                      # the network is up but nobody behind it answers: treat it as lost
      if ok:
        return
      log("network", self.joined, "lost - retrying; hotspot opens in %ds" % AP_AFTER_LOST_S)
      self.joined = None
      self.edge_ok = False
      self._lost_at = up
      self._net_next = up + 5           # a quick first retry
      self._net_state = "idle"
      return
    if self.ap:
      # hotspot mode: periodically go looking, unless a phone is on us
      if up < self._net_next:
        return
      if self._ap_in_use():
        if self._ap_hold_since is None:
          self._ap_hold_since = up
        if up - self._ap_hold_since < AP_HOLD_MAX_S:
          self._net_next = up + 30      # check again soon
          return
      self._net_next = up + RESCAN_EVERY_S
      self._try_ladder_blocking()
      return
    # station only, not joined: the grace period after a loss
    if self._lost_at is not None and up - self._lost_at >= AP_AFTER_LOST_S:
      self._net_state = "idle"
      self._net_next = up + RESCAN_EVERY_S
      self._open_ap()
      return
    if self._net_state == "idle":
      if up < self._net_next:
        return
      self._net_next = up + RESCAN_EVERY_S
      try:
        seen = set(x[0].decode() for x in self.sta.scan() if x[0])
        present = [n for n in self.ladder if n in seen]
      except Exception:
        present = list(self.ladder)
      if not present:
        return
      self._net_candidates = present
      self._net_try_i = 0
      self._net_other = False
      self._start_connect()
    elif self._net_state == "connecting":
      try:
        if self.sta.isconnected():
          self._on_joined(self._net_candidates[self._net_try_i])
          return
      except Exception:
        pass
      if up >= self._net_deadline:
        name = self._net_candidates[self._net_try_i]
        if self._ap and not self._net_other:
          self._refused(name, self._ap[0])
          self._net_other = True          # once more on this network, at another access point
          self._start_connect()
          return
        self._net_other = False
        self._net_try_i += 1
        if self._net_try_i < len(self._net_candidates):
          self._start_connect()
        else:
          self._net_state = "idle"

  def _net_dead(self, up):
    """Joined for DEAD_NET_S, pushes tried, none accepted since the join:
    this network's Burrows are all dead (a dead Pi, a Tunnel with no way
    out). Remember its access point and leave; a rejoin prefers another."""
    if not (self.push and self.creds) or self.edge_ok or not self.pushes:
      return False
    quiet_since = max(self._joined_at, self.last_push or 0)   # the last time anyone accepted us, or the join
    limit = DEAD_NET_FRESH_S if self.last_push is None else DEAD_NET_S
    if up - quiet_since < limit:
      return False
    bssid = self._ap[0] if self._ap else None             # the one we chose to join
    if not bssid:
      try:
        sc = [x for x in self.sta.scan() if x[0] and x[0].decode() == self.joined]
        if sc:
          bssid = max(sc, key=lambda x: x[3])[1]            # the strongest is the one we are on, as a rule
      except Exception:
        pass
    if bssid:
      self._bad_aps[bytes(bssid)] = up
    self.net_leaves += 1
    log("network", self.joined, "has no working Burrow after %ds: leaving its access point %s to find another" % (limit, _ap_tag(bssid)))
    try:
      self.sta.disconnect()
    except Exception:
      pass
    return True

  def _refused(self, name, bssid):
    """An access point of `name` would not take us (2026-12-15: WormHole's a9:41:f1 turned new joins
    away while its own bins stayed on; bins 30, 48, 50, 63, 71 went back to it after every restart, as
    ap.txt told them, and never tried the other one). Avoid it for BAD_AP_S, and if it is the one kept
    on flash, forget it: the next join goes to the strongest that takes us."""
    if not bssid:
      return
    b = bytes(bssid)
    self._bad_aps[b] = uptime_s()
    if self._good_ap and self._good_ap[1] == b:
      self._good_ap = None
      try:
        os.remove(AP_FILE)
      except OSError:
        pass
    log("Wi-Fi: access point %s of %s would not take us; trying another" % (_ap_tag(b), name))

  def _join(self, sta, name, password, scan=None, attempts=2, wait_s=12):
    """Join `name` at the access point _pick_ap chooses; if that one will not take us, the next
    best once (a network of several access points is one network)."""
    tried = []
    for _ in range(2):
      bssid = self._pick_ap(name, scan)
      if bssid and bytes(bssid) in tried:
        break
      if _try_join(sta, name, password, attempts=attempts, wait_s=wait_s, bssid=bssid):
        return True
      if not bssid:
        break
      tried.append(bytes(bssid))
      self._refused(name, bssid)
    return False

  def _pick_ap(self, name, scan=None):
    """The access point to join for `name`: the one that last carried our pushes
    (kept on flash: a restart goes back to it, not to the loudest, which for some
    bins carried nothing for minutes, 2026-12-09) unless it is AP_KEEP_DB weaker
    than the strongest; else the strongest not given up on in the last BAD_AP_S
    (all given up on: the strongest, and forget the grudges)."""
    self._ap = None
    try:
      up = uptime_s()
      aps = [x for x in (self.sta.scan() if scan is None else scan) if x[0] and x[0].decode() == name]
    except Exception:
      return None
    if not aps:
      return None
    for b, t in list(self._bad_aps.items()):
      if up - t > BAD_AP_S:
        del self._bad_aps[b]
    good = [x for x in aps if bytes(x[1]) not in self._bad_aps]
    if not good:
      self._bad_aps.clear()
      good = aps
    best = max(good, key=lambda x: x[3])
    g = self._good_ap
    if g and g[0] == name:
      for x in good:
        if bytes(x[1]) == g[1] and x[3] >= best[3] - AP_KEEP_DB:
          best = x
          break
    self._ap = (bytes(best[1]), best[3])
    return self._ap[0]

  def _remember_ap(self):
    """A push was accepted: the access point we are on works. Kept on flash when it is new."""
    if not (self._ap and self.joined):
      return
    if self._good_ap == (self.joined, self._ap[0]):
      return
    self._good_ap = (self.joined, self._ap[0])
    try:
      with open(AP_FILE, "w") as f:
        f.write(self.joined + "\n" + "".join("%02x" % c for c in self._ap[0]))
      log("Wi-Fi: access point", _ap_tag(self._ap[0]), "carries our pushes; a restart goes back to it")
    except Exception as e:
      log("Wi-Fi: could not keep the access point:", e)

  def _start_connect(self):
    name = self._net_candidates[self._net_try_i]
    try:
      try:
        self.sta.disconnect()
      except Exception:
        pass
      _fresh_station(self.sta)
      bssid = self._pick_ap(name)
      if bssid:
        self.sta.connect(name, (self.creds or {}).get("password", ""), bssid=bssid)
      else:
        self.sta.connect(name, (self.creds or {}).get("password", ""))
      self._net_state = "connecting"
      self._net_deadline = uptime_s() + 15
      log("trying to join", name, "...")
    except Exception as e:
      log("connect to", name, "failed:", e)
      self._net_state = "idle"

  def _try_ladder_blocking(self):
    """From hotspot mode: drop the hotspot, bring the station up, try the
    ladder once (a few seconds per network present), and either stay joined
    or put the hotspot back. Blocks the loop for up to ~15 s per present
    network; the sensors and screen pause, the hotspot is briefly gone."""
    log("hotspot pausing to look for", "/".join(self.ladder))
    self._close_ap()
    try:
      _fresh_station(self.sta)
      time.sleep_ms(300)
      sc = None
      try:
        sc = self.sta.scan()
        seen = set(x[0].decode() for x in sc if x[0])
        present = [n for n in self.ladder if n in seen]
      except Exception:
        present = []
      for name in present:
        if self._join(self.sta, name, (self.creds or {}).get("password", ""), sc, attempts=1, wait_s=12):
          self._on_joined(name)
          return True
      if present:
        log("could not join", ", ".join(present), "- hotspot back on")
    except Exception as e:
      log("rescan failed:", e)
    try:
      self.sta.active(False)
    except Exception:
      pass
    self._open_ap()
    return False

  # ---- push loop -----------------------------------------------------
  def wall(self):
    """(unix time, clk): clk is "ok" when a Burrow set the clock this
    boot, "est" when it is the saved/RTC estimate, "none" when it is
    seconds since boot. The Burrow re-bases est/none rows on arrival."""
    up = uptime_s()
    if self.edge_ts:
      ts, at = self.edge_ts
      return ts + (up - at), "ok"
    if self._clock_est is not None:
      return self._clock_est + up, "est"
    return up, "none"

  def clock_hint(self, ts):
    """A clock from a phone (the dashboard sends its time with changes):
    taken as the estimate until a Burrow sets the real one."""
    if self.edge_ts or not ts or ts < 1.5e9:
      return
    up = uptime_s()
    self._clock_est = ts - up
    self._clock_saved = -600
    self._save_clock(ts, up)
    log("clock set from a phone: %d (est)" % ts)

  def _save_clock(self, ts, up):
    if up - self._clock_saved < 600:
      return
    self._clock_saved = up
    try:
      with open(CLOCK_FILE, "w") as f:
        f.write(str(int(ts)))
    except Exception:
      pass

  def _uplink_tick(self, data_fn):
    if not self.push or not self.creds:
      return
    up = uptime_s()
    if up < self._push_due:
      return
    self._push_due = up + PUSH_EVERY_S
    try:
      d = data_fn()
      ident = self.identity()
      for k in ident:
        if k not in d:
          d[k] = ident[k]
      d["up"] = up
      if self.push_extra:
        d.update(self.push_extra())
      if self.joined:                      # the station's signal; junk while on the hotspot
        try:
          d["rssi"] = self.sta.status("rssi")
        except Exception:
          pass
      if self.buffer:
        d["buffered"] = self.buffer.pending()
      self._log_seq, lines = journal_take()
      if lines:
        d["log"] = lines                   # what this board logged since the last accepted push
      body = json.dumps(d).encode("utf-8")
      d.pop("log", None)                   # the lines travel with a push only, never into the reading buffer
    except Exception as e:
      log("push: could not build payload:", e)
      return
    ts, clk = self.wall()
    if not (self.joined and self.edges):
      self._keep(ts, clk, d)
      return
    # ONE candidate per tick: a dead Burrow costs at most PUSH_TIMEOUT_S of
    # stall per minute, never a stacked 4 x 3 s freeze of the sensor loop.
    # On failure the next tick tries the next Burrow in the list.
    target = self.edges[self._edge_i % len(self.edges)]
    host, _, port = target.partition(":")
    self.pushes += 1
    try:
      status, reply = _http_post_json(host, int(port or 8080), "/ingest", body)
      if status == 200 and reply and reply.get("ok"):
        if not self.edge_ok or self.edge != target:
          log("push: Burrow", reply.get("edge", "?"), "at", target, "accepted us")
        self.edge = target
        self.edge_ok = True
        self.edge_name = reply.get("edge")
        self.edge_addr = (host, int(port or 8080))   # where this reply came from (showsync fetches files there)
        self.edge_cloud = reply.get("cloud")
        self.last_push = up
        self._remember_ap()
        journal_sent(getattr(self, "_log_seq", 0))     # the Burrow has those lines now
        if reply.get("ts"):
          self.edge_ts = (int(reply["ts"]), up)
          self._save_clock(int(reply["ts"]), up)
        if self.buffer and self.buffer.pending():
          self._drain(host, int(port or 8080))
        if self.on_reply:
          try:
            self.on_reply(reply)
          except Exception as e:
            log("push reply hook:", e)
        # the team card comes last and on its own: whatever it does, the hook above (messages,
        # shows, calibrate mode, a code update) has already had this reply
        try:
          if reply.get("ident"):
            self._take_ident(reply["ident"])
        except Exception as e:
          log("team card:", e)
        return
      if status == 200 and reply is None:
        # The Burrow answers 200 only after keeping the reading: it heard us, whatever became
        # of its reply. So this is not "no Burrow": stay with it, keep nothing back to resend,
        # and say what happened once.
        if not getattr(self, "_reply_warned", False):
          log("push: Burrow at", target, "took the reading but its reply could not be read")
          self._reply_warned = True
        self.edge = target
        self.edge_ok = True
        self.last_push = up
        return
      log("push:", target, "answered", status)
    except Exception as e:
      if self.edge_ok:
        log("push:", target, "unreachable (" + str(e) + "), trying the next Burrow next minute")
      elif target not in self._fresh_fail:          # no Burrow yet since this join: say once per address why
        self._fresh_fail.add(target)
        log("push:", target, "no answer (" + str(e) + ")")
    self.edge_ok = False
    self._edge_i += 1
    self._keep(ts, clk, d)
    # retry sooner than a full minute while hunting for a Burrow
    self._push_due = up + (15 if len(self.edges) > 1 else PUSH_EVERY_S)

  def _keep(self, ts, clk, d):
    if not self.buffer:
      return
    try:
      self.buffer.add(ts, clk, self.boot, d)
    except Exception as e:
      log("buffer: could not keep the row:", e)

  def _drain(self, host, port):
    """Hand the Burrow the backlog, oldest first, a few batches a tick."""
    import gc
    for _ in range(BUF_BATCHES_PER_TICK):
      name, start, rows = self.buffer.batch(BUF_BATCH)
      if not rows:
        return
      ts, clk = self.wall()
      body = {"id": self.uid, "name": self.name, "boot": self.boot, "now": ts, "clk": clk, "rows": rows}
      if self.bin:
        body["bin"] = self.bin
      n = len(rows)
      try:
        status, reply = _http_post_json(host, port, "/ingest/batch", json.dumps(body).encode("utf-8"), timeout=10)
      except Exception as e:
        log("buffer: batch failed:", e)
        return
      finally:
        body = rows = None
        gc.collect()
      if status != 200 or not reply or not reply.get("ok"):
        log("buffer: Burrow refused a batch:", status, reply)
        return
      self.buffer.ack(name, start + n)
      log("buffer: %d rows delivered (%d kept, %d of them undated, %d dup), %d to go"
          % (n, reply.get("n", 0), reply.get("undated", 0), reply.get("dup", 0), self.buffer.pending()))
      feed()

  def now_ts(self):
    """Unix time, if a Burrow ever told us; else None (the Pico has no clock)."""
    if not self.edge_ts:
      return None
    ts, at = self.edge_ts
    return ts + (uptime_s() - at)

  def _init_server(self):
    # Re-running a program (Viper: Stop then Run) can leave the OLD web
    # socket still holding port 80 for a few seconds. So retry with a
    # growing wait, freeing memory each time. And if it truly will not
    # bind, DO NOT crash: the station keeps running with its screen,
    # sensors, and light -- only the web page is missing. A dead screen
    # is never worth an unbindable port.
    import gc
    addr = socket.getaddrinfo("0.0.0.0", PORT)[0][-1]
    for attempt in range(6):
      try:
        self.server = socket.socket()
        self.server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.server.bind(addr)
        self.server.listen(2)
        self.server.settimeout(0)   # accept() returns at once: the loop (screen, shows) never waits on it
        return
      except OSError as e:
        try:
          self.server.close()
        except Exception:
          pass
        self.server = None
        if e.errno != 98:      # not "address in use": a real problem
          log("Web server error:", e, "- station runs without the web page.")
          return
        gc.collect()
        if self.ap:
          log("Port 80 busy, recycling Wi-Fi (try %d)..." % (attempt + 1))
          try:
            self.ap.active(False)
            time.sleep(0.5)
            self.ap.config(essid=self.ssid, security=0)   # name first, address last (see _open_ap)
            self.ap.active(True)
            time.sleep(0.5)
            ip = self.ap_ip()
            self.ap.ifconfig((ip, "255.255.255.0", ip, ip))
          except Exception:
            pass
        else:
          log("Port 80 busy, waiting for the old socket to free (try %d)..." % (attempt + 1))
        for _ in range(1 + attempt):   # 1, 2, 3, 4, 5 s, fed each second
          feed()
          time.sleep(1)
    log("Port 80 stayed busy - station is running WITHOUT the web page")
    log("(the screen and sensors work; do a full reset to get the web page back).")
    self.server = None

  def close(self):
    """Release port 80 so the NEXT run does not hit 'address in use'.

    Call this from a `finally:` around your main loop. The finally runs on
    a normal exit AND on a crash (an unhandled exception or the
    KeyboardInterrupt a Stop/Ctrl-C raises unwinds THROUGH finally), so the
    socket is closed either way. The only thing that skips it is a hard
    power event (brownout, hard reset, watchdog), and that frees the port
    on its own. Safe to call anytime, more than once, and never raises."""
    try:
      if self.server:
        self.server.close()
        log("web port 80 released for the next run.")
    except Exception:
      pass
    self.server = None

  def locate(self):
    """The number that finds this board when it has no screen: the last
    octet of its address (the bin number, on either network), or its
    PicoLab number for a board with no card on its own hotspot (join
    that SSID). StatusLight blinks it."""
    if self.joined or self.num:
      try:
        return int(self.ip.rsplit(".", 1)[-1])
      except Exception:
        return 0
    return board_num()

  def _take_ident(self, ident):
    """The class lists on the website say whose bin this is: keep it in
    bin.json (written whole to a second file, then renamed over the first, so
    a power cut leaves the old card or the new one). The next push reports the
    new card, and the website stops sending it."""
    new = ident_card(self.bin, ident)
    if new is None:
      return False
    try:
      with open(BIN_FILE + ".new", "w") as f:
        json.dump(new, f)
      os.rename(BIN_FILE + ".new", BIN_FILE)
    except Exception as e:
      log("team card: could not save bin.json:", e)
      return False
    self.bin = new
    log("team card from the website: %s, period %s, %s, group %s" % (new.get("team"), new.get("period"), new.get("teacher"), new.get("group")))
    return True

  def identity(self):
    """Who this board is, for the dashboard and the wall to label by."""
    mode = "joined" if self.joined else "ap"
    d = {
        "id": self.uid,                       # permanent hardware serial
        "name": self.name,                    # stable friendly name
        "ip": self.ip,                        # where to browse right now
        "ssid": self.ssid,
        "mode": mode,
        "net": self.joined or self.ssid,
    }
    if self.bin:
      d["bin"] = {k: v for k, v in self.bin.items() if k != "teacher_pin"}   # team card, never the PIN
    if self.sta and self.push:
      d["edge"] = self.edge if self.edge_ok else None
    return d

  def announce(self, title):
    if self.joined:
      lines = [
          "Name:   " + self.name,
          "Board:  " + self.uid,
          "On:     " + self.joined,
          "Browse: http://" + self.ip,
      ]
      if self.rescue_target:
        lines.append("Rescue: " + self.rescue_target)
      if self.bin:
        lines.append("Team:   %s (P%s bin %s, room %s)" % (self.bin.get("team"), self.bin.get("period"),
                                                           self.bin.get("bin"), self.bin.get("room")))
      if self.push:
        lines.append("Pushes: to " + ", ".join(self.edges[:2]) + ("..." if len(self.edges) > 2 else ""))
      banner(title, lines)
    else:
      lines = [
          "Name:   " + self.name,
          "Board:  " + self.uid,
          "Wi-Fi:  join '" + self.ssid + "'",
          "Browse: http://" + self.ip,
      ]
      if self.rescue_target:
        lines.append("Rescue net: " + self.rescue_target)
      banner(title, lines)

  def pin(self):
    """This board's PIN right now (it changes with the name and the address)."""
    return pin_for(self.name, self.ip)

  def _pin_ok(self, req):
    """True if the request carries the right PIN. Five misses in a row
    lock every gated route for a minute (a 3-4 digit PIN is small)."""
    up = uptime_s()
    if up < self._pin_locked_until:
      return False
    if query_str(req, "pin") == self.pin():
      self._pin_fails = 0
      return True
    self._pin_fails += 1
    if self._pin_fails >= PIN_MAX_FAILS:
      self._pin_fails = 0
      self._pin_locked_until = up + PIN_LOCK_S
      log("PIN: %d wrong in a row, locked for %d s" % (PIN_MAX_FAILS, PIN_LOCK_S))
    return False

  def _rename(self, req):
    """A rename takes two steps, so nobody locks themselves out by accident:
    /name?name=New%20Name only PROPOSES it and answers with the new PIN;
    /name?name=New%20Name&confirm=<that new PIN> (within RENAME_CONFIRM_S)
    writes name.txt and restarts in 2 s. Three wrong confirmations cancel
    it: the old name and PIN stay. Both steps also need the current PIN."""
    new = (query_str(req, "name") or "").strip()
    if not (1 <= len(new) <= 24) or any(ord(c) < 32 or ord(c) > 126 for c in new):
      return {"error": "name: 1-24 plain characters"}
    gate = getattr(self, "_rename_gate", None)
    if gate is None:
      gate = self._rename_gate = RenameGate()
    confirm = query_str(req, "confirm")
    if not confirm:
      return gate.propose(new, pin_for(new, self.ip), uptime_s())
    reply = gate.confirm(new, confirm, uptime_s())
    if reply.get("ok"):
      with open(NAME_FILE, "w") as f:
        f.write(new)
      self._restart_at = uptime_s() + 2
      log("renamed to '%s' from the web (new PIN confirmed); restarting" % new)
    return reply

  def dispatch(self, req):
    """A request through the gated routes (the ones poll() was given,
    plus /name): (status, reply dict), or (None, None) when no route
    matches. The web page and the Bluetooth link both come through here,
    so both doors have the same lock (the PIN, and its lockout)."""
    gated = list(self.routes or []) + [("/name", self._rename)]
    for prefix, handler in gated:
      if (b"GET " + prefix.encode()) in req or (b"POST " + prefix.encode()) in req:
        if not self._pin_ok(req):
          return 403, {"error": "pin", "locked": uptime_s() < self._pin_locked_until}
        try:
          return 200, handler(req)
        except Exception as e:
          return 200, {"error": str(e)}
    return None, None

  def poll(self, data_fn, routes=None):
    """Serve one pending request, if any. Never raises.

    data_fn() -> dict, served as JSON at /data.
    routes: optional list of (prefix, handler); handler(req) -> dict,
    also served as JSON. Use for actions like /set?angle=90. Every
    route (and the built-in /name) needs ?pin=<the board's PIN>, see
    pin_for(); reading (/data, /history, the page) never does. USB
    (Viper, mpremote) is not gated: plugging in IS the key.
    """
    if self._restart_at is not None and uptime_s() >= self._restart_at:
      try:
        self.close()
      except Exception:
        pass
      machine.reset()
    # Housekeeping first, every call, all cheap unless something changed:
    # the Wi-Fi ladder, the push to the Burrow, the history sample.
    feed()
    try:
      self._net_tick()
    except Exception as e:
      log("net tick:", e)
    try:
      self._uplink_tick(data_fn)
    except Exception as e:
      log("push tick:", e)
    if self.history:
      try:
        up = uptime_s()
        if up >= self.history._due:
          self.history.tick(data_fn(), up)
      except Exception as e:
        log("history tick:", e)
    if not self.server:      # port 80 never opened; run without the web page
      return
    try:
      cl, _ = self.server.accept()
    except OSError:
      return
    try:
      cl.settimeout(0.5)
      req = b""
      try:
        req = cl.recv(512)
      except Exception:
        pass

      handled = False
      self.routes = routes
      status, obj = self.dispatch(req)
      if status:
        cl.sendall((HEADER_403 if status == 403 else HEADER_JSON) + json.dumps(obj).encode("utf-8"))
        handled = True

      if not handled and b"GET /history" in req:
        try:
          if self.history:
            self.history.send(cl, uptime_s(), self.now_ts())
          else:
            cl.sendall(HEADER_JSON + b'{"step":0,"n":0,"t":[],"m":{}}')
        except Exception as e:
          log("history send:", e)
        handled = True

      if not handled and b"/data" in req:
        try:
          data = data_fn()
          # Every station reports its identity for free, so the wall
          # and any kid can tell boards apart and know where to browse.
          ident = self.identity()
          for k in ident:
            if k not in data:
              data[k] = ident[k]
          payload = json.dumps(data).encode("utf-8")
        except Exception as e:
          payload = json.dumps({"error": str(e)}).encode("utf-8")
        cl.sendall(HEADER_JSON + payload)
        handled = True

      if not handled:
        # Serve a real static file if the request names one (e.g.
        # /cal.js, the shared calibration widget). Anything else falls
        # back to the dashboard page.
        path = _req_path(req)
        static = None
        if path and path != "/" and "." in path and ".." not in path:
          static = path.lstrip("/")
        if static:
          try:
            with open(static, "rb") as f:
              cl.sendall(_static_header(static))
              while True:
                chunk = f.read(512)
                if not chunk:
                  break
                cl.sendall(chunk)
            cl.close()
            return
          except Exception:
            # The request named a real file (e.g. /cal.js) that isn't on
            # the board. Answer with an honest 404, NOT the dashboard
            # HTML: a <script src> or <link> that receives HTML fails in
            # confusing ways (undefined globals) instead of failing clean.
            try:
              cl.sendall(b"HTTP/1.0 404 Not Found\r\nConnection: close\r\n\r\nnot found")
              cl.close()
            except Exception:
              pass
            return
        cl.sendall(HEADER_HTML)
        served = False
        for page in (self.index, "index.html"):
          try:
            with open(page, "rb") as f:
              while True:
                chunk = f.read(512)
                if not chunk:
                  break
                cl.sendall(chunk)
            served = True
            break
          except Exception:
            continue
        if not served:
          cl.sendall(b"<h1>404: File Not Found</h1>")
      cl.close()
    except Exception:
      try:
        cl.close()
      except Exception:
        pass
