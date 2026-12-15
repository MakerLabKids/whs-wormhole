// Generates branded SVG wiring diagrams for every Pico demo, one per
// project, into docs/wiring/. Pure string SVG, no dependencies.
//
//   node tools/gen-wiring.js
//
// The Pico 2 W shares the standard 40-pin Pico header. Each diagram
// shows the board, shared 3V3 / GND power rails, the always-present
// OLED, and that project's sensor or actuator, wired exactly as the
// project README. Signal wires each get their own vertical lane so no
// two wires overlap.

const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "docs", "wiring");
fs.mkdirSync(OUT, { recursive: true });

const C = {
  blue: "#2E7DBC", green: "#7CB342", orange: "#E8762C", yellow: "#C99A1E",
  navy: "#1B3A5C", ink: "#222A35", light: "#F4F7FA", gray: "#6B7280",
  board: "#1B5E20", boardEdge: "#0E3D12", pad: "#C9A227", padHole: "#5C4A00",
  padOff: "#AEB6BF",
};
// Class wiring convention (one source of truth). I2C follows the STEMMA QT / Qwiic cables
// (Adafruit, SparkFun): black GND, red 3V3, blue SDA, yellow SCL (2026-11-01; was green/white).
//   red    = 3V3 power        black = GND
//   red with a white stripe = 5V / VBUS: still a red wire in your hand, drawn striped (and its
//            ends with a white dot) so it is never mistaken for the 3V3 red (2026-12-03; was orange)
//   blue   = I2C SDA (data)   yellow = I2C SCL (clock)
//   yellow = also a probe's own signal wire: the DS18B20 and the capacitive soil sensor both
//            come with a red / black / yellow cable, so the drawing matches the wire in your hand
//   green  = a lone signal (an analog output, a digital pin)
const W = {
  pwr: "#C62828", gnd: "#1B1B1B", sda: "#1E64B4", scl: "#F2C400",
  sig: "#43A047", vbus: "#C62829", probe: "#F2C400",   // vbus: a hair off pwr on purpose, so wire() and dot() can tell the two apart
};
const CASING = "#8B949C";  // outline under light (yellow) wires

const FUNC = {
  1: "GP0", 2: "GP1", 3: "GND", 4: "GP2", 5: "GP3", 6: "GP4", 7: "GP5",
  8: "GND", 9: "GP6", 10: "GP7", 11: "GP8", 12: "GP9", 13: "GND",
  14: "GP10", 15: "GP11", 16: "GP12", 17: "GP13", 18: "GND", 19: "GP14",
  20: "GP15", 21: "GP16", 22: "GP17", 23: "GND", 24: "GP18", 25: "GP19",
  26: "GP20", 27: "GP21", 28: "GND", 29: "GP22", 30: "RUN", 31: "GP26",
  32: "GP27", 33: "AGND", 34: "GP28", 35: "VREF", 36: "3V3", 37: "3V3EN",
  38: "GND", 39: "VSYS", 40: "VBUS",
};
const ADC = { 31: "ADC0", 32: "ADC1", 34: "ADC2" };

const BX = 118, BY = 104, BW = 152, BH = 476;
const ROW_Y0 = BY + 34, PITCH = 22;
const PAD_L = BX + 14, PAD_R = BX + BW - 14;
const EXIT_L = BX, EXIT_R = BX + BW;

function pin(p) {
  let row, x;
  if (p <= 20) { row = p - 1; x = PAD_L; }
  else { row = 40 - p; x = PAD_R; }
  return { x, y: ROW_Y0 + row * PITCH, side: p <= 20 ? "L" : "R" };
}

const RAIL_PWR = 298, RAIL_GND = 330, RAIL_TOP = 120;
const DEV_X = 452, DEV_W = 150;

// per-diagram wire-lane allocators
let CH, TOPY, USED, RAIL_MAXY;
function reset(usedPins) {
  CH = RAIL_GND + 20;   // first vertical signal lane, right of the rails
  TOPY = 64;            // first horizontal lane above the board
  USED = new Set(usedPins);
  RAIL_MAXY = Math.max(pin(36).y, pin(38).y);
}
function nextCH() { const x = CH; CH += 13; return x; }
function nextTOP() { const y = TOPY; TOPY += 12; return y; }

function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
function text(x, y, s, o = {}) {
  const { size = 12, color = C.ink, bold = false, anchor = "start", italic = false, halo = false } = o;
  const h = halo ? ' stroke="#FFFFFF" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round"' : "";
  return `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}"`
    + ` fill="${color}" text-anchor="${anchor}"${bold ? ' font-weight="bold"' : ""}`
    + `${italic ? ' font-style="italic"' : ""}${h}>${esc(s)}</text>`;
}
const CASED = () => [W.scl, W.probe];  // light colors that need an outline on white
function wire(pts, color, width = 3.5) {
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" ");
  let s = "";
  if (CASED().includes(color)) {
    s += `<path d="${d}" fill="none" stroke="${CASING}" stroke-width="${width + 2.6}"`
      + ` stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  s += `<path d="${d}" fill="none" stroke="${color}" stroke-width="${color === W.vbus ? width + 1.8 : width}"`
    + ` stroke-linejoin="round" stroke-linecap="round"/>`;
  if (color === W.vbus) {   // 5V: a white body with a red line down the middle
    s += `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-width="${width - 0.2}" stroke-linejoin="round" stroke-linecap="round"/>`
      + `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width * 0.36}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  return s;
}
// a filled triangle arrowhead: tip AT (x,y), pointing along (dx,dy)
function arrowhead(x, y, dx, dy, len, color) {
  const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux;
  const bx = x - ux * len, by = y - uy * len, w = len * 0.5;
  return `<path d="M${x} ${y} L${bx + px * w} ${by + py * w} L${bx - px * w} ${by - py * w} z" fill="${color}"/>`;
}
function dot(x, y, color) {
  const ring = CASED().includes(color) ? ` stroke="${CASING}" stroke-width="1.6"` : "";
  return `<circle cx="${x}" cy="${y}" r="4.2" fill="${color}"${ring}/>` + (color === W.vbus ? `<circle cx="${x}" cy="${y}" r="1.6" fill="#FFFFFF"/>` : "");
}

function drawPico() {
  let s = `<rect x="${BX}" y="${BY}" width="${BW}" height="${BH}" rx="12"`
    + ` fill="${C.board}" stroke="${C.boardEdge}" stroke-width="2"/>`;
  s += `<rect x="${BX + BW / 2 - 22}" y="${BY - 13}" width="44" height="17" rx="4"`
    + ` fill="#9AA5AD" stroke="#6B7680" stroke-width="1.5"/>`;
  s += text(BX + BW / 2, BY + 20, "Pico 2 W", { size: 11, color: "#C7E0C9", anchor: "middle", bold: true });
  for (let p = 1; p <= 40; p++) {
    const { x, y } = pin(p);
    const used = USED.has(p);
    // GROUND pads are SQUARE on the real Pico, everything else is ROUND.
    // It is the best landmark for counting pins, so match it exactly.
    if (FUNC[p] === "GND" || FUNC[p] === "AGND") {
      s += `<rect x="${x - 7}" y="${y - 7}" width="14" height="14" rx="1"`
        + ` fill="${used ? C.pad : C.padOff}" stroke="${C.boardEdge}" stroke-width="1"/>`;
    } else {
      s += `<circle cx="${x}" cy="${y}" r="7.2"`
        + ` fill="${used ? C.pad : C.padOff}" stroke="${C.boardEdge}" stroke-width="1"/>`;
    }
    s += `<circle cx="${x}" cy="${y}" r="3" fill="${used ? C.padHole : "#7E8791"}"/>`;
    const inX = p <= 20 ? x + 13 : x - 13;
    const anchor = p <= 20 ? "start" : "end";
    s += text(inX, y + 4, FUNC[p], { size: 10.5, color: "#EAF4EB", bold: used, anchor });
    if (ADC[p]) {
      const ax = p <= 20 ? inX + 34 : inX - 34;
      s += text(ax, y + 4, ADC[p], { size: 8, color: "#A6C4A8", anchor });
    }
  }
  return s;
}

// Pin numbers are drawn LAST (see diagram()) so they sit ON TOP of the
// wires: the connected pins are the ones you most need to read, and their
// own wires would otherwise bury the number. Halo keeps them legible.
function drawPinNumbers() {
  let s = "";
  for (let p = 1; p <= 40; p++) {
    const { x, y } = pin(p);
    const used = USED.has(p);
    const numX = p <= 20 ? x - 20 : x + 20;   // pushed clear of the board edge
    s += text(numX, y + 3.5, p, { size: 9, color: used ? C.ink : "#3B4756", anchor: p <= 20 ? "end" : "start", bold: used, halo: true });
  }
  return s;
}

function drawRails() {
  const bot = RAIL_MAXY + 16;
  let s = wire([[RAIL_PWR, RAIL_TOP], [RAIL_PWR, bot]], W.pwr, 5);
  s += wire([[RAIL_GND, RAIL_TOP], [RAIL_GND, bot]], W.gnd, 5);
  s += text(RAIL_PWR, RAIL_TOP - 8, "3V3", { size: 11, color: W.pwr, anchor: "middle", bold: true });
  s += text(RAIL_GND, RAIL_TOP - 8, "GND", { size: 11, color: W.gnd, anchor: "middle", bold: true });
  const p36 = pin(36), p38 = pin(38);
  s += wire([[EXIT_R, p36.y], [RAIL_PWR, p36.y]], W.pwr) + dot(EXIT_R, p36.y, W.pwr);
  s += wire([[EXIT_R, p38.y], [RAIL_GND, p38.y]], W.gnd) + dot(EXIT_R, p38.y, W.gnd);
  return s;
}

// rail tap: horizontal from a rail to a device pin
function tap(railX, dp, color) {
  if (dp.y > RAIL_MAXY) RAIL_MAXY = dp.y;
  return wire([[railX, dp.y], [dp.x, dp.y]], color) + dot(dp.x, dp.y, color);
}
// signal wire from a Pico pin to one device pin, on its own lane
function sig(pinNum, dp, color) {
  const pp = pin(pinNum), cx = nextCH();
  let pts, start;
  if (pp.side === "L") {
    const ty = nextTOP(), lx = EXIT_L - (10 + (TOPY - 70));
    pts = [[EXIT_L, pp.y], [lx, pp.y], [lx, ty], [cx, ty], [cx, dp.y], [dp.x, dp.y]];
    start = [EXIT_L, pp.y];
  } else {
    pts = [[EXIT_R, pp.y], [cx, pp.y], [cx, dp.y], [dp.x, dp.y]];
    start = [EXIT_R, pp.y];
  }
  return wire(pts, color) + dot(start[0], start[1], color) + dot(dp.x, dp.y, color);
}
// shared bus: one Pico pin feeding several device pins from one lane.
// Left-side pins route up over the board; right-side pins go straight
// out to their lane.
function bus(pinNum, dps, color) {
  const pp = pin(pinNum), cx = nextCH();
  let s;
  if (pp.side === "L") {
    const ty = nextTOP();
    const lx = EXIT_L - (10 + (TOPY - 70));
    s = wire([[EXIT_L, pp.y], [lx, pp.y], [lx, ty], [cx, ty]], color) + dot(EXIT_L, pp.y, color);
    const maxY = Math.max(...dps.map(d => d.y));
    s += wire([[cx, ty], [cx, maxY]], color);
  } else {
    s = wire([[EXIT_R, pp.y], [cx, pp.y]], color) + dot(EXIT_R, pp.y, color);
    const minY = Math.min(...dps.map(d => d.y), pp.y);
    const maxY = Math.max(...dps.map(d => d.y), pp.y);
    s += wire([[cx, minY], [cx, maxY]], color);
  }
  for (const d of dps) s += wire([[cx, d.y], [d.x, d.y]], color) + dot(d.x, d.y, color);
  return s;
}

