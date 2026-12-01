# Sensor jig: hot-swap test for soldered sensors

One Pico, two sockets. Plug a sensor in, read the LED, unplug, next.

    tools/jig/run.py                 # simple test, both stations live, results logged
    tools/jig/run.py --summary       # pass/fail counts and every failure with its reason
    tools/jig/run.py --targets 150,50          # card test at known distances (calibration, later)
    tools/jig/run.py --mode bath --bath-c 0    # all temp probes in ice water (calibration, later)

**Simple test (the default).** Distance: the chip must start and measure something;
point it at anything within a metre. If nothing is in range the display says
`WAVE A HAND` and it passes on the first five good readings (unplugged before
that = FAIL, usually the lens film). Then the distance is live in big digits.
Temperature: the probe must answer, be powered, read cleanly and sensibly; then
its temperature is live on the bottom line, next to the distance.

LED: steady on while measuring, then **steady = PASS**, **slow blink = WARN**,
**fast blink = FAIL**; a blip every 2 s = ready. The terminal names the joint.

## Wiring

| Station | Jig socket | Pico |
|---|---|---|
| Distance (VL53L0X / VL53L1X) | VIN, GND, SDA, SCL | 3V3, GND, GP0, GP1 |
| optional | XSHUT, GPIO1 | any two free pins, `--xshut N --gpio1 N` |
| Soil temperature (DS18B20) | red, black, data | 3V3, GND, GP22 **+ 4.7k GP22 to 3V3** |

- Display (SSD1306): found on GP0/GP1, GP4/GP5, GP2/GP3 or GP20/GP21. It shows
  the verdict with a short reason per station, and the distance live in big
  digits while a tested sensor stays plugged in (fastest VL53L0X budget, 20 ms).
- With the display on GP0/GP1 (shared with the sensor) an open SDA/SCL joint
  looks like an empty socket: nothing within 3 s = bad joint. With the display
  on GP4/GP5 the jig names the joint (it reads the sensor board's own pullups).
- Card test only: a flat white card, square to the sensor, at 150 mm; a second
  card that flips in at 50 mm. The order alternates per sensor (far-near, then
  near-far), so it is one flip per sensor. The LED blinks while it waits for the flip.
- Temperature: leave one known-good probe plugged in **before starting**; it is the
  reference. Plug sensors in ground first if the socket lets you.

## What it catches

Distance: open SDA or SCL joint, a line bridged to GND, SDA bridged to SCL,
SDA/SCL swapped, a silent or wrong chip, lens film left on (no valid shots),
noisy readings, contact lost mid-test, and a unit that reads differently from
the rest of the batch. Not visible: an open VIN or GND joint (nothing happens).

Temperature: open red wire (parasite power, 85.0), garbled reads, data shorted
or probe reversed, wrong chip, wrong resolution, a reading far from the
reference. Clone chips are noted, not failed. Not visible: an open data or
black wire (nothing happens).

## Calibration

- Distance sensors have no serial number, so nothing is kept per unit. The
  summary gives the batch median as one line (`"distance": {"scale", "offset"}`,
  the cal.json form) and says how far the worst unit is from it. The mount and
  the bin still move the zero: this is a starting default, not the final number.
- Temperature probes do have an id (the ROM), so a per-probe offset is possible.
  Hot-swap readings are not good enough for that (a handled probe is warm for
  minutes); use bath mode with every probe on the wire in one cup.

Tests: `micropython tools/picotest/test_jig.py` and `python3 tools/jig/test_run.py`.
