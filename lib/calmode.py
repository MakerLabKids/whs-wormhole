# calmode.py - calibrate mode for a worm bin, switched on from the teacher's
# Calibrate page (website -> Burrow -> the reply to this board's push).
#
# There are no buttons on the board, so the board decides when to "read
# now": while the mode is on it watches the RAW readings, and when one is
# steady and plainly belongs to a calibration situation it keeps it:
#
#   distance, mode "base"   the bin is empty: any steady reading is taken as
#                           the EMPTY distance (cfg dist_long_mm). One point,
#                           an offset.
#   distance, mode "short"  the teacher said "the short target is in now": a
#                           steady reading clearly nearer than the empty one
#                           is the SHORT distance (cfg dist_short_mm). With
#                           the empty point that makes a line.
#   soil temperature        a probe steady near freezing is in the ice water
#                           (cfg ice_c): an offset for that probe, kept under
#                           its ROM id.
#   moisture                a probe steady above cfg moist_dry_min_v is dry in
#                           air (0 %), steady below cfg moist_wet_max_v is in
#                           water (100 %).
#
# Two buttons on the board (a pin to GND each) do it by hand, without the
# page: BOTH held 3 s open the menu; then A steps through it (EMPTY, SHORT,
# ICE, M1 DRY, M1 WET, ..., EXIT) and B takes the reading for the item on the
# screen, right now
# (the middle of the next two seconds). Nothing is taken by itself in this
# mode. It uses the numbers the page last sent (kept in calcfg.json), ends
# LOCAL_MS after the last press, and the page takes over the moment it
# switches the mode on.
#
# The numbers are the teacher's, not this file's: they ride in with the mode.
# Each point is taken once per session (a new session from the page starts
# over). A correction that makes no sense is not saved; it is reported, so
# the page shows the sensor as the odd one out.
#
# The corrections go into the shared engine (picolab.Calibration, cal.json),
# so the screen, the page and the Burrow all use them at once. The board
# reports its whole cal.json and the raw points with its pushes ("calib"),
# only when something changed.
#
# Wiring (main.py):
#     calmode = calmode.CalMode(cal, moist_dry_v=MOIST_DRY_V, moist_wet_v=MOIST_WET_V)
#     reply hook: calmode.on_reply     push hook: calmode.push_fields
#     every sensor sweep: calmode.feed(dist=raw_mm, moist={"moist1": volts}, probes={rom_hex: raw_c})
#     screen while calmode.active(): calmode.lines()

import json
import time

LOCAL_MS = 5 * 60 * 1000       # the buttons' menu closes this long after the last press
TAKE_MS = 2000                 # DO IT: the middle reading of the next this-many ms
CFG_FILE = "calcfg.json"       # the page's last numbers, for the buttons
SILENT_MS = 5 * 60 * 1000      # no word from a Burrow this long: the mode ends by itself

DEFAULTS = {
    "dist_long_mm": 175,       # lid to the floor of an empty bin
    "dist_short_mm": 50,       # lid to the short target
    "ice_c": 0.0,              # what the ice water really is
    "moist_dry_min_v": 1.8,    # a probe reading at least this is dry in air
    "moist_wet_max_v": 1.3,    # a probe reading at most this is in water
    "do": ["dist", "temp", "moist"],
}


class Steady:
  """Mean of a reading once it has stayed within `tol` for `hold_ms`."""

  def __init__(self, tol, hold_ms, need=5):
    self.tol, self.hold_ms, self.need = tol, hold_ms, need
    self.reset()

  def reset(self):
    self.t0 = None
    self.n = 0

  def feed(self, v, now):
    if v is None:
      self.reset()
      return None
    if self.t0 is None or max(self.hi, v) - min(self.lo, v) > self.tol:
      self.t0, self.lo, self.hi, self.total, self.n = now, v, v, v, 1
      return None
    self.lo, self.hi = min(self.lo, v), max(self.hi, v)
    self.total += v
    self.n += 1
    if self.n >= self.need and time.ticks_diff(now, self.t0) >= self.hold_ms:
      return self.total / self.n
    return None