// ---- resistors with real color bands --------------------------------
const BAND_HEX = ["#1B1B1B", "#7B4A12", "#C62828", "#F57C00", "#F2C400",
                  "#3B8C3F", "#1E64B4", "#7E2AA8", "#8E8E8E", "#FAFAFA"];
const BAND_NAME = ["black", "brown", "red", "orange", "yellow",
                   "green", "blue", "violet", "grey", "white"];
const GOLD = "#C9A227";

function bandDigits(ohms) {
  let mult = 0, v = ohms;
  while (v >= 100) { v /= 10; mult++; }
  v = Math.round(v);
  return [Math.floor(v / 10), v % 10, mult];   // 2 digits + multiplier
}
// 4-band (5%) name string, e.g. "yellow violet red gold"
function bandWords(ohms) {
  const [a, b, m] = bandDigits(ohms);
  return `${BAND_NAME[a]} ${BAND_NAME[b]} ${BAND_NAME[m]} gold`;
}
// 5-band (1%) name string: 3 digits + multiplier + brown
function bandWords5(ohms) {
  const [a, b, m] = bandDigits(ohms);
  return `${BAND_NAME[a]} ${BAND_NAME[b]} black ${BAND_NAME[m - 1]} brown`;
}
// Tan resistor body with its actual 4 bands. vertical=true stands it up.
function resistorGlyph(x, y, w, h, ohms, vertical) {
  const [a, b, m] = bandDigits(ohms);
  const cols = [BAND_HEX[a], BAND_HEX[b], BAND_HEX[m], GOLD];
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3"`
    + ` fill="#E9D9B6" stroke="${C.ink}" stroke-width="1.3"/>`;
  cols.forEach((c, i) => {
    const f = 0.16 + i * 0.2;
    if (vertical) {
      s += `<rect x="${x + 1}" y="${y + h * f}" width="${w - 2}" height="${Math.max(3, h * 0.09)}" fill="${c}"/>`;
    } else {
      s += `<rect x="${x + w * f}" y="${y + 1}" width="${Math.max(3, w * 0.09)}" height="${h - 2}" fill="${c}"/>`;
    }
  });
  return s;
}

function deviceBox(x, y, w, h, title, sub, accent, dashed) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${dashed ? "#FFFFFF" : C.light}"`
    + ` stroke="${accent}" stroke-width="2.5"${dashed ? ' stroke-dasharray="6 4"' : ""}/>`;
  if (!dashed) {
    s += `<path d="M${x} ${y + 9} q0 -9 9 -9 h${w - 18} q9 0 9 9 v17 h-${w} z" fill="${accent}"/>`;
    s += text(x + w / 2, y + 18, title, { size: 13, color: "#FFFFFF", anchor: "middle", bold: true });
  } else {
    s += text(x + w / 2, y + 17, title, { size: 12, color: C.gray, anchor: "middle", bold: true });
  }
  if (sub) s += text(x + w / 2, y + h + 14, sub, { size: 9.5, color: C.gray, anchor: "middle", italic: true });
  return s;
}
function devPin(x, y, name) {
  return text(x + 8, y + 3.5, name, { size: 9.5, color: C.ink, bold: true });
}

// The always-present OLED, top-right. Returns its pin coordinates.
let OLED_PINS;
function drawOLED() {
  const x = DEV_X, y = 116, w = DEV_W, h = 96;
  let s = deviceBox(x, y, w, h, "OLED", "0x3C", C.blue);
  const p = {
    VCC: { x, y: y + 40 }, GND: { x, y: y + 56 },
    SDA: { x, y: y + 72 }, SCL: { x, y: y + 88 },
  };
  s += devPin(x, p.VCC.y, "VCC") + devPin(x, p.GND.y, "GND")
    + devPin(x, p.SDA.y, "SDA") + devPin(x, p.SCL.y, "SCL");
  OLED_PINS = p;
  return s;
}