def _middle(xs):
  s = sorted(xs)
  return s[len(s) // 2]


class Button:
  """A push button from a pin to GND (internal pull-up). An interrupt notes
  the instant it goes down and the instant it comes up, so a quick tap is
  never missed however busy the main loop is; take() hands over one finished
  tap as (down, up) tick times. Bounce (a "tap" shorter than MIN_MS) is dropped."""

  MIN_MS = 25

  def __init__(self, pin):
    import machine
    self.pin = machine.Pin(pin, machine.Pin.IN, machine.Pin.PULL_UP)
    self._down = None            # when it went down (it is still down)
    self._tap = None             # the last finished tap: (down, up)
    try:
      self.pin.irq(trigger=machine.Pin.IRQ_FALLING | machine.Pin.IRQ_RISING, handler=self._on)
      self._irq = True
    except Exception:
      self._irq = False          # no interrupts here (the tests): take() watches the level itself

  def _on(self, pin):
    now = time.ticks_ms()
    if not self.pin.value():
      if self._down is None:
        self._down = now
    elif self._down is not None:
      if time.ticks_diff(now, self._down) >= self.MIN_MS:
        self._tap = (self._down, now)
      self._down = None          # shorter than MIN_MS: contact bounce (going down or coming up), not a tap

  def is_down(self):
    return not self.pin.value()

  def take(self):
    if not self._irq:
      self._on(self.pin)
    elif self._down is not None and self.pin.value() and time.ticks_diff(time.ticks_ms(), self._down) >= self.MIN_MS:
      self._on(self.pin)         # the release was lost in a bounce: it is up now
    t, self._tap = self._tap, None
    return t

  def clear(self):
    self._tap = None
    self._down = None if self.pin.value() else self._down


class Buttons:
  """The bin's two buttons. poll() gives "a" or "b" for a tap (when the
  button is let go), or "both" once when the two have been held together
  HOLD_MS. A tap never fires from a two-button hold: not while it builds up,
  and not from letting go afterwards (nothing counts until both are up and
  QUIET_MS has passed), so entering the calibrate menu cannot also step it."""

  HOLD_MS = 3000
  QUIET_MS = 500

  def __init__(self, pin_a, pin_b):
    self.a, self.b = Button(pin_a), Button(pin_b)
    self._both_at = None         # when both were first seen down
    self._fired = False
    self._chord = False          # a two-button hold is (or was just) going on
    self._quiet_until = None

  def poll(self):
    now = time.ticks_ms()
    da, db = self.a.is_down(), self.b.is_down()
    if da and db:
      self._chord = True
      self._quiet_until = None
      if self._both_at is None:
        self._both_at = now
      elif not self._fired and time.ticks_diff(now, self._both_at) >= self.HOLD_MS:
        self._fired = True
        return "both"
      return None
    self._both_at = None
    if self._chord:
      self.a.take(); self.b.take()               # whatever the hold left behind is thrown away
      if da or db:
        self._quiet_until = None                 # one finger still down
        return None
      if self._quiet_until is None:
        self._quiet_until = time.ticks_add(now, self.QUIET_MS)
        return None
      if time.ticks_diff(now, self._quiet_until) < 0:
        return None
      self._chord = self._fired = False
      self._quiet_until = None
      self.a.clear(); self.b.clear()
      return None
    ta, tb = self.a.take(), self.b.take()
    if ta and tb:
      return None                                # both tapped together, too briefly for a hold: nothing
    if ta and db or tb and da:
      return None                                # the other one is still down: the start of a hold
    return "a" if ta else ("b" if tb else None)


class CalMode:
  def __init__(self, cal, moist_dry_v=2.22, moist_wet_v=0.91, log=None, cfg_file=CFG_FILE):
    self.cal = cal
    self.cfg_file = cfg_file
    self.local = False           # True: the buttons' menu ("manual"), not the page
    self._local_n = 0
    self._local_at = 0
    self.item = 0                # where the menu is
    self._take = None            # DO IT in progress: [item, started, samples]
    self.said = ""               # the last DO IT's result, for the screen
    self.moist_dry_v, self.moist_wet_v = moist_dry_v, moist_wet_v
    self.log = log or (lambda *a: None)
    self.session = 0
    self.mode = "off"
    self.cfg = dict(DEFAULTS)
    try:
      with open(cfg_file) as f:
        self._take_cfg(json.load(f))
    except Exception:
      pass
    self.pts = {}                # raw points taken this session
    self.notes = {}              # sensor -> why its point was refused
    self.heard = time.ticks_ms()
    self.rev = 1                 # bumped when anything worth reporting changes
    self._sent = 0               # the rev the Burrow has
    self._pushed = 0
    self._dist = Steady(4, 5000)
    self._moist = {}
    self._probe = {}
    self.now = {}                # the latest raw readings, for the screen

  # ---- from the website, through a Burrow ------------------------------
  def on_reply(self, reply):
    self._sent = self._pushed
    c = reply.get("cal") if isinstance(reply, dict) else None
    self.heard = time.ticks_ms()
    if not isinstance(c, dict):
      if self.mode != "off" and not self.local:
        self._set_mode("off")
      return
    try:
      session = int(c.get("session") or 0)
    except (TypeError, ValueError):
      return
    mode = c.get("mode") if c.get("mode") in ("base", "short") else "off"   # "manual" is the buttons', never the page's
    if isinstance(c.get("cfg"), dict):
      before = dict(self.cfg)
      self._take_cfg(c["cfg"])
      if self.cfg != before:
        try:
          with open(self.cfg_file, "w") as f:
            json.dump(self.cfg, f)
        except Exception:
          pass
    if mode == "off" and self.local:
      return                     # the page has nothing on: the button's session carries on
    self.local = False
    if session != self.session:
      self._new_session(session)
    if mode != self.mode:
      self._set_mode(mode)

  def _take_cfg(self, cfg):
    for k, v in cfg.items():
      if k == "do":
        if isinstance(v, list):
          self.cfg["do"] = [x for x in v if x in ("dist", "temp", "moist")]
      elif k in DEFAULTS and isinstance(v, (int, float)) and not isinstance(v, bool):
        self.cfg[k] = v

  def _new_session(self, session):
    self.session = session
    self.pts, self.notes = {}, {}
    self._moist, self._probe = {}, {}
    self._dist.reset()
    self.rev += 1

  # ---- the board's own buttons ------------------------------------------
  def menu(self):
    """The menu's items: (key, label). Moisture 2 only if it is reading."""
    items = [("dist_long", "EMPTY %dmm" % self.cfg["dist_long_mm"]), ("dist_short", "SHORT %dmm" % self.cfg["dist_short_mm"]),
             ("ice", "ICE %sC" % self.cfg["ice_c"]), ("moist1_dry", "M1 DRY (air)"), ("moist1_wet", "M1 WET (water)")]
    if "moist2" in (self.now.get("moist") or {}):
      items += [("moist2_dry", "M2 DRY (air)"), ("moist2_wet", "M2 WET (water)")]
    return items + [("exit", "EXIT")]

  def button(self, which):
    """"open": the menu (both buttons held). "mode": the next item. "do": take
    the reading for the item showing (or leave, on EXIT). "exit": leave. A
    session the page runs is left alone."""
    if self.mode != "off" and not self.local:
      return
    self._local_at = time.ticks_ms()
    if which == "exit":
      if self.mode != "off":
        self.local = False
        self._set_mode("off")
      return
    if self.mode == "off":
      if which != "open":
        return
      self.local = True
      self._local_n += 1
      self._new_session(-self._local_n)        # negative: never one of the page's sessions
      self.item, self._take, self.said = 0, None, ""
      return self._set_mode("manual")
    if which == "open":
      return
    if which == "mode":
      self.item = (self.item + 1) % len(self.menu())
      self._take = None
      self.said = ""
    elif which == "do":
      key = self.menu()[self.item % len(self.menu())][0]
      if key == "exit":
        self.local = False
        return self._set_mode("off")
      self._take = [key, time.ticks_ms(), []]
      self.said = "hold still..."

  def _manual(self, dist, moist, probes, now):
    """DO IT: collect the item's reading for TAKE_MS, then use the middle one."""
    t = self._take
    if not t:
      return
    key = t[0]
    if key.startswith("dist"):
      v = dist
    elif key == "ice":
      v = dict((r, c) for r, c in probes.items() if c is not None) or None
    else:
      v = moist.get(key[:6])
    if v is not None:
      t[2].append(v)
    if time.ticks_diff(now, t[1]) < TAKE_MS:
      return
    self._take = None
    got = t[2]
    if len(got) < 3:
      self.said = "no reading!"
      return self._refuse(key, "no reading from the sensor")
    if key == "ice":
      ice, n = self.cfg["ice_c"], 0
      for rom in got[-1]:
        m = _middle([g[rom] for g in got if rom in g])
        if ice - 3 <= m <= ice + 4:
          self._keep("t:" + rom, m, rom, 1.0, ice - m)
          n += 1
      self.said = "saved %d probe%s" % (n, "" if n == 1 else "s") if n else "no probe is cold"
      if not n:
        self._refuse(key, "no probe reads near %s C" % ice)
      return
    m = _middle(got)
    why = self._take_dist(key, m) if key.startswith("dist") else self._take_moist(key[:6], key, m)
    if why:
      self.said = why[:16]
      self._refuse(key, why)
    else:
      self.said = "saved %s" % (("%d" % m) if key.startswith("dist") else ("%.2fV" % m))

  def _set_mode(self, mode):
    self.log("calibrate mode:", mode, "(session %d)" % self.session)
    self.mode = mode
    self._dist.reset()           # "short" must not reuse a reading from before the switch
    self.rev += 1

  def push_fields(self):
    d = {}
    if self.rev != self._sent:
      d["calib"] = {"s": self.session, "mode": self.mode, "data": self.cal.data,
                    "pts": self.pts, "notes": self.notes}
      self._pushed = self.rev
    return d

  def active(self):
    if self.mode != "off":
      now = time.ticks_ms()
      if self.local:
        if time.ticks_diff(now, self._local_at) > LOCAL_MS:
          self.local = False
          self._set_mode("off")    # nobody pressed anything for a while
      elif time.ticks_diff(now, self.heard) > SILENT_MS:
        self._set_mode("off")    # the Burrow went away mid-session
    return self.mode != "off"

  # ---- the readings ----------------------------------------------------
  def feed(self, dist=None, moist=None, probes=None):
    """Raw (uncalibrated) readings, every sensor sweep."""
    if not self.active():
      return
    now = time.ticks_ms()
    do = self.cfg.get("do") or []
    self.now = {"dist": dist, "moist": moist or {}, "probes": probes or {}}
    if self.mode == "manual":
      return self._manual(dist, moist or {}, probes or {}, now)
    if "dist" in do:
      self._feed_dist(dist, now)
    if "moist" in do:
      for pid, v in (moist or {}).items():
        self._feed_moist(pid, v, now)
    if "temp" in do:
      for rom, c in (probes or {}).items():
        self._feed_probe(rom, c, now)

  def _keep(self, key, raw, pid, scale, offset):
    self.pts[key] = round(raw, 2)
    self.notes.pop(key, None)
    self.cal.data[pid] = {"scale": round(scale, 6), "offset": round(offset, 4)}
    self.cal.save()
    self.rev += 1
    self.log("calibrated", pid, "from", key, "=", self.pts[key], "->", self.cal.data[pid])

  def _refuse(self, key, why):
    if self.notes.get(key) != why:
      self.notes[key] = why
      self.rev += 1
      self.log("calibrate:", key, "refused:", why)

  def _take_dist(self, key, m):
    """Use m as the empty or the short distance. Returns why not, or None."""
    long_mm, short_mm = self.cfg["dist_long_mm"], self.cfg["dist_short_mm"]
    if key == "dist_long":
      if not long_mm * 0.5 <= m <= long_mm * 2:
        return "reads %d, the empty bin is %d" % (m, long_mm)
      self._keep(key, m, "distance", 1.0, long_mm - m)
      return None
    first = self.pts.get("dist_long")
    if first is None:
      return "EMPTY first"
    if first - m < (long_mm - short_mm) * 0.35:
      return "reads %d: like the empty bin (%d)" % (m, first)
    scale = (long_mm - short_mm) / (first - m)
    if not 0.5 <= scale <= 2.0:
      return "reads %d empty and %d short: not a usable line" % (first, m)
    self._keep(key, m, "distance", scale, long_mm - scale * first)
    return None

  def _feed_dist(self, raw, now):
    long_mm, short_mm = self.cfg["dist_long_mm"], self.cfg["dist_short_mm"]
    key = "dist_long" if self.mode == "base" else "dist_short"
    if key in self.pts or long_mm <= short_mm:
      return
    m = self._dist.feed(raw, now)
    if m is None:
      return
    self._dist.reset()
    first = self.pts.get("dist_long")
    if key == "dist_short" and first is not None and first - m < (long_mm - short_mm) * 0.35:
      return                     # still looking at the empty bin: keep waiting
    why = self._take_dist(key, m)
    if why:
      self._refuse(key, "no empty-bin point this session" if why == "EMPTY first" else why)

  def _take_moist(self, pid, key, m):
    dry = m if key.endswith("_dry") else self.pts.get(pid + "_dry", self.moist_dry_v)
    wet = m if key.endswith("_wet") else self.pts.get(pid + "_wet", self.moist_wet_v)
    if dry - wet < 0.3:
      return "dry %.2f V and wet %.2f V are too close" % (dry, wet)
    scale = 100.0 / (wet - dry)
    self._keep(key, m, pid, scale, -scale * dry)
    return None

  def _feed_moist(self, pid, v, now):
    if pid + "_dry" in self.pts and pid + "_wet" in self.pts:
      return
    st = self._moist.get(pid)
    if st is None:
      st = self._moist[pid] = Steady(0.04, 5000)
    m = st.feed(v, now)
    if m is None:
      return
    st.reset()
    if m >= self.cfg["moist_dry_min_v"]:
      key = pid + "_dry"
    elif m <= self.cfg["moist_wet_max_v"]:
      key = pid + "_wet"
    else:
      return
    if key in self.pts:
      return
    why = self._take_moist(pid, key, m)
    if why:
      self._refuse(key, why)

  def _feed_probe(self, rom, c, now):
    key = "t:" + rom
    if key in self.pts:
      return
    st = self._probe.get(rom)
    if st is None:
      st = self._probe[rom] = Steady(0.15, 20000)
    m = st.feed(c, now)
    if m is None:
      return
    st.reset()
    ice = self.cfg["ice_c"]
    if not ice - 3 <= m <= ice + 4:
      return                     # room temperature: not in the ice water
    self._keep(key, m, rom, 1.0, ice - m)

  # ---- the screen ------------------------------------------------------
  def lines(self):
    """OLED rows (16 characters) while the mode is on."""
    do = self.cfg.get("do") or []
    d = self.now.get("dist")
    if self.mode == "manual":
      key, label = self.menu()[self.item % len(self.menu())]
      if key.startswith("dist"):
        live = "now --" if d is None else "now %d mm" % d
      elif key == "ice":
        cs = [c for c in (self.now.get("probes") or {}).values() if c is not None]
        live = "now " + " ".join("%.1f" % c for c in cs[:3]) if cs else "now --"
      elif key == "exit":
        live = ""
      else:
        v = (self.now.get("moist") or {}).get(key[:6])
        live = "now --" if v is None else "now %.2f V" % v
      return [r[:16] for r in ("CAL BY HAND", "> " + label, live, self.said, "", "A:next  B:do it")]   # both 3 s: out
    rows = ["CAL: SHORT DIST" if self.mode == "short" else "CALIBRATE"]
    if "dist" in do:
      for key, label, true in (("dist_long", "EMPTY", self.cfg["dist_long_mm"]),
                               ("dist_short", "SHORT", self.cfg["dist_short_mm"])):
        if key in self.pts:
          rows.append("%s ok %d>%d" % (label, self.pts[key], true))
        elif key == "dist_short" and "dist_long" not in self.pts and self.mode == "short":
          rows.append("SHORT: EMPTY 1st")
        elif key in self.notes:
          rows.append("%s ?? %s" % (label, "--" if d is None else "%d" % d))
        elif (key == "dist_long") == (self.mode == "base"):
          rows.append("%s wait %s" % (label, "--" if d is None else "%d" % d))
    if "temp" in do and self.now.get("probes"):
      roms = self.now["probes"]
      done = sum(1 for r in roms if "t:" + r in self.pts)
      cold = [c for r, c in roms.items() if c is not None and "t:" + r not in self.pts]
      rows.append("ICE %d/%d" % (done, len(roms)) + (" %.1fC" % min(cold) if cold else " done"))
    if "moist" in do:
      for pid in sorted(self.now.get("moist") or {}):
        v = self.now["moist"][pid]
        rows.append("%s D:%s W:%s" % ("M" + pid[-1], "ok" if pid + "_dry" in self.pts else "--",
                                      "ok" if pid + "_wet" in self.pts else "--")
                    + ("" if v is None else " %.1f" % v))
    return [r[:16] for r in rows[:7]]