// ---- diagram assembly ----------------------------------------------
function diagram(title, sub, usedPins, bodyFn, legend) {
  reset(usedPins);
  const body = drawOLED() + bodyFn();   // side effects: RAIL_MAXY, OLED_PINS, lanes
  let inner = drawPico() + drawRails() + body + drawPinNumbers();
  let head = text(40, 36, title, { size: 22, color: C.navy, bold: true })
    + text(40, 55, sub, { size: 12.5, color: C.gray });
  const lx = 648, ly = 128;
  let leg = `<rect x="${lx - 14}" y="${ly - 24}" width="378" height="${30 + legend.length * 23}" rx="9"`
    + ` fill="#FFFFFF" stroke="#E1E8EF" stroke-width="1.5"/>`;
  leg += text(lx, ly - 6, "Connections", { size: 13, color: C.navy, bold: true });
  legend.forEach((r, i) => {
    const yy = ly + 18 + i * 23;
    if (!r.color) {   // text-only row (e.g. resistor band names)
      leg += text(lx, yy, r.text, { size: 11, color: C.ink });
      return;
    }
    if (CASED().includes(r.color)) {
      leg += `<line x1="${lx}" y1="${yy - 4}" x2="${lx + 26}" y2="${yy - 4}" stroke="${CASING}" stroke-width="6.6" stroke-linecap="round"/>`;
    }
    leg += `<line x1="${lx}" y1="${yy - 4}" x2="${lx + 26}" y2="${yy - 4}" stroke="${r.color}" stroke-width="4" stroke-linecap="round"/>`;
    leg += text(lx + 34, yy, r.text, { size: 11.5, color: C.ink });
  });
  let foot = text(40, 676, "Maker Lab Kids  ·  Pico 2 W  ·  numbers outside the board are physical header pins", { size: 10.5, color: C.gray })
    + text(1000, 676, "MakerLabKids.com", { size: 10.5, color: C.blue, anchor: "end", bold: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 700" font-family="Arial, Helvetica, sans-serif">`
    + `<rect width="1040" height="700" fill="#FFFFFF"/>` + head + inner + leg + foot + `</svg>`;
}

// I2C body: OLED + sensor share SDA/SCL and the rails
// pwr: the power pin as printed on the board (Adafruit BME280 / VL53 boards say VIN)
function bodyI2C(title, addr, accent, pwr = "VCC") {
  const x = DEV_X, y = 258, w = DEV_W, h = 96;
  let s = deviceBox(x, y, w, h, title, addr, accent);
  const p = {
    VCC: { x, y: y + 40 }, GND: { x, y: y + 56 },
    SDA: { x, y: y + 72 }, SCL: { x, y: y + 88 },
  };
  s += devPin(x, p.VCC.y, pwr) + devPin(x, p.GND.y, "GND")
    + devPin(x, p.SDA.y, "SDA") + devPin(x, p.SCL.y, "SCL");
  s += tap(RAIL_PWR, OLED_PINS.VCC, W.pwr) + tap(RAIL_GND, OLED_PINS.GND, W.gnd);
  s += tap(RAIL_PWR, p.VCC, W.pwr) + tap(RAIL_GND, p.GND, W.gnd);
  s += bus(1, [OLED_PINS.SDA, p.SDA], W.sda);
  s += bus(2, [OLED_PINS.SCL, p.SCL], W.scl);
  return s;
}
// OLED-only I2C plumbing (for analog projects)
function oledI2C() {
  let s = tap(RAIL_PWR, OLED_PINS.VCC, W.pwr) + tap(RAIL_GND, OLED_PINS.GND, W.gnd);
  s += bus(1, [OLED_PINS.SDA], W.sda) + bus(2, [OLED_PINS.SCL], W.scl);
  return s;
}

const projects = {};
const i2cLegend = (pwrName) => [
  { color: W.pwr, text: pwrName === "VCC" ? "3V3 (pin 36) -> red rail -> each VCC" : `3V3 (pin 36) -> red rail -> OLED VCC + sensor ${pwrName}` },
  { color: W.gnd, text: "GND (pin 38) -> black rail -> each GND" },
  { color: W.sda, text: "SDA: GP0 (pin 1) -> OLED + sensor" },
  { color: W.scl, text: "SCL: GP1 (pin 2) -> OLED + sensor" },
];

projects["display"] = () => diagram(
  "display wiring", "the OLED screen alone: the same four wires every I2C part shares",
  [1, 2, 36, 38], () => oledI2C(), [
    { color: W.pwr, text: "VCC -> 3V3 (pin 36) via the red rail" },
    { color: W.gnd, text: "GND -> GND (pin 38) via the black rail" },
    { color: W.sda, text: "SDA -> GP0 (pin 1)" },
    { color: W.scl, text: "SCL -> GP1 (pin 2)" },
    { text: "every sensor diagram starts from this" },
  ]);

projects["distance-station"] = () => diagram(
  "distance-station wiring", "VL53L0X laser distance + OLED on the shared I2C bus",
  [1, 2, 36, 38], () => bodyI2C("VL53L0X", "0x29", C.orange, "VIN"), i2cLegend("VIN"));

projects["distance-vl53l1x"] = () => diagram(
  "distance-vl53l1x wiring", "VL53L1X long-range distance + OLED on the shared I2C bus",
  [1, 2, 36, 38], () => bodyI2C("VL53L1X", "0x29", C.orange, "VIN"), i2cLegend("VIN"));

projects["bme280"] = () => diagram(
  "BME280 Air Sensor", "Wiring: temperature / humidity / pressure + OLED on the shared I2C bus",
  [1, 2, 36, 38], () => bodyI2C("BME280", "0x76 / 0x77", C.green, "VIN"), i2cLegend("VIN"));

projects["light-lux"] = () => diagram(
  "light-lux wiring", "BH1750 lux sensor + OLED on the shared I2C bus",
  [1, 2, 36, 38], () => bodyI2C("BH1750", "0x23", C.yellow), i2cLegend("VCC"));

function analog(title, sub, adcPin, accent, outName, color = W.sig) {
  const x = DEV_X, y = 262, w = DEV_W, h = 92;
  let s = deviceBox(x, y, w, h, title, sub, accent);
  const p = { VCC: { x, y: y + 42 }, GND: { x, y: y + 60 }, OUT: { x, y: y + 78 } };
  s += devPin(x, p.VCC.y, "VCC") + devPin(x, p.GND.y, "GND") + devPin(x, p.OUT.y, outName);
  s += oledI2C();
  s += tap(RAIL_PWR, p.VCC, W.pwr) + tap(RAIL_GND, p.GND, W.gnd);
  s += sig(adcPin, p.OUT, color);
  return s;
}
projects["soil-moisture"] = () => diagram(
  "soil-moisture wiring", "Capacitive soil sensor (analog) + OLED",
  [1, 2, 31, 36, 38], () => analog("Soil moisture", "capacitive v1.2", 31, C.orange, "AOUT", W.probe),
  [
    { color: W.probe, text: "yellow AOUT -> GP26 (pin 31, ADC0)" },
    { color: W.pwr, text: "3V3 (pin 36) -> VCC (OLED + sensor)" },
    { color: W.gnd, text: "GND (pin 38) -> GND (OLED + sensor)" },
    { color: W.sda, text: "OLED SDA/SCL on GP0 / GP1 (pins 1, 2)" },
  ]);
projects["sound"] = () => diagram(
  "sound wiring", "MAX9814 microphone amp (analog) + OLED",
  [1, 2, 32, 36, 38], () => analog("MAX9814", "GAIN floating = 60dB", 32, C.blue, "OUT"),
  [
    { color: W.sig, text: "OUT -> GP27 (pin 32, ADC1)" },
    { color: W.pwr, text: "3V3 (pin 36) -> VDD (OLED + sensor)" },
    { color: W.gnd, text: "GND (pin 38) -> GND (OLED + sensor)" },
    { color: W.sda, text: "OLED SDA/SCL on GP0 / GP1 (pins 1, 2)" },
  ]);

projects["light-basic"] = () => diagram(
  "light-basic wiring", "GL5528 photoresistor divider: 3V3 - LDR - GP28 - 10k - GND, + OLED",
  [1, 2, 34, 36, 38], () => {
    let s = oledI2C();
    const GX = DEV_X + 54, GW = 24;                 // divider column
    const ldrTop = 244, ldrH = 54, ldrBot = ldrTop + ldrH;
    const resTop = 320, resH = 54, resBot = resTop + resH;
    const junc = (ldrBot + resTop) / 2;             // the shared node = GP28 row

    // 3V3 rail -> top of the LDR
    s += tap(RAIL_PWR, { x: GX, y: ldrTop }, W.pwr);

    // the LDR (photoresistor): a body with a serpentine + light arrows
    s += `<rect x="${GX - GW / 2}" y="${ldrTop}" width="${GW}" height="${ldrH}" rx="4" fill="#E9D9B6" stroke="${C.ink}" stroke-width="1.3"/>`;
    s += `<path d="M${GX - 7} ${ldrTop + 12} h14 v9 h-14 v9 h14 v9 h-14" fill="none" stroke="${C.orange}" stroke-width="1.7"/>`;
    for (const yy of [ldrTop + 15, ldrTop + 33]) {   // two light rays pointing INTO the LDR
      const ex = GX + GW / 2 + 4, ey = yy, sx = ex + 23, sy = ey - 18;
      const dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy);
      s += wire([[sx, sy], [ex, ey]], C.yellow, 2);
      // tip pokes ~3px past the line end so the line cannot blunt the point
      s += arrowhead(ex + dx / L * 3, ey + dy / L * 3, dx, dy, 9, C.yellow);
    }
    s += text(GX + GW / 2 + 40, ldrTop + 20, "GL5528", { size: 10.5, color: C.ink, bold: true });
    s += text(GX + GW / 2 + 40, ldrTop + 33, "LDR", { size: 10.5, color: C.ink, bold: true });

    // LDR bottom -> junction -> 10k top (one vertical wire)
    s += wire([[GX, ldrBot], [GX, resTop]], C.ink, 2.5);
    s += dot(GX, junc, W.sig);
    // junction taps out to GP28 (the ADC reads this node)
    s += sig(34, { x: GX, y: junc }, W.sig);
    s += text(GX + 12, junc - 5, "junction = the GP28 row", { size: 9.5, color: C.ink, italic: true });

    // the 10k, with real color bands
    s += resistorGlyph(GX - GW / 2, resTop, GW, resH, 10000, true);
    s += text(GX + GW / 2 + 8, resTop + resH / 2 + 3, "10k", { size: 10.5, color: C.ink, bold: true });

    // 10k bottom -> GND rail
    s += tap(RAIL_GND, { x: GX, y: resBot }, W.gnd);
    return s;
  },
  [
    { color: W.pwr, text: "3V3 (pin 36) -> top of the LDR" },
    { color: W.sig, text: "LDR/10k junction -> GP28 (pin 34, ADC2)" },
    { color: W.gnd, text: "GND (pin 38) -> bottom of the 10k" },
    { text: "the junction is NOT a wire: it is just the" },
    { text: "breadboard row GP28 plugs into (LDR low" },
    { text: "leg + 10k high leg both land there)" },
    { color: W.sda, text: "OLED SDA/SCL on GP0 / GP1 (pins 1, 2)" },
    { text: "brighter light -> LDR drops -> GP28 rises" },
  ]);

// shared: the banded 4.7k pullup from a DATA line up to the 3V3 rail
// The 4.7k PULL-UP, standing between the probe's red 3V3 line (above) and its yellow DATA line
// (below), right beside the probe, with nothing else between those two lines: it reads as
// "data to 3V3", never as going to GND (the old drawing sat it on the black line).
function pullup47(vccY, dataY, callout = true, labelRight = false) {
  const rx = DEV_X - 40, bodyH = Math.min(30, dataY - vccY - 12), by = (vccY + dataY) / 2 - bodyH / 2;
  let s = wire([[rx, vccY], [rx, by]], "#9AA3AD", 2.4) + wire([[rx, by + bodyH], [rx, dataY]], "#9AA3AD", 2.4);
  s += resistorGlyph(rx - 7, by, 14, bodyH, 4700, true);
  s += dot(rx, vccY, W.pwr) + dot(rx, dataY, W.probe);
  s += labelRight ? text(rx + 12, by + bodyH / 2 + 4, "4.7k", { size: 11, color: C.ink, bold: true, halo: true })
    : text(rx - 12, by + bodyH / 2 + 4, "4.7k", { size: 11, color: C.ink, anchor: "end", bold: true, halo: true });
  if (callout) {
    const cy = dataY + 52;
    s += `<rect x="${DEV_X - 4}" y="${cy - 14}" width="${DEV_W + 8}" height="40" rx="6" fill="#FFF7ED" stroke="${C.orange}" stroke-width="1.5"/>`;
    s += text(DEV_X + DEV_W / 2, cy + 1, "4.7k PULL-UP: DATA to 3V3", { size: 11, color: C.ink, anchor: "middle", bold: true });
    s += text(DEV_X + DEV_W / 2, cy + 17, "(red side), never to GND", { size: 11, color: "#B45309", anchor: "middle", bold: true });
  }
  return s;
}
function ds18b20Box(y, title) {
  const x = DEV_X, w = DEV_W, h = 82;
  let s = deviceBox(x, y, w, h, title, "", C.orange);
  // GND on top, so red 3V3 and yellow DATA sit next to each other for the pull-up
  const p = { GND: { x, y: y + 30 }, VCC: { x, y: y + 44 }, DATA: { x, y: y + 78 } };
  s += devPin(x, p.GND.y, "blk GND") + devPin(x, p.VCC.y, "red 3V3") + devPin(x, p.DATA.y, "yel DATA");
  return { s, p };
}

projects["soil-temperature"] = () => diagram(
  "soil-temperature wiring", "DS18B20 waterproof probe(s) + OLED  ·  needs a 4.7k pullup",
  [1, 2, 29, 36, 38], () => {
    const x = DEV_X, y = 262, w = DEV_W, h = 112;
    let s = deviceBox(x, y, w, h, "DS18B20", "one or many on one wire", C.orange);
    // GND on top, so red 3V3 and yellow DATA sit next to each other for the pull-up
    const p = { GND: { x, y: y + 40 }, VCC: { x, y: y + 62 }, DATA: { x, y: y + 104 } };
    s += devPin(x, p.GND.y, "black GND") + devPin(x, p.VCC.y, "red 3V3") + devPin(x, p.DATA.y, "yellow DATA");
    s += oledI2C();
    s += tap(RAIL_GND, p.GND, W.gnd) + tap(RAIL_PWR, p.VCC, W.pwr);
    s += sig(29, p.DATA, W.probe);
    s += pullup47(p.VCC.y, p.DATA.y);
    return s;
  },
  [
    { color: W.probe, text: "yellow DATA -> GP22 (pin 29)" },
    { color: W.pwr, text: "red -> 3V3 (pin 36)" },
    { text: "4.7k PULL-UP between yellow DATA and red 3V3, never GND" },
    { color: W.gnd, text: "black -> GND (pin 38)" },
    { color: W.sda, text: "OLED SDA/SCL on GP0 / GP1 (pins 1, 2)" },
    { text: "4.7k bands: yellow violet red gold" },
    { text: "  (1% 5-band: yellow violet black brown brown)" },
  ]);

projects["soil-temperature-multi"] = () => diagram(
  "many DS18B20 probes, one wire", "three shown, dozens possible  ·  STILL just one 4.7k pullup",
  [1, 2, 29, 36, 38], () => {
    let s = oledI2C();
    const boxes = [ds18b20Box(236, "DS18B20 probe 1"),
                   ds18b20Box(340, "DS18B20 probe 2"),
                   ds18b20Box(444, "DS18B20 probe 3")];
    boxes.forEach(b => { s += b.s; });
    // power + ground: every probe taps the same rails
    boxes.forEach(b => { s += tap(RAIL_PWR, b.p.VCC, W.pwr) + tap(RAIL_GND, b.p.GND, W.gnd); });
    // ONE data lane from GP22 feeds every probe's DATA pin
    s += bus(29, boxes.map(b => b.p.DATA), W.probe);
    // and ONE pullup for the whole bus
    s += pullup47(boxes[0].p.VCC.y, boxes[0].p.DATA.y, false);
    s += text(DEV_X + DEV_W / 2, 552, "probe 4, 5, 6... same three wires. No new resistor.",
      { size: 11.5, color: C.gray, anchor: "middle", italic: true });
    return s;
  },
  [
    { color: W.probe, text: "ONE yellow DATA bus -> GP22 (pin 29), all probes" },
    { color: W.pwr, text: "ONE 4.7k PULL-UP total: DATA -> 3V3, never GND" },
    { color: W.gnd, text: "all reds to 3V3 rail, all blacks to GND rail" },
    { text: "each probe has a factory serial number, so the" },
    { text: "code tells them apart automatically (and you can" },
    { text: "label + position each one on the dashboard)" },
    { text: "4.7k bands: yellow violet red gold" },
  ]);

projects["bme280-multi"] = () => diagram(
  "two BME280s on one bus", "inside the bin + outside the bin  ·  the SDO pad picks the address",
  [1, 2, 36, 38], () => {
    let s = "";
    const mk = (y, title, addr, note) => {
      const x = DEV_X, w = DEV_W, h = 96;
      let d = deviceBox(x, y, w, h, title, addr, C.green);
      const p = { VCC: { x, y: y + 40 }, GND: { x, y: y + 56 },
                  SDA: { x, y: y + 72 }, SCL: { x, y: y + 88 } };
      d += devPin(x, p.VCC.y, "VIN") + devPin(x, p.GND.y, "GND")
        + devPin(x, p.SDA.y, "SDA") + devPin(x, p.SCL.y, "SCL");
      d += text(x + w + 8, y + 50, note, { size: 10.5, color: C.orange, bold: true });
      return { d, p };
    };
    const a = mk(250, "BME280  IN", "0x76", "SDO -> GND");
    const b = mk(392, "BME280  OUT", "0x77", "SDO -> 3V3");
    s += a.d + b.d;
    s += tap(RAIL_PWR, OLED_PINS.VCC, W.pwr) + tap(RAIL_GND, OLED_PINS.GND, W.gnd);
    [a, b].forEach(m => { s += tap(RAIL_PWR, m.p.VCC, W.pwr) + tap(RAIL_GND, m.p.GND, W.gnd); });
    s += bus(1, [OLED_PINS.SDA, a.p.SDA, b.p.SDA], W.sda);
    s += bus(2, [OLED_PINS.SCL, a.p.SCL, b.p.SCL], W.scl);
    return s;
  },
  [
    { color: W.sda, text: "SDA: GP0 (pin 1) -> OLED + both sensors" },
    { color: W.scl, text: "SCL: GP1 (pin 2) -> OLED + both sensors" },
    { color: W.pwr, text: "3V3 + GND rails feed everything" },
    { text: "the SDO pad sets the address: GND = 0x76," },
    { text: "3V3 = 0x77. Two addresses = max two per bus." },
  ]);

projects["soil-moisture-multi"] = () => diagram(
  "many moisture probes via ADS1115", "the I2C chip that adds 4 analog inputs  ·  two probes shown",
  [1, 2, 36, 38], () => {
    let s = oledI2C();
    // ADS1115 on the I2C bus
    const ax = DEV_X, ay = 236, aw = DEV_W, ah = 118;
    s += deviceBox(ax, ay, aw, ah, "ADS1115", "0x48 (ADDR->GND)", C.blue);
    const ap = { VDD: { x: ax, y: ay + 36 }, GND: { x: ax, y: ay + 50 },
                 SDA: { x: ax, y: ay + 64 }, SCL: { x: ax, y: ay + 78 },
                 A0: { x: ax, y: ay + 96 }, A1: { x: ax, y: ay + 112 } };
    s += devPin(ax, ap.VDD.y, "VDD") + devPin(ax, ap.GND.y, "GND")
      + devPin(ax, ap.SDA.y, "SDA") + devPin(ax, ap.SCL.y, "SCL")
      + devPin(ax, ap.A0.y, "A0") + devPin(ax, ap.A1.y, "A1");
    s += tap(RAIL_PWR, ap.VDD, W.pwr) + tap(RAIL_GND, ap.GND, W.gnd);
    s += bus(1, [OLED_PINS.SDA, ap.SDA], W.sda);
    s += bus(2, [OLED_PINS.SCL, ap.SCL], W.scl);
    // two moisture probes feeding A0 / A1
    const mk = (y, title) => {
      const h = 64;
      let d = deviceBox(DEV_X, y, DEV_W, h, title, "", C.orange);
      const p = { VCC: { x: DEV_X, y: y + 34 }, GND: { x: DEV_X, y: y + 47 },
                  OUT: { x: DEV_X, y: y + 60 } };
      d += devPin(DEV_X, p.VCC.y, "VCC") + devPin(DEV_X, p.GND.y, "GND") + devPin(DEV_X, p.OUT.y, "AOUT");
      return { d, p };
    };
    const m1 = mk(384, "moisture probe 1");
    const m2 = mk(472, "moisture probe 2");
    s += m1.d + m2.d;
    [m1, m2].forEach(m => { s += tap(RAIL_PWR, m.p.VCC, W.pwr) + tap(RAIL_GND, m.p.GND, W.gnd); });
    // AOUT -> A0/A1: short lane just left of the device column
    const lane = DEV_X - 22;
    s += wire([[DEV_X - 8, m1.p.OUT.y], [lane, m1.p.OUT.y], [lane, ap.A0.y], [DEV_X - 8, ap.A0.y]], W.probe, 2.5);
    const lane2 = DEV_X - 34;
    s += wire([[DEV_X - 8, m2.p.OUT.y], [lane2, m2.p.OUT.y], [lane2, ap.A1.y], [DEV_X - 8, ap.A1.y]], W.probe, 2.5);
    return s;
  },
  [
    { color: W.probe, text: "probe 1 yellow AOUT -> A0, probe 2 -> A1" },
    { color: W.sda, text: "ADS1115 rides the same I2C bus as the OLED" },
    { color: W.pwr, text: "3V3 + GND rails feed everything" },
    { text: "A2 and A3 are still free (light divider, more" },
    { text: "probes); a second ADS1115 at 0x49 adds 4 more" },
  ]);

projects["servo"] = () => diagram(
  "servo wiring", "SG90 servo (web-driven) + OLED  ·  optional GL5528 for follow-light",
  [1, 2, 21, 34, 36, 38, 40], () => {
    const x = DEV_X, y = 244, w = DEV_W, h = 92;
    let s = deviceBox(x, y, w, h, "SG90 servo", "power from VBUS 5V", C.green);
    const p = { SIG: { x, y: y + 42 }, PWR: { x, y: y + 60 }, GND: { x, y: y + 78 } };
    s += devPin(x, p.SIG.y, "orange SIG") + devPin(x, p.PWR.y, "red +5V") + devPin(x, p.GND.y, "brown GND");
    s += oledI2C();
    s += sig(21, p.SIG, W.sig);
    s += sig(40, p.PWR, W.vbus);   // VBUS, deliberately NOT the 3V3 rail
    s += tap(RAIL_GND, p.GND, W.gnd);
    // optional LDR (dashed) below
    const ly = 378, lh = 96;
    let d = deviceBox(x, ly, w, lh, "GL5528 (optional)", "follow-light mode", C.gray, true);
    const q = { TOP: { x, y: ly + 44 }, MID: { x, y: ly + 66 }, BOT: { x, y: ly + 86 } };
    d += devPin(x, q.TOP.y, "LDR->3V3") + devPin(x, q.MID.y, "junction") + devPin(x, q.BOT.y, "10k->GND");
    d += tap(RAIL_PWR, q.TOP, W.pwr);
    d += sig(34, q.MID, W.sig);
    d += tap(RAIL_GND, q.BOT, W.gnd);
    return s + d;
  },
  [
    { color: W.sig, text: "SIG (servo orange lead) -> GP16 (pin 21)" },
    { color: W.vbus, text: "+5V (servo red lead) -> VBUS (pin 40) NOT 3V3!" },
    { color: W.gnd, text: "GND (servo brown lead) -> GND (pin 38)" },
    { color: W.sig, text: "optional LDR junction -> GP28 (pin 34)" },
  ]);

projects["speaker"] = () => diagram(
  "speaker wiring", "LM386 amp + speaker, PWM tone from the Pico + OLED",
  [1, 2, 24, 36, 38, 40], () => {
    const x = DEV_X, y = 250, w = DEV_W, h = 92;
    let s = deviceBox(x, y, w, h, "LM386 amp", "power from VBUS 5V", C.blue);
    const p = { IN: { x, y: y + 42 }, VCC: { x, y: y + 60 }, GND: { x, y: y + 78 } };
    s += devPin(x, p.IN.y, "yel IN") + devPin(x, p.VCC.y, "red +5V") + devPin(x, p.GND.y, "blk GND");
    s += oledI2C();
    s += sig(24, p.IN, W.sig);       // GP18 = pin 24: the PWM tone (a signal)
    s += sig(40, p.VCC, W.vbus);     // VBUS 5V, deliberately not 3V3
    s += tap(RAIL_GND, p.GND, W.gnd);
    // speaker to the right of the amp
    const sx = x + w + 66, sy = y + 26;
    s += `<rect x="${sx}" y="${sy}" width="42" height="42" rx="6" fill="#334155" stroke="#1e293b" stroke-width="1.5"/>`;
    s += `<circle cx="${sx + 21}" cy="${sy + 21}" r="13" fill="#0f172a" stroke="#64748b"/>`;
    s += text(sx + 21, sy + 60, "speaker", { size: 10, color: C.gray, anchor: "middle" });
    s += wire([[x + w, y + 50], [sx, sy + 14]], C.ink, 2);
    s += wire([[x + w, y + 66], [sx, sy + 30]], W.gnd, 2);
    return s;
  },
  [
    { color: W.sig, text: "IN <- GP18 (pin 24): the PWM tone" },
    { color: W.vbus, text: "+5V (amp VCC) -> VBUS (pin 40), NOT 3V3" },
    { color: W.gnd, text: "GND (amp) -> GND (pin 38), shared" },
    { text: "amp OUT+ / OUT- -> the speaker terminals" },
    { text: "turn the amp's volume pot DOWN to start" },
  ]);

projects["vibration"] = () => diagram(
  "vibration wiring", "vibrating motor via a transistor switch + OLED",
  [1, 2, 25, 36, 38], () => {
    const x = DEV_X, y = 250, w = DEV_W, h = 96;
    let s = deviceBox(x, y, w, h, "motor driver", "2N2222 + diode, or kit module", C.orange);
    const p = { SIG: { x, y: y + 44 }, PWR: { x, y: y + 64 }, GND: { x, y: y + 84 } };
    s += devPin(x, p.SIG.y, "yel S") + devPin(x, p.PWR.y, "red +3V3") + devPin(x, p.GND.y, "blk GND");
    s += oledI2C();
    s += sig(25, p.SIG, W.sig);       // GP19 = pin 25 -> base via 1k
    s += tap(RAIL_PWR, p.PWR, W.pwr);
    s += tap(RAIL_GND, p.GND, W.gnd);
    // motor glyph to the right
    const mx = x + w + 70, my = y + 34;
    s += `<circle cx="${mx + 18}" cy="${my + 18}" r="18" fill="#334155" stroke="#1e293b" stroke-width="1.5"/>`;
    s += text(mx + 18, my + 24, "M", { size: 17, color: "#e2e8f0", anchor: "middle", bold: true });
    s += text(mx + 18, my + 54, "motor", { size: 10, color: C.gray, anchor: "middle" });
    s += wire([[x + w, y + 58], [mx, my + 10]], W.pwr, 2);
    s += wire([[x + w, y + 74], [mx, my + 26]], C.ink, 2);
    return s;
  },
  [
    { color: W.sig, text: "S (base via 1k) <- GP19 (pin 25)" },
    { color: W.pwr, text: "motor + -> 3V3 (pin 36)" },
    { color: W.gnd, text: "transistor emitter -> GND (pin 38)" },
    { text: "flyback diode ACROSS the motor (band to +3V3)" },
    { text: "no diode = dead transistor; or use a kit module" },
  ]);

// The fan gets its own drawing, parts in place (not a box): the 2N2222 as you hold it (flat face,
// legs E B C), the 470 ohm with its bands, and the diode lying ACROSS the fan's two wires with its
// stripe on the red side. The OLED is left out here (it is on every other diagram) so the parts fit.
projects["fan"] = () => {
  reset([20, 38, 40]);
  const VB = pin(40), GN = pin(38), G15 = pin(20);
  const RED_Y = 240, BLK_Y = 360, FANX = 980;          // the fan's two wires, and where the fan starts
  const TX = 600, LEG = { E: TX - 30, B: TX, C: TX + 30 }, BODY_Y = 420, LEG_END = 560;
  let s = drawPico();
  // --- the fan, on the right, its own red and black wires coming out of its left side
  s += `<rect x="${FANX}" y="${RED_Y - 25}" width="170" height="170" rx="16" fill="#2F3540" stroke="#151A21" stroke-width="2"/>`;
  s += `<circle cx="${FANX + 85}" cy="${RED_Y + 60}" r="68" fill="#3E4652" stroke="#151A21" stroke-width="1.5"/>`;
  for (let k = 0; k < 7; k++) {
    const t = k * 2 * Math.PI / 7, cx = FANX + 85, cy = RED_Y + 60;
    const x1 = cx + 18 * Math.cos(t), y1 = cy + 18 * Math.sin(t), x2 = cx + 62 * Math.cos(t + 0.5), y2 = cy + 62 * Math.sin(t + 0.5);
    const x3 = cx + 62 * Math.cos(t + 0.95), y3 = cy + 62 * Math.sin(t + 0.95);
    s += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} Q${(cx + 70 * Math.cos(t + 0.72)).toFixed(1)} ${(cy + 70 * Math.sin(t + 0.72)).toFixed(1)} ${x3.toFixed(1)} ${y3.toFixed(1)} Z" fill="#8B95A3"/>`;
  }
  s += `<circle cx="${FANX + 85}" cy="${RED_Y + 60}" r="20" fill="#20252D"/>`;
  s += text(FANX + 85, RED_Y + 66, "FAN", { size: 13, color: "#E2E8F0", anchor: "middle", bold: true });
  s += text(FANX + 85, RED_Y + 168, "5V fan, 0.2 A, two wires", { size: 11, color: C.gray, anchor: "middle" });
  // --- +5V: VBUS (pin 40) -> the fan's red wire
  s += wire([[EXIT_R, VB.y], [400, VB.y], [400, RED_Y], [840, RED_Y]], W.vbus) + dot(EXIT_R, VB.y, W.vbus);
  s += wire([[840, RED_Y], [FANX, RED_Y]], W.pwr, 4);
  s += text(420, RED_Y - 8, "+5V from VBUS (pin 40)", { size: 11.5, color: W.vbus, bold: true });
  s += text(FANX - 8, RED_Y - 8, "fan RED", { size: 11.5, color: W.pwr, bold: true, anchor: "end" });
  // --- the diode ACROSS the fan: one leg on the red wire, one on the black, stripe on the red side
  const DX = 900;
  s += wire([[DX, RED_Y], [DX, RED_Y + 28]], "#9AA3AD", 2.4) + wire([[DX, RED_Y + 92], [DX, BLK_Y]], "#9AA3AD", 2.4);
  s += `<rect x="${DX - 13}" y="${RED_Y + 28}" width="26" height="64" rx="5" fill="#1B1B1B"/>`;
  s += `<rect x="${DX - 13}" y="${RED_Y + 30}" width="26" height="11" fill="#D5D9DE"/>`;
  s += dot(DX, RED_Y, W.pwr) + dot(DX, BLK_Y, W.gnd);
  s += arrowhead(DX - 16, RED_Y + 36, 1, 0, 11, C.navy) + wire([[DX - 58, RED_Y + 36], [DX - 26, RED_Y + 36]], C.navy, 2);
  s += text(DX - 62, RED_Y + 40, "STRIPE", { size: 12, color: C.navy, bold: true, anchor: "end" });
  s += text(DX - 62, RED_Y + 55, "toward red (+5V)", { size: 11, color: C.navy, anchor: "end" });
  s += text(DX - 22, RED_Y + 82, "1N5819", { size: 11, color: C.ink, bold: true, anchor: "end" });
  s += text(DX + 20, RED_Y + 56, "ACROSS", { size: 11, color: C.ink, bold: true });
  s += text(DX + 20, RED_Y + 70, "= one leg on", { size: 10, color: C.ink });
  s += text(DX + 20, RED_Y + 82, "each wire", { size: 10, color: C.ink });
  // --- the 2N2222, as you hold it: flat face toward you, legs down
  s += `<path d="M${TX - 45} ${BODY_Y + 80} L${TX - 45} ${BODY_Y + 22} Q${TX - 45} ${BODY_Y} ${TX - 23} ${BODY_Y} L${TX + 23} ${BODY_Y} Q${TX + 45} ${BODY_Y} ${TX + 45} ${BODY_Y + 22} L${TX + 45} ${BODY_Y + 80} Z" fill="#1F2329" stroke="#0B0D10" stroke-width="1.5"/>`;
  s += text(TX, BODY_Y + 36, "2N2222", { size: 12, color: "#E5E7EB", anchor: "middle", bold: true });
  s += text(TX, BODY_Y + 52, "flat face", { size: 9.5, color: "#AEB6BF", anchor: "middle" });
  s += text(TX, BODY_Y + 64, "toward you", { size: 9.5, color: "#AEB6BF", anchor: "middle" });
  for (const k of ["E", "B", "C"]) s += wire([[LEG[k], BODY_Y + 80], [LEG[k], LEG_END]], "#9AA3AD", 3);
  for (const k of ["E", "B", "C"]) {
    s += `<circle cx="${LEG[k]}" cy="${BODY_Y + 112}" r="11" fill="#FFFFFF" stroke="${C.navy}" stroke-width="2"/>`;
    s += text(LEG[k], BODY_Y + 117, k, { size: 13, color: C.navy, anchor: "middle", bold: true });
  }
  // the top view: the D shape, flat side toward you
  const TVX = 745, TVY = 470;
  s += `<path d="M${TVX - 50} ${TVY + 18} L${TVX + 50} ${TVY + 18} A50 50 0 0 0 ${TVX - 50} ${TVY + 18} Z" fill="#1F2329" stroke="#0B0D10" stroke-width="1.5"/>`;
  for (const [k, dx] of [["E", -30], ["B", 0], ["C", 30]]) {
    s += `<circle cx="${TVX + dx}" cy="${TVY + 10}" r="4" fill="#C9CED6"/>`;
    s += text(TVX + dx, TVY + 1, k, { size: 12, color: "#FFFFFF", anchor: "middle", bold: true });
  }
  s += text(TVX, TVY - 40, "looking down on it:", { size: 10.5, color: C.gray, anchor: "middle" });
  s += text(TVX, TVY + 36, "flat side toward YOU", { size: 11, color: C.ink, anchor: "middle", bold: true });
  // --- E (left leg) -> GND (pin 38)
  s += wire([[LEG.E, LEG_END], [LEG.E, 575], [360, 575], [360, GN.y], [EXIT_R, GN.y]], W.gnd) + dot(EXIT_R, GN.y, W.gnd) + dot(LEG.E, LEG_END, W.gnd);
  s += text(368, 568, "E -> GND (pin 38)", { size: 11, color: W.gnd, bold: true });
  // --- C (right leg) -> the fan's black wire
  s += wire([[LEG.C, LEG_END], [LEG.C, 612], [820, 612], [820, BLK_Y], [840, BLK_Y]], W.gnd) + dot(LEG.C, LEG_END, W.gnd);
  s += wire([[840, BLK_Y], [FANX, BLK_Y]], "#1B1B1B", 4);
  s += text(650, 604, "C -> fan black", { size: 11, color: W.gnd, bold: true });
  s += text(FANX - 8, BLK_Y + 18, "fan BLACK", { size: 11.5, color: W.gnd, bold: true, anchor: "end" });
  // --- GP15 (pin 20) -> 470 ohm -> B (middle leg)
  const RY = 652;
  s += wire([[EXIT_L, G15.y], [92, G15.y], [92, RY], [420, RY]], W.sig) + dot(EXIT_L, G15.y, W.sig);
  s += resistorGlyph(420, RY - 11, 84, 22, 470, false);
  s += wire([[504, RY], [LEG.B, RY], [LEG.B, LEG_END]], W.sig) + dot(LEG.B, LEG_END, W.sig);
  s += text(462, RY + 30, "470 ohm: yellow violet brown gold", { size: 11, color: C.ink, anchor: "middle" });
  s += text(120, RY - 8, "GP15 (pin 20)", { size: 11, color: W.sig, bold: true });
  s += text(LEG.B + 8, RY - 30, "-> B (middle)", { size: 11, color: W.sig, bold: true });
  s += drawPinNumbers();
  // --- the steps, in the order you build it
  const steps = [
    "1. Hold the 2N2222 flat face toward you, legs down: E B C.",
    "2. E (left leg) to GND, pin 38.",
    "3. B (middle leg) through the 470 ohm resistor to GP15, pin 20.",
    "4. C (right leg) to the fan's BLACK wire.",
    "5. The fan's RED wire to VBUS, pin 40 (5V, not 3V3).",
    "6. The diode ACROSS the fan: one leg on the red wire, one on",
    "    the black wire, the STRIPE on the red side.",
  ];
  const lx = 870, ly = 455;
  let leg = `<rect x="${lx - 14}" y="${ly - 26}" width="330" height="${36 + steps.length * 19}" rx="9" fill="#FFFFFF" stroke="#E1E8EF" stroke-width="1.5"/>`;
  leg += text(lx, ly - 6, "Build it", { size: 13, color: C.navy, bold: true });
  steps.forEach((t, i) => { leg += text(lx, ly + 16 + i * 19, t, { size: 10.6, color: i === steps.length - 1 ? "#B45309" : C.ink, bold: i === steps.length - 1 }); });
  const head = text(40, 36, "fan wiring", { size: 22, color: C.navy, bold: true })
    + text(40, 55, "a 5V fan switched by a 2N2222 transistor on GP15 (the worm bin's fan pin); the OLED is wired as on the other diagrams", { size: 12.5, color: C.gray });
  const foot = text(40, 706, "Maker Lab Kids  ·  Pico 2 W  ·  numbers outside the board are physical header pins", { size: 10.5, color: C.gray })
    + text(1180, 706, "MakerLabKids.com", { size: 10.5, color: C.blue, anchor: "end", bold: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1220 720" font-family="Arial, Helvetica, sans-serif">`
    + `<rect width="1220" height="720" fill="#FFFFFF"/>` + head + s + leg + foot + `</svg>`;
};

// ---- the calibrate buttons (optional): two-pin push buttons whose legs are three holes apart,
// plugged in beside the Pico so one leg lands on a GND pin: A on pins 8 (GND) + 10 (GP7),
// B on pins 11 (GP8) + 13 (GND). No resistor: the Pico pulls the pin up by itself.
function calButtons() {
  let s = "";
  const X0 = 34, X1 = 86;
  const one = (pGnd, pSig, letter) => {
    const g = pin(pGnd), q = pin(pSig), top = Math.min(g.y, q.y), bot = Math.max(g.y, q.y);
    s += wire([[EXIT_L, g.y], [X1, g.y]], W.gnd) + dot(EXIT_L, g.y, W.gnd);
    s += wire([[EXIT_L, q.y], [X1, q.y]], W.sig) + dot(EXIT_L, q.y, W.sig);
    s += `<rect x="${X0}" y="${top - 9}" width="${X1 - X0}" height="${bot - top + 18}" rx="7" fill="#F4F7FA"`
      + ` stroke="${C.navy}" stroke-width="2" stroke-dasharray="6 4"/>`;
    s += `<circle cx="${(X0 + X1) / 2}" cy="${(top + bot) / 2}" r="15" fill="${C.navy}"/>`;
    s += text((X0 + X1) / 2, (top + bot) / 2 + 5.5, letter, { size: 16, color: "#FFFFFF", anchor: "middle", bold: true });
  };
  one(8, 10, "A");
  one(13, 11, "B");
  s += text((X0 + X1) / 2, pin(8).y - 16, "buttons", { size: 10.5, color: C.navy, anchor: "middle", bold: true });
  s += text((X0 + X1) / 2, pin(13).y + 24, "(optional)", { size: 10, color: C.gray, anchor: "middle", italic: true });
  return s;
}
const buttonLegend = [
  { color: W.gnd, text: "button A: one leg in pin 8 (GND), the other in pin 10 (GP7)" },
  { color: W.gnd, text: "button B: one leg in pin 13 (GND), the other in pin 11 (GP8)" },
];

projects["buttons"] = () => diagram(
  "calibrate buttons (optional)", "two push buttons beside the Pico, each with one leg on a GND pin  ·  no resistors",
  [1, 2, 8, 10, 11, 13, 36, 38], () => oledI2C() + calButtons(), [
    { color: W.sig, text: "A: pin 10 (GP7) + pin 8 (GND, square pad)" },
    { color: W.sig, text: "B: pin 11 (GP8) + pin 13 (GND, square pad)" },
    { color: W.gnd, text: "the legs are three holes apart: one hole is skipped" },
    { text: "A = next item on the CAL BY HAND menu" },
    { text: "B = do it: take the reading for that item" },
    { text: "Count from the USB end: pin 1 is top left." },
    { text: "NEVER bridge pins 36-38 or 38-40 (a short circuit);" },
    { text: "pins 28-30 would be a reset button." },
  ]);

// ---- the whole worm-bin build on one drawing: what every team wires on build day, what only
// some bins get (the OLED), what is optional (the buttons) and what comes later (the BME280).
// Taller than the others: six parts in the device column.
projects["worm-bin-build"] = () => {
  reset([1, 2, 8, 10, 11, 13, 20, 29, 31, 36, 38, 40]);
  const x = DEV_X, w = DEV_W;
  let s = "", faded = "";
  const tag = (y, label, color) => {
    const tw = label.length * 6.1 + 14;
    return `<rect x="${x + w + 8}" y="${y + 4}" width="${tw}" height="18" rx="9" fill="${color}"/>`
      + text(x + w + 8 + tw / 2, y + 17, label, { size: 10.5, color: "#FFFFFF", anchor: "middle", bold: true });
  };
  const i2cBox = (y, title, sub, accent, pwrName, dashed) => {
    const p = { VCC: { x, y: y + 38 }, GND: { x, y: y + 52 }, SDA: { x, y: y + 66 }, SCL: { x, y: y + 80 } };
    const d = deviceBox(x, y, w, 88, title, sub, accent, dashed)
      + devPin(x, p.VCC.y, pwrName) + devPin(x, p.GND.y, "GND") + devPin(x, p.SDA.y, "SDA") + devPin(x, p.SCL.y, "SCL");
    return { d, p };
  };
  // --- the I2C parts: OLED, distance, and (later) the BME280
  const oled = i2cBox(92, "OLED screen", "", C.blue, "VCC");
  const tof = i2cBox(196, "VL53L0X distance", "", C.orange, "VIN");
  const bme = i2cBox(300, "BME280 air sensor", "", C.green, "VIN", true);
  s += oled.d + tag(92, "SOME BINS", C.blue) + tof.d + tag(196, "EVERY BIN", C.orange);
  for (const b of [oled, tof]) s += tap(RAIL_PWR, b.p.VCC, W.pwr) + tap(RAIL_GND, b.p.GND, W.gnd);
  const sdaX = CH;  s += bus(1, [oled.p.SDA, tof.p.SDA], W.sda);
  const sclX = CH;  s += bus(2, [oled.p.SCL, tof.p.SCL], W.scl);
  // the BME280 is drawn pale: its place on the board, not wired on build day
  faded += bme.d + tag(300, "LATER", C.gray);
  faded += wire([[RAIL_PWR, bme.p.VCC.y], [x, bme.p.VCC.y]], W.pwr) + wire([[RAIL_GND, bme.p.GND.y], [x, bme.p.GND.y]], W.gnd);
  faded += wire([[sdaX, tof.p.SDA.y], [sdaX, bme.p.SDA.y], [x, bme.p.SDA.y]], W.sda);
  faded += wire([[sclX, tof.p.SCL.y], [sclX, bme.p.SCL.y], [x, bme.p.SCL.y]], W.scl);
  // --- soil thermometer(s): DS18B20 on GP22 with the 4.7k pull-up
  const dy = 416;
  s += deviceBox(x, dy, w, 96, "DS18B20 soil temp", "", C.orange) + tag(dy, "EVERY BIN", C.orange);
  const dp = { GND: { x, y: dy + 38 }, VCC: { x, y: dy + 54 }, DATA: { x, y: dy + 88 } };
  s += devPin(x, dp.GND.y, "black GND") + devPin(x, dp.VCC.y, "red 3V3") + devPin(x, dp.DATA.y, "yellow DATA");
  s += tap(RAIL_GND, dp.GND, W.gnd) + tap(RAIL_PWR, dp.VCC, W.pwr);
  s += sig(29, dp.DATA, W.probe) + pullup47(dp.VCC.y, dp.DATA.y, false, true);
  // --- soil moisture probe straight into GP26
  const my = 540;
  s += deviceBox(x, my, w, 84, "Soil moisture", "", C.orange) + tag(my, "EVERY BIN", C.orange);
  const mp = { VCC: { x, y: my + 40 }, GND: { x, y: my + 56 }, OUT: { x, y: my + 72 } };
  s += devPin(x, mp.VCC.y, "red VCC") + devPin(x, mp.GND.y, "black GND") + devPin(x, mp.OUT.y, "yellow AOUT");
  s += tap(RAIL_PWR, mp.VCC, W.pwr) + tap(RAIL_GND, mp.GND, W.gnd);
  s += sig(31, mp.OUT, W.probe);
  // --- the fan switch (its own diagram has the transistor, resistor and diode in detail)
  const fy = 652;
  s += deviceBox(x, fy, w, 96, "Fan switch", "2N2222 + 470 ohm + diode: see the fan diagram", C.green) + tag(fy, "EVERY BIN", C.orange);
  const fp = { V5: { x, y: fy + 40 }, B: { x, y: fy + 58 }, E: { x, y: fy + 76 } };
  s += devPin(x, fp.V5.y, "fan red: 5V") + devPin(x, fp.B.y, "B via 470 ohm") + devPin(x, fp.E.y, "E: GND");
  s += sig(40, fp.V5, W.vbus) + tap(RAIL_GND, fp.E, W.gnd);
  const g15 = pin(20);
  s += wire([[EXIT_L, g15.y], [96, g15.y], [96, fp.B.y], [x, fp.B.y]], W.sig) + dot(EXIT_L, g15.y, W.sig) + dot(x, fp.B.y, W.sig);
  s += text(104, fp.B.y - 7, "GP15 (pin 20) to the fan switch", { size: 10.5, color: W.sig, bold: true });
  // --- the buttons
  s += calButtons();
  const inner = drawPico() + drawRails() + `<g opacity="0.38">${faded}</g>` + s + drawPinNumbers();
  // --- the plug-in list
  const lx = 742, ly = 110;
  const rows = [
    ["h", "Power, for every part"],
    [W.pwr, "pin 36 (3V3) -> the red rail -> every red / VCC / VIN"],
    [W.gnd, "pin 38 (GND) -> the black rail -> every black / GND"],
    ["h", "Every bin: distance sensor (VL53L0X)"],
    [W.sda, "SDA -> pin 1 (GP0)"],
    [W.scl, "SCL -> pin 2 (GP1)"],
    ["h", "Every bin: soil thermometer (DS18B20)"],
    [W.probe, "yellow DATA -> pin 29 (GP22)"],
    ["", "4.7k resistor from yellow DATA to red 3V3, never to GND"],
    ["", "(bands: yellow violet red gold)"],
    ["h", "Every bin: soil moisture probe"],
    [W.probe, "yellow AOUT -> pin 31 (GP26)"],
    ["h", "Every bin: fan switch"],
    [W.sig, "transistor B, through 470 ohm -> pin 20 (GP15)"],
    [W.vbus, "fan red -> pin 40 (VBUS, 5V: not the red rail)"],
    [W.gnd, "transistor E -> the black rail"],
    ["h", "Some bins: OLED screen"],
    [W.sda, "SDA and SCL share pins 1 and 2 with the distance sensor"],
    ["h", "Optional: calibrate buttons, no resistors"],
    [W.sig, "A across pins 8 + 10  ·  B across pins 11 + 13"],
    ["h", "Later, not on build day: BME280 air sensor (drawn pale)"],
    ["", "same four wires as the OLED"],
  ];
  let leg = "", yy = ly;
  const panelH = rows.reduce((h, r) => h + (r[0] === "h" ? 27 : 20), 0) + 20;
  leg += `<rect x="${lx - 16}" y="${ly - 26}" width="420" height="${panelH}" rx="9" fill="#FFFFFF" stroke="#E1E8EF" stroke-width="1.5"/>`;
  for (const [c, t] of rows) {
    if (c === "h") { yy += 7; leg += text(lx, yy, t, { size: 12.5, color: C.navy, bold: true }); yy += 20; continue; }
    if (c) {
      if (CASED().includes(c)) leg += `<line x1="${lx}" y1="${yy - 4}" x2="${lx + 24}" y2="${yy - 4}" stroke="${CASING}" stroke-width="6.6" stroke-linecap="round"/>`;
      leg += `<line x1="${lx}" y1="${yy - 4}" x2="${lx + 24}" y2="${yy - 4}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
    }
    leg += text(lx + 32, yy, t, { size: 11, color: C.ink });
    yy += 20;
  }
  const head = text(40, 36, "worm bin: the whole build on one board", { size: 22, color: C.navy, bold: true })
    + text(40, 55, "what every team wires on build day, what only some bins get, and what waits  ·  each part has its own bigger diagram", { size: 12.5, color: C.gray });
  const foot = text(40, 806, "Maker Lab Kids  ·  Pico 2 W  ·  numbers outside the board are physical header pins  ·  square pads are GND", { size: 10.5, color: C.gray })
    + text(1160, 806, "MakerLabKids.com", { size: 10.5, color: C.blue, anchor: "end", bold: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 820" font-family="Arial, Helvetica, sans-serif">`
    + `<rect width="1200" height="820" fill="#FFFFFF"/>` + head + inner + leg + foot + `</svg>`;
};

// ---- the build on a real half-size breadboard (400 holes: rows 1-30, columns a-e and f-j, a
// power rail pair down each side). The Pico sits in rows 1-20 with its pins in columns c and h,
// so LEFT pin N is in row N and RIGHT pin N is in row 41 - N, each with two free holes beside it
// (a, b on the left; i, j on the right). Only the fan's transistor, its resistor, the diode and
// the 4.7k live on the board; every sensor is on its own leads.
projects["worm-bin-breadboard"] = () => {
  const P = 20, Y0 = 250;
  const COLX = { a: 400, b: 420, c: 440, d: 460, e: 480, f: 540, g: 560, h: 580, i: 600, j: 620 };
  const RAILX = { Lp: 330, Lm: 350, Rp: 670, Rm: 690 };
  const ry = (r) => Y0 + (r - 1) * P;
  const H = (col, r) => [COLX[col], ry(r)];
  const R = (rail, r) => [RAILX[rail], ry(r)];
  const plug = (pt, color) => `<circle cx="${pt[0]}" cy="${pt[1]}" r="5.2" fill="${color}" stroke="${CASED().includes(color) ? CASING : "#FFFFFF"}" stroke-width="1.4"/>` + (color === W.vbus ? `<circle cx="${pt[0]}" cy="${pt[1]}" r="1.9" fill="#FFFFFF"/>` : "");
  const lead = (pts, color, w = 3.4) => wire(pts, color, w);
  let s = "";
  // --- the board
  s += `<rect x="306" y="${Y0 - 30}" width="408" height="${29 * P + 60}" rx="10" fill="#F7F5EE" stroke="#C9C4B4" stroke-width="2"/>`;
  s += `<rect x="496" y="${Y0 - 14}" width="28" height="${29 * P + 28}" rx="4" fill="#E7E3D6"/>`;           // the centre channel
  for (const [k, c] of [["Lp", "#C62828"], ["Lm", "#1E64B4"], ["Rp", "#C62828"], ["Rm", "#1E64B4"]]) {
    const lx = RAILX[k] + (k === "Lp" || k === "Rp" ? -9 : 9);
    s += `<line x1="${lx}" y1="${Y0 - 8}" x2="${lx}" y2="${ry(30) + 8}" stroke="${c}" stroke-width="2"/>`;
    s += text(RAILX[k], Y0 - 16, k.endsWith("p") ? "+" : "-", { size: 13, color: c, anchor: "middle", bold: true });
  }
  for (let r = 1; r <= 30; r++) {
    for (const col of Object.keys(COLX)) s += `<circle cx="${COLX[col]}" cy="${ry(r)}" r="2.6" fill="#A9A493"/>`;
    for (const k of Object.keys(RAILX)) s += `<circle cx="${RAILX[k]}" cy="${ry(r)}" r="2.6" fill="#A9A493"/>`;
    s += text(378, ry(r) + 3.5 - P / 4, r, { size: 9, color: "#6B7280", anchor: "middle", bold: r % 5 === 0 || r === 1 });
  }
  // column letters, top and bottom, drawn LAST (below) so no wire covers them
  let colLabels = "";
  for (const col of Object.keys(COLX)) {
    for (const y of [Y0 - 19, ry(30) + 23]) {
      colLabels += `<circle cx="${COLX[col]}" cy="${y - 4}" r="8.5" fill="#FFFFFF" stroke="${C.navy}" stroke-width="1.2"/>`
        + text(COLX[col], y, col, { size: 11.5, color: C.navy, anchor: "middle", bold: true });
    }
  }
  for (let r = 1; r <= 30; r++) colLabels += text(711, ry(r) + 3.5 - P / 4, r, { size: 9, color: "#6B7280", anchor: "middle", bold: r % 5 === 0 || r === 1, halo: true });
  // --- the Pico, USB end at row 1
  const used = new Set([1, 2, 8, 10, 11, 13, 18, 20, 29, 31, 36, 38, 40]);
  s += `<rect x="428" y="${Y0 - 16}" width="164" height="${19 * P + 32}" rx="9" fill="${C.board}" stroke="${C.boardEdge}" stroke-width="2"/>`;
  // the big parts on the real board, as landmarks (drawn under the pin names). Where they sit is
  // from a photo of a Pico 2 W: the USB socket over the top edge, the white BOOTSEL button left of
  // centre at rows 4-5, the RP2350 at rows 8-11, the DEBUG socket right of centre with its BOTTOM
  // EDGE LEVEL WITH THE BOTTOM OF THE SQUARE GND PAD IN ROW 13 (the row under the 4.7k's row 12),
  // and the silver Wi-Fi can at rows 14-18.
  s += `<rect x="491" y="${Y0 - 30}" width="38" height="36" rx="3" fill="#C3CAD0" stroke="#6B7680" stroke-width="1.5"/>`
     + `<rect x="497" y="${Y0 - 30}" width="26" height="9" rx="2" fill="#5B6670"/>`;
  s += text(510, Y0 - 36, "USB", { size: 9.5, color: C.gray, anchor: "middle", bold: true });
  s += `<rect x="489" y="${ry(4) - 4}" width="20" height="${P + 8}" rx="4" fill="#F4F3EC" stroke="#8B949C" stroke-width="1.3"/>`
     + `<circle cx="499" cy="${ry(4) + P / 2}" r="5" fill="#FFFFFF" stroke="#B5BCC2"/>`;                      // BOOTSEL
  s += `<rect x="484" y="${ry(8) - 2}" width="52" height="${3 * P + 4}" rx="3" fill="#15181C" stroke="#3A4149" stroke-width="1.2"/>`
     + text(510, ry(9) + P / 2 + 3, "RP2350", { size: 7.5, color: "#7E8791", anchor: "middle", bold: true });
  s += `<rect x="462" y="${ry(14) - 8}" width="96" height="${4 * P + 16}" rx="3" fill="#D9DEE2" fill-opacity="0.30" stroke="#DCE2E6" stroke-width="1.5"/>`
     + text(510, ry(16) + 3, "Wi-Fi", { size: 8, color: "#E6ECEF", anchor: "middle", bold: true });
  s += `<rect x="497" y="${ry(12) - 2}" width="28" height="${P + 8}" rx="2" fill="#F1EEDD" stroke="#8B949C" stroke-width="1.3"/>`
     + [503, 511, 519].map((x) => `<rect x="${x - 2}" y="${ry(12) + 3}" width="4" height="9" fill="#B8BFC5"/>`).join("")
     + text(511, ry(13) + 3, "DEBUG", { size: 6.5, color: "#5B6670", anchor: "middle", bold: true });
  s += `<line x1="497" y1="${ry(13) + 6}" x2="${COLX.h + 6}" y2="${ry(13) + 6}" stroke="#FFD54A" stroke-width="1.4" stroke-dasharray="3 2"/>`;   // level with the square pad's bottom edge
  for (let p = 1; p <= 40; p++) {
    const left = p <= 20, r = left ? p : 41 - p, x = left ? COLX.c : COLX.h, y = ry(r), u = used.has(p);
    const gnd = FUNC[p] === "GND" || FUNC[p] === "AGND";
    s += gnd ? `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="1" fill="${u ? C.pad : C.padOff}" stroke="${C.boardEdge}"/>`
             : `<circle cx="${x}" cy="${y}" r="6.2" fill="${u ? C.pad : C.padOff}" stroke="${C.boardEdge}"/>`;
    s += text(left ? x + 11 : x - 11, y + 3.6, left ? `${p} ${FUNC[p]}` : `${FUNC[p]} ${p}`,
      { size: 9.5, color: u ? "#FFFFFF" : "#B9D3BB", bold: u, anchor: left ? "start" : "end" });
  }

  // --- power: 3V3 and GND to the right-hand rails
  s += lead([H("j", 5), R("Rp", 5)], W.pwr) + plug(H("j", 5), W.pwr) + plug(R("Rp", 5), W.pwr);
  s += lead([H("j", 3), [645, ry(3) - 7], R("Rm", 3)], W.gnd) + plug(H("j", 3), W.gnd) + plug(R("Rm", 3), W.gnd);
  // --- 5V for the fan: VBUS (pin 40, row 1) down to row 25 on the right
  s += lead([H("j", 1), [640, ry(1)], [640, ry(25)], H("j", 25)], W.vbus, 3.8) + plug(H("j", 1), W.vbus) + plug(H("j", 25), W.vbus);   // a red wire in the kit; drawn with a white stripe so it is not taken for the 3V3 red

  // --- the parts that live ON the board (bottom left)
  // 470 ohm: GP15 (row 20) to the transistor's middle leg (row 24), in column a
  s += lead([H("a", 20), H("a", 24)], "#9AA3AD", 2.4) + resistorGlyph(COLX.a - 6, ry(21) - 2, 12, 44, 470, true);
  s += plug(H("a", 20), W.sig) + plug(H("a", 24), W.sig);
  // 2N2222 in column c, rows 23-25, flat face to the LEFT: E, B, C from the top
  s += `<path d="M${COLX.c - 9} ${ry(23) - 11} L${COLX.c + 8} ${ry(23) - 11} Q${COLX.c + 36} ${ry(23) - 11} ${COLX.c + 36} ${ry(24)} Q${COLX.c + 36} ${ry(25) + 11} ${COLX.c + 8} ${ry(25) + 11} L${COLX.c - 9} ${ry(25) + 11} Z" fill="#1F2329" stroke="#0B0D10" stroke-width="1.5"/>`;
  s += `<line x1="${COLX.c - 9}" y1="${ry(23) - 11}" x2="${COLX.c - 9}" y2="${ry(25) + 11}" stroke="#F59E0B" stroke-width="3"/>`;   // the flat face
  for (const [r, k] of [[23, "E"], [24, "B"], [25, "C"]]) {
    s += `<circle cx="${COLX.c}" cy="${ry(r)}" r="3.2" fill="#C9CED6"/>` + text(COLX.c + 17, ry(r) + 4, k, { size: 11, color: "#FFFFFF", anchor: "middle", bold: true });
  }
  // E (row 23) to GND: a jumper up column b to row 18, beside the Pico's GND pin 18
  s += lead([H("b", 23), H("b", 18)], W.gnd) + plug(H("b", 23), W.gnd) + plug(H("b", 18), W.gnd);
  // the diode straddles the channel in row 25: C side (e) to the 5V side (f), stripe on the 5V side
  s += lead([H("e", 25), H("f", 25)], "#9AA3AD", 2.4);
  s += `<rect x="${COLX.e + 9}" y="${ry(25) - 7}" width="42" height="14" rx="3" fill="#1B1B1B"/>`;
  s += `<rect x="${COLX.e + 41}" y="${ry(25) - 7}" width="7" height="14" fill="#D5D9DE"/>`;
  s += plug(H("e", 25), "#6B7280") + plug(H("f", 25), "#6B7280");

  // --- everything else is on leads. Top: the two I2C parts (and the BME280's place, later).
  const box = (x, y, w, h, title, accent, dashed) => deviceBox(x, y, w, h, title, "", accent, dashed);
  const pinLabel = (x, y, t) => text(x, y, t, { size: 9, color: C.ink, anchor: "middle", bold: true });
  // The LEFT rails carry the I2C bus, not power: blue rail = SDA (GP0), red rail = SCL (GP1).
  s += lead([H("a", 1), R("Lm", 1)], W.sda) + plug(H("a", 1), W.sda) + plug(R("Lm", 1), W.sda);
  s += lead([H("a", 2), [366, ry(2) + 7], R("Lp", 2)], W.scl) + plug(H("a", 2), W.scl) + plug(R("Lp", 2), W.scl);
  // distance sensor
  s += box(118, 88, 168, 78, "VL53L0X distance", C.orange);
  // the header order printed on the real parts: distance sensor VIN GND SCL SDA, screen GND VCC SCL SDA.
  // Power and ground are the other way round on the two, so the drawing shows each as it is.
  const dS = { VIN: 142, GND: 182, SCL: 222, SDA: 262 }, dB = 166;     // x of each lead on the box's bottom edge
  for (const k of Object.keys(dS)) s += pinLabel(dS[k], dB - 8, k);
  s += lead([[dS.SDA, dB], [dS.SDA, ry(5)], R("Lm", 5)], W.sda) + plug(R("Lm", 5), W.sda);
  s += lead([[dS.SCL, dB], [dS.SCL, ry(6)], R("Lp", 6)], W.scl) + plug(R("Lp", 6), W.scl);
  s += lead([[dS.VIN, dB], [dS.VIN, 204], [RAILX.Rp, 204], R("Rp", 1)], W.pwr) + plug(R("Rp", 1), W.pwr);
  s += lead([[dS.GND, dB], [dS.GND, 213], [RAILX.Rm, 213], R("Rm", 1)], W.gnd) + plug(R("Rm", 1), W.gnd);
  // OLED
  s += box(440, 88, 150, 78, "OLED screen", C.blue);
  const oS = { GND: 458, VCC: 494, SCL: 532, SDA: 570 };
  for (const k of Object.keys(oS)) s += pinLabel(oS[k], dB - 8, k);
  s += lead([[oS.SDA, dB], [oS.SDA, 188], [210, 188], [210, ry(3)], R("Lm", 3)], W.sda) + plug(R("Lm", 3), W.sda);
  s += lead([[oS.SCL, dB], [oS.SCL, 195], [190, 195], [190, ry(4)], R("Lp", 4)], W.scl) + plug(R("Lp", 4), W.scl);
  s += lead([[oS.VCC, dB], [oS.VCC, 174], [656, 174], [656, ry(2)], R("Rp", 2)], W.pwr) + plug(R("Rp", 2), W.pwr);
  s += lead([[oS.GND, dB], [oS.GND, 181], [706, 181], [706, ry(2)], R("Rm", 2)], W.gnd) + plug(R("Rm", 2), W.gnd);
  s += `<rect x="440" y="62" width="76" height="18" rx="9" fill="${C.blue}"/>` + text(478, 75, "SOME BINS", { size: 10, color: "#FFFFFF", anchor: "middle", bold: true });
  s += `<rect x="118" y="62" width="76" height="18" rx="9" fill="${C.orange}"/>` + text(156, 75, "EVERY BIN", { size: 10, color: "#FFFFFF", anchor: "middle", bold: true });
  // BME280: its place, later
  s += `<g opacity="0.55">` + box(612, 88, 150, 78, "BME280 air sensor", C.gray, true)
    + text(687, 122, "LATER, not on build day", { size: 10, color: C.gray, anchor: "middle", bold: true })
    + text(687, 138, "same four leads as the OLED", { size: 9.5, color: C.gray, anchor: "middle" })
    + text(687, 152, "(plenty of room on the rails)", { size: 9.5, color: C.gray, anchor: "middle" }) + `</g>`;

  // --- right: the two soil probes
  const RX = 800;
  s += box(RX, 352, 168, 92, "Soil moisture", C.orange);
  s += devPin(RX, ry(8), "red VCC") + devPin(RX, ry(9), "black GND") + devPin(RX, ry(10), "yellow AOUT");
  s += lead([[RX, ry(8)], R("Rp", 8)], W.pwr) + plug(R("Rp", 8), W.pwr);
  s += lead([[RX, ry(9)], R("Rm", 9)], W.gnd) + plug(R("Rm", 9), W.gnd);
  s += lead([[RX, ry(10)], H("j", 10)], W.probe) + plug(H("j", 10), W.probe);
  s += box(RX, 480, 168, 96, "DS18B20 soil temp", C.orange);
  s += devPin(RX, 520, "yellow DATA") + devPin(RX, 540, "red 3V3") + devPin(RX, 560, "black GND");
  s += lead([[RX, 520], [730, 520], [730, ry(12) + 10], [COLX.i + 12, ry(12) + 10], H("i", 12)], W.probe) + plug(H("i", 12), W.probe);
  s += lead([[RX, 540], [744, 540], [744, ry(14)], R("Rp", 14)], W.pwr) + plug(R("Rp", 14), W.pwr);
  s += lead([[RX, 560], [758, 560], [758, ry(15)], R("Rm", 15)], W.gnd) + plug(R("Rm", 15), W.gnd);
  // the 4.7k: yellow DATA's row (j12) to the red rail
  s += lead([H("j", 12), R("Rp", 12)], "#9AA3AD", 2.4) + resistorGlyph(COLX.j + 9, ry(12) - 6, 30, 12, 4700, false);
  s += plug(H("j", 12), W.probe) + plug(R("Rp", 12), W.pwr);
  for (const [y, t] of [[352, "EVERY BIN"], [480, "EVERY BIN"]]) s += `<rect x="${RX + 92}" y="${y - 22}" width="76" height="18" rx="9" fill="${C.orange}"/>` + text(RX + 130, y - 9, t, { size: 10, color: "#FFFFFF", anchor: "middle", bold: true });

  // --- the fan: black to row 25 on the left, red to row 25 on the right
  const FX = 800, FY = 800;
  s += `<rect x="${FX}" y="${FY}" width="168" height="110" rx="12" fill="#2F3540" stroke="#151A21" stroke-width="2"/>`;
  s += `<circle cx="${FX + 84}" cy="${FY + 55}" r="42" fill="#3E4652" stroke="#151A21"/><circle cx="${FX + 84}" cy="${FY + 55}" r="13" fill="#20252D"/>`;
  s += text(FX + 84, FY + 59, "FAN", { size: 10.5, color: "#E2E8F0", anchor: "middle", bold: true });
  s += lead([H("i", 25), [COLX.i, 880], [FX, 880]], W.pwr) + plug(H("i", 25), W.pwr);
  s += lead([H("b", 25), [COLX.b, 896], [FX, 896]], W.gnd) + plug(H("b", 25), W.gnd);
  s += text(FX - 8, 874, "fan RED", { size: 10.5, color: W.pwr, anchor: "end", bold: true });
  s += text(FX - 8, 911, "fan BLACK", { size: 10.5, color: W.gnd, anchor: "end", bold: true });
  s += `<rect x="${FX + 92}" y="${FY - 22}" width="76" height="18" rx="9" fill="${C.orange}"/>` + text(FX + 130, FY - 9, "EVERY BIN", { size: 10, color: "#FFFFFF", anchor: "middle", bold: true });

  // --- the optional buttons, plugged in beside the Pico in column a
  for (const [r1, r2, letter] of [[8, 10, "A"], [11, 13, "B"]]) {
    s += `<rect x="${COLX.a - 13}" y="${ry(r1) - 8}" width="26" height="${(r2 - r1) * P + 16}" rx="6" fill="#FFFFFF" fill-opacity="0.9" stroke="${C.navy}" stroke-width="1.8" stroke-dasharray="5 3"/>`;
    s += `<circle cx="${COLX.a}" cy="${ry(r1 + 1)}" r="9" fill="${C.navy}"/>` + text(COLX.a, ry(r1 + 1) + 4, letter, { size: 11, color: "#FFFFFF", anchor: "middle", bold: true });
    s += `<circle cx="${COLX.a}" cy="${ry(r1)}" r="3" fill="${C.navy}"/><circle cx="${COLX.a}" cy="${ry(r2)}" r="3" fill="${C.navy}"/>`;
  }

  // --- callouts down the left
  const note = (y, lines, toX, toY, color = C.ink) => {
    let o = "";
    lines.forEach((t, i) => { o += text(288, y + i * 14, t, { size: 10.8, color, anchor: "end", bold: i === 0 }); });
    if (toX) o += `<line x1="292" y1="${y - 4}" x2="${toX}" y2="${toY}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 3"/>`;
    return o;
  };
  s += note(ry(8) + 2, ["Buttons (optional), column a", "A: rows 8 + 10", "B: rows 11 + 13", "one leg of each is on a GND pin"], COLX.a - 15, ry(9));
  s += note(ry(17), ["Jumper b18 to b23", "GND for the transistor's E leg"], COLX.b - 6, ry(20));
  s += note(ry(21), ["470 ohm, a20 to a24", "yellow violet brown gold", "GP15 to the middle leg (B)"], COLX.a - 8, ry(22));
  s += note(ry(25) + 4, ["2N2222 in c23, c24, c25", "FLAT FACE TOWARD THE LEFT", "legs from the top: E, B, C"], COLX.c - 6, ry(24), "#B45309");
  s += note(ry(29) + 6, ["Diode e25 to f25, across the gap", "STRIPE on the right (the 5V side)"], COLX.e + 14, ry(25) + 9);
  s += text(726, ry(5) + 4, "3V3 to the red rail", { size: 10.5, color: W.pwr, bold: true });
  s += text(726, ry(3) + 4, "GND to the blue rail", { size: 10.5, color: W.gnd, bold: true });
  s += text(726, ry(11) + 2, "4.7k: j12 to the red rail", { size: 10.5, color: C.ink, bold: true });
  s += text(726, ry(11) + 14, "(yellow violet red gold)", { size: 9.5, color: C.gray });
  s += text(726, ry(20), "Red 5V wire: j1 to j25", { size: 10.5, color: W.pwr, bold: true });
  s += text(726, ry(20) + 13, "(5V never goes on a rail)", { size: 9.5, color: C.gray });
  s += `<rect x="118" y="${ry(30) + 30}" width="176" height="56" rx="7" fill="#EFF6FF" stroke="${W.sda}" stroke-width="1.5"/>`;
  s += text(206, ry(30) + 47, "LEFT rails are DATA", { size: 11, color: C.navy, anchor: "middle", bold: true });
  s += text(206, ry(30) + 62, "blue stripe = SDA", { size: 10.5, color: W.sda, anchor: "middle", bold: true });
  s += text(206, ry(30) + 77, "red stripe = SCL (not power!)", { size: 10.5, color: "#B45309", anchor: "middle", bold: true });
  s += `<line x1="294" y1="${ry(30) + 40}" x2="${RAILX.Lp}" y2="${ry(30) + 10}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 3"/>`;
  s += text(140, ry(1) + 4, "a1 to the blue rail = SDA", { size: 10.5, color: W.sda, anchor: "end", bold: true });
  s += text(140, ry(2) + 4, "a2 to the red rail = SCL", { size: 10.5, color: "#B45309", anchor: "end", bold: true });

  s += colLabels;
  // --- where every lead goes
  const lx = 1010, ly = 100;
  const rows = [
    ["h", "On the board first, in this order"],
    ["", "1  Pico: top pins in c1 and h1, last in row 20"],
    ["", "2  4.7k from j12 to the RIGHT red rail"],
    ["", "     row 12 = one row above the square GND pad,"],
    ["", "     whose bottom edge is level with the DEBUG port's"],
    [W.vbus, "3  long red wire j1 to j25 (5V; drawn with a white stripe)"],
    [W.pwr, "4  j5 to the RIGHT red rail (3V3)"],
    [W.gnd, "4  j3 to the RIGHT blue rail (GND)"],
    [W.sda, "5  a1 to the LEFT blue rail (SDA)"],
    [W.scl, "5  a2 to the LEFT red rail (SCL)"],
    ["", "6  470 ohm a20-a24  ·  2N2222 c23-c25"],
    [W.gnd, "6  b18 to b23  ·  diode e25-f25"],
    ["h", "Then the parts, one at a time"],
    ["h", "7  OLED screen (some bins)"],
    [W.sda, "SDA to the LEFT blue rail"], [W.scl, "SCL to the LEFT red rail"],
    [W.pwr, "VCC to the right red rail"], [W.gnd, "GND to the right blue rail"],
    ["h", "8  Distance sensor"],
    [W.sda, "SDA to the LEFT blue rail"], [W.scl, "SCL to the LEFT red rail"],
    [W.pwr, "VIN to the right red rail"], [W.gnd, "GND to the right blue rail"],
    ["h", "9  Soil thermometer"],
    [W.probe, "yellow to i12"], [W.pwr, "red to the red rail"], [W.gnd, "black to the blue rail"],
    ["h", "10  Soil moisture"],
    [W.probe, "yellow to j10"], [W.pwr, "red to the red rail"], [W.gnd, "black to the blue rail"],
    ["h", "11  Fan, last"],
    [W.pwr, "red to i25"], [W.gnd, "black to b25"],
  ];
  let leg = "", yy = ly;
  const panelH = rows.reduce((h, r) => h + (r[0] === "h" ? 26 : 19), 0) + 22;
  leg += `<rect x="${lx - 16}" y="${ly - 26}" width="300" height="${panelH}" rx="9" fill="#FFFFFF" stroke="#E1E8EF" stroke-width="1.5"/>`;
  for (const [c, t] of rows) {
    if (c === "h") { yy += 7; leg += text(lx, yy, t, { size: 12.5, color: C.navy, bold: true }); yy += 19; continue; }
    if (c) {
      if (CASED().includes(c)) leg += `<line x1="${lx}" y1="${yy - 4}" x2="${lx + 22}" y2="${yy - 4}" stroke="${CASING}" stroke-width="6.6" stroke-linecap="round"/>`;
      leg += `<line x1="${lx}" y1="${yy - 4}" x2="${lx + 22}" y2="${yy - 4}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
    }
    leg += text(lx + 30, yy, t, { size: 11, color: C.ink });
    yy += 19;
  }
  const head = text(40, 36, "worm bin on the breadboard", { size: 22, color: C.navy, bold: true })
    + text(40, 55, "half-size board (30 rows)  ·  a1 = column a, row 1  ·  left pin N is in row N  ·  RIGHT rails are power (3V3, GND), LEFT rails are data (SDA, SCL)", { size: 12.5, color: C.gray });
  const foot = text(40, 946, "Maker Lab Kids  ·  Pico 2 W  ·  the five holes of a row (a-e, or f-j) are joined inside the board; the rails run the whole length", { size: 10.5, color: C.gray })
    + text(1290, 946, "MakerLabKids.com", { size: 10.5, color: C.blue, anchor: "end", bold: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1320 960" font-family="Arial, Helvetica, sans-serif">`
    + `<rect width="1320" height="960" fill="#FFFFFF"/>` + head + s + leg + foot + `</svg>`;
};

const names = Object.keys(projects);
for (const name of names) {
  const svg = projects[name]();
  fs.writeFileSync(path.join(OUT, name + ".svg"), svg);
  console.log("wrote docs/wiring/" + name + ".svg (" + svg.length + " bytes)");
}
console.log("done:", names.length, "diagrams");
