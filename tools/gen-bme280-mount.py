#!/usr/bin/env python3
"""Draw the two BME280 mounting slides (1600x900 SVG) into docs/wiring/.

  bme280-mount.svg      A: on the screen stand's screw, board flat against the lid, one nut
  bme280-mount-fan.svg  B: on one of the fan's corner screws, under the fan, swung out past the fan

Both share the lid, the board, the jumpers, the wire loop and the wire key, so they stay in step.
Run: python3 tools/gen-bme280-mount.py
"""
import math, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'docs', 'wiring')
NS = "font-family=\"'Nunito Sans', Arial, sans-serif\""
GRAY = f'font-size="14" font-weight="600" fill="#5b6475" {NS}'
NAVY, RED = '#1b2f5e', '#c8102e'


def head(title_tail, sub, aria):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" font-family="Fredoka, 'Nunito Sans', Arial, Helvetica, sans-serif" role="img" aria-label="{aria}">
  <rect width="1600" height="900" fill="#ffffff"/>
  <text x="40" y="40" font-size="14" font-weight="800" fill="{RED}" letter-spacing="2.5">ASSEMBLY · BME280 AIR SENSOR</text>
  <text x="40" y="84" font-size="40" font-weight="700" fill="{NAVY}">Mount the air sensor <tspan fill="#5fae3a">{title_tail}</tspan></text>
  <text x="40" y="114" font-size="18" fill="#5b6475">{sub}</text>
  <rect x="40" y="270" width="970" height="590" rx="16" fill="#f6f1e7"/>
  <text x="62" y="840" font-size="15" font-weight="800" fill="#7a5038" letter-spacing="2">INSIDE THE BIN ↓</text>
  <path d="M640 826 q14 -14 28 0 t28 0 t28 0" fill="none" stroke="#e8879b" stroke-width="9" stroke-linecap="round"/>
  <circle cx="725" cy="823" r="2" fill="#5b3a29"/>
'''


def lid(solid):
    """The lid cut open. solid = list of (x0, x1) spans with no honeycomb hole (screws)."""
    holes = []
    x = 72
    while x < 968:
        blocked = any(a < x + 18 and x < b for a, b in solid + [(772, 880)])
        if not blocked:
            holes.append(f'<rect x="{x}" y="230" width="18" height="40"/>')
        x += 34
    return f'''  <rect x="60" y="230" width="920" height="40" fill="#f2c400"/>
  <rect x="60" y="262" width="920" height="8" fill="#d9ab00"/>
  <g fill="#fffbe6" stroke="#d9ab00" stroke-width="1.5">{''.join(holes)}</g>
  <rect x="790" y="230" width="70" height="40" fill="#fffbe6"/>
  <rect x="776" y="214" width="14" height="56" rx="2" fill="#1d2430"/><rect x="860" y="214" width="14" height="56" rx="2" fill="#1d2430"/>
  <path d="M60 230 H980" stroke="#b8860b" stroke-width="2"/>
  <text x="884" y="222" font-size="14" font-weight="800" fill="#b8860b" letter-spacing="1">3D-PRINTED LID</text>
  <text x="768" y="210" font-size="12.5" font-weight="800" fill="{NAVY}" text-anchor="end" {NS}>wire port</text>
'''


def pan_head(x, y):
    """A pan-head screw head sitting on y, centred on x."""
    return (f'<path d="M{x-24} {y} q0 -14 24 -14 q24 0 24 14z" fill="#aeb6bf" stroke="#6b7680" stroke-width="1.5"/>'
            f'<path d="M{x-8} {y-7} h16 M{x} {y-12} v10" stroke="#6b7680" stroke-width="2"/>')


def nut(x, y):
    """Side view of a nut, top edge at y, centred on x."""
    return (f'<rect x="{x-36}" y="{y}" width="72" height="31" rx="2" fill="#aeb6bf" stroke="#6b7680" stroke-width="1.5"/>'
            f'<path d="M{x-18} {y} v31 M{x+18} {y} v31" stroke="#6b7680" stroke-width="1.5"/>')


def shank(x, y0, y1):
    return (f'<rect x="{x-19}" y="{y0}" width="38" height="{y1-y0}" fill="#9aa4b2" stroke="#6b7680" stroke-width="1.5"/>'
            f'<path d="M{x-19} {y1} l5 6 h28 l5 -6z" fill="#9aa4b2" stroke="#6b7680" stroke-width="1.5"/>'
            f'<g stroke="#7d8796" stroke-width="1.5"><path d="M{x-19} {y1-17} l38 -4 M{x-19} {y1-10} l38 -4 M{x-19} {y1-3} l38 -4"/></g>')


def board_side(dx, dy):
    """Board seen from the front, face down; drawn for the screw at x=332, board top y=301, then moved."""
    return f'''  <g transform="translate({dx} {dy})">
    <rect x="350" y="322" width="230" height="33" rx="2" fill="#23272f"/>
    <g fill="#d4a017" stroke="#a07800" stroke-width="1"><rect x="395" y="355" width="8" height="78" rx="2"/><rect x="494" y="355" width="8" height="78" rx="2"/><rect x="560" y="355" width="8" height="78" rx="2"/></g>
    <g font-size="12" font-weight="800" fill="#5b6475" text-anchor="middle" {NS}><text x="399" y="452">3Vo</text><text x="498" y="452">SDO</text><text x="564" y="452">CS</text></g>
    <rect x="300" y="301" width="330" height="21" rx="3" fill="#1d2430" stroke="#c99a1e" stroke-width="2"/>
    <rect x="300" y="322" width="52" height="39" rx="3" fill="#f4f1ea" stroke="#c9c2b3" stroke-width="1.5"/>
    <rect x="578" y="322" width="52" height="39" rx="3" fill="#f4f1ea" stroke="#c9c2b3" stroke-width="1.5"/>
    <rect x="392" y="322" width="18" height="7" fill="#111"/><rect x="520" y="322" width="22" height="7" fill="#111"/>
    <rect x="448" y="322" width="38" height="17" rx="2" fill="#c9ced6" stroke="#8b949c" stroke-width="1.5"/>
    <circle cx="467" cy="336" r="2.2" fill="#5b6475"/>
    <g fill="#23272f" stroke="#111" stroke-width="1.5"><rect x="349.5" y="357" width="33" height="183" rx="2"/><rect x="415.5" y="357" width="33" height="183" rx="2"/><rect x="448.5" y="357" width="33" height="183" rx="2"/><rect x="514.5" y="357" width="33" height="183" rx="2"/></g>
    <g fill="#3a404b"><rect x="361" y="368" width="10" height="12"/><rect x="427" y="368" width="10" height="12"/><rect x="460" y="368" width="10" height="12"/><rect x="526" y="368" width="10" height="12"/></g>
    <g font-size="13" font-weight="800" fill="#fff" text-anchor="middle" {NS}>
      <text transform="translate(370 460) rotate(-90)">VIN</text><text transform="translate(436 460) rotate(-90)">GND</text>
      <text transform="translate(469 460) rotate(-90)">SCK</text><text transform="translate(535 460) rotate(-90)">SDI</text>
    </g>
  </g>
'''


def wires(dx, dy):
    """Down from the jumpers, U-turn, up through the wire port, off to the Pico."""
    out = []
    for k, (px, col) in enumerate([(531, '#1e64b4'), (465, '#f2c400'), (432, '#1b1b1b'), (366, '#c62828')]):
        x, y0 = px + dx, 540 + dy
        ux, yb, ty = 805 + 14 * k, 600 + dy + 25 * k, 158 + 14 * k
        out.append(f'<path d="M{x} {y0} L{x} {yb-60} C{x} {yb+10} {ux} {yb+10} {ux} {yb-60} '
                   f'L{ux} {ty+30} Q{ux} {ty} {ux+30} {ty} L1000 {ty}" stroke="{col}"/>')
    return ('  <g fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">' + ''.join(out) + '</g>\n'
            f'  <text x="1000" y="146" font-size="15" font-weight="800" fill="{NAVY}" text-anchor="end">to the Pico 2 W →</text>\n')


def callout(n, x, y, lines, to, color=NAVY):
    """Numbered (or not, n=None) label; lines = [(text, style)], to = (from_xy, to_xy) leader or None."""
    s = ''
    if n:
        s += f'<circle cx="{x-20}" cy="{y-6}" r="13" fill="{NAVY}"/><text x="{x-20}" y="{y}" font-size="16" fill="#fff" text-anchor="middle">{n}</text>'
    for i, (t, style) in enumerate(lines):
        s += f'<text x="{x}" y="{y + 20 * i}" {style}>{t}</text>'
    if to:
        (fx, fy), (tx, ty) = to
        s += f'<path d="M{fx} {fy} L{tx} {ty}" fill="none" stroke="{color}" stroke-width="2"/><circle cx="{tx}" cy="{ty}" r="4" fill="{color}"/>'
    return '  ' + s + '\n'


B17 = f'font-size="17" font-weight="700" fill="{NAVY}"'
R15 = f'font-size="15" font-weight="700" fill="{RED}"'


def board_top():
    """The board seen from below, face up to us; its top-left hole (the screw) is at (1170, 210)."""
    return '''<rect x="1140" y="180" width="305" height="214" rx="14" fill="#1d2430" stroke="#c99a1e" stroke-width="3"/>
    <g fill="#f6f1e7" stroke="#9aa4b2" stroke-width="5"><circle cx="1415" cy="210" r="12"/><circle cx="1170" cy="364" r="12"/><circle cx="1415" cy="364" r="12"/></g>
    <rect x="1146" y="250" width="40" height="62" rx="4" fill="#f4f1ea" stroke="#c9c2b3" stroke-width="1.5"/>
    <rect x="1399" y="262" width="40" height="62" rx="4" fill="#f4f1ea" stroke="#c9c2b3" stroke-width="1.5"/>
    <rect x="1277" y="252" width="30" height="30" rx="3" fill="#c9ced6" stroke="#8b949c" stroke-width="1.5"/><circle cx="1292" cy="267" r="3" fill="#5b6475"/>
    <g fill="#111"><rect x="1222" y="262" width="22" height="12"/><rect x="1336" y="258" width="14" height="22"/><rect x="1225" y="290" width="10" height="7"/></g>
    <text x="1300" y="232" font-size="17" font-weight="700" fill="#fff" text-anchor="middle">BME280</text>
    <polygon points="1204,210 1187,239.4 1153,239.4 1136,210 1153,180.6 1187,180.6" fill="#aeb6bf" stroke="#6b7680" stroke-width="2"/>
    <circle cx="1170" cy="210" r="19" fill="#9aa4b2" stroke="#6b7680" stroke-width="2"/>
    <circle cx="1170" cy="210" r="13" fill="none" stroke="#7d8796" stroke-width="1.5" stroke-dasharray="3 3"/>
    <g font-size="11" font-weight="800" fill="#fff" text-anchor="middle" font-family="'Nunito Sans', Arial, sans-serif">
      <text x="1200.5" y="342">VIN</text><text x="1231" y="342">3Vo</text><text x="1261.5" y="342">GND</text><text x="1292" y="342">SCK</text>
      <text x="1322.5" y="342">SDO</text><text x="1353" y="342">SDI</text><text x="1383.5" y="342">CS</text>
    </g>
    <g fill="#7d8796"><circle cx="1231" cy="364" r="10"/><circle cx="1322.5" cy="364" r="10"/><circle cx="1383.5" cy="364" r="10"/></g>
    <g fill="#aeb6bf" stroke="#5b6475"><rect x="1227" y="360" width="8" height="8"/><rect x="1318.5" y="360" width="8" height="8"/><rect x="1379.5" y="360" width="8" height="8"/></g>
    <g fill="#ffffff" stroke="#c9d1de" stroke-width="1.5"><rect x="1186.5" y="350" width="28" height="28" rx="2"/><rect x="1247.5" y="350" width="28" height="28" rx="2"/><rect x="1278" y="350" width="28" height="28" rx="2"/><rect x="1339" y="350" width="28" height="28" rx="2"/></g>
    <circle cx="1200.5" cy="364" r="8" fill="#c62828"/><circle cx="1261.5" cy="364" r="8" fill="#1b1b1b" stroke="#666" stroke-width="1.5"/>
    <circle cx="1292" cy="364" r="8" fill="#f2c400"/><circle cx="1353" cy="364" r="8" fill="#1e64b4"/>'''


def key(y):
    """Which wire goes where, starting at heading baseline y."""
    rows = [('#c62828', 'VIN', '→ Pico 3V3 (power)'), ('#1b1b1b', 'GND', '→ Pico GND'),
            ('#f2c400', 'SCK', '→ GP1 · the slide calls it SCL'), ('#1e64b4', 'SDI', '→ GP0 · the slide calls it SDA')]
    s = f'  <text x="1070" y="{y}" font-size="18" font-weight="700" fill="{NAVY}">Which wire goes where</text>\n  <g font-size="16" {NS}>'
    for i, (c, pin, to) in enumerate(rows):
        yy = y + 31 + 32 * i
        stroke = ' stroke="#8b949c" stroke-width="1"' if pin == 'SCK' else ''
        s += (f'<rect x="1070" y="{yy-11}" width="34" height="12" rx="6" fill="{c}"{stroke}/>'
              f'<text x="1118" y="{yy}" font-weight="800" fill="{NAVY}">{pin}</text><text x="1180" y="{yy}" fill="#36404f">{to}</text>')
    s += (f'<text x="1070" y="{y+150}" font-size="14" font-weight="600" fill="#5b6475">3Vo, SDO and CS stay empty. <tspan font-weight="800" fill="{RED}">3Vo is an output:</tspan></text>'
          f'<text x="1070" y="{y+169}" font-size="14" font-weight="600" fill="#5b6475">power always goes into VIN, even at 3.3 V.</text></g>\n')
    return s


def tips(y0, blocks):
    """A cream box of (title, [lines]) blocks, from y0 down to 846."""
    s = f'  <rect x="1070" y="{y0}" width="490" height="{846-y0}" rx="14" fill="#fff8ec" stroke="#f1dcc0" stroke-width="2"/>\n'
    y = y0 + 32
    for title, lines in blocks:
        s += f'  <text x="1090" y="{y}" font-size="17" font-weight="700" fill="#7a5038">{title}</text>\n'
        y += 22
        for ln in lines:
            s += f'  <text x="1090" y="{y}" font-size="14.5" fill="#36404f" {NS}>{ln}</text>\n'
            y += 18
        y += 10
    return s


def foot():
    return '''  <text x="40" y="888" font-size="12.5" fill="#6b7280" font-family="Arial, Helvetica, sans-serif">Maker Lab Kids  ·  Adafruit BME280 (STEMMA QT)  ·  side view is cut through the lid; not to scale for the wires</text>
  <text x="1560" y="888" font-size="12.5" fill="#6b7280" text-anchor="end" font-family="Arial, Helvetica, sans-serif">MakerLabKids.com</text>
</svg>
'''


def jumpers_and_wires_callouts(dx, dy):
    return (callout(3, 74, 566 + max(dy, 0), [('4 jumpers onto the pins', B17), ('VIN · GND · SCK · SDI', GRAY)],
                    ((240, 548 + max(dy, 0)), (347 + dx, 499 + dy)))
            + callout(4, 904, 462, [('wires loop', B17)], None)
            + f'  <text x="870" y="486" {B17}>back up, out</text><text x="870" y="506" {GRAY}>through the wire port</text>\n')


# ---------------------------------------------------------------- A: the screen stand's screw
def slide_a():
    dy = -31                      # board straight under the lid: its top at y 270
    s = head('under the lid',
             "It hangs on the screen stand's screw, sensor side down; the wires loop back up through the wire port.",
             "Mounting the Adafruit BME280 under the worm bin lid: an M2.5 screw borrowed from the fan goes down through the screen stand and the lid, "
             "then the board, back flat against the lid with its sensor side and header pins facing down, then one nut; "
             "four jumpers on VIN, GND, SCK and SDI loop down and back up through the lid's wire port to the Pico")
    s += lid([(288, 378)])
    s += board_side(0, dy)
    s += f'''  <path d="M286 214 H470 V230 H286 Z" fill="#2b313c"/>
  <path d="M396 214 L466 214 L450 172 L424 172 Z" fill="#2b313c"/>
  <g transform="translate(440 168) rotate(-14) scale(.68)">
    <rect x="-62" y="-46" width="124" height="92" rx="9" fill="#2b313c"/><rect x="-50" y="-34" width="100" height="62" rx="3" fill="#0b1220"/>
    <text x="-42" y="-14" font-family="monospace" font-size="11" font-weight="700" fill="#e6f3ff">The Wrigglers</text>
    <text x="-42" y="4" font-family="monospace" font-size="11" font-weight="700" fill="#e6f3ff">AIR 24.4C</text>
    <text x="-42" y="20" font-family="monospace" font-size="11" font-weight="700" fill="#a6e07f">DIST 70mm</text>
  </g>
  <text x="496" y="166" {GRAY}>the screen, on its stand</text>
  {shank(332, 214, 375 + dy)}{nut(332, 322 + dy)}{pan_head(332, 214)}
'''
    s += wires(0, dy)
    s += callout(1, 74, 186, [('one fan screw (M2.5)', B17), ('through stand + lid', GRAY)], ((244, 183), (302, 206)))
    s += callout(2, 684, 300, [('board on,', B17)], None)
    s += callout(None, 652, 322, [('sensor side DOWN', R15), ('back flat on the lid', GRAY)], ((650, 300), (632, 282)))
    s += callout(None, 74, 364, [('the nut', B17), ('holds board + stand + lid', GRAY)], ((140, 358), (294, 309)))
    s += jumpers_and_wires_callouts(0, dy)
    s += callout(None, 652, 420, [('the sensor', f'font-size="17" font-weight="700" fill="{RED}"'), ('faces down into', GRAY), ('the bin air', GRAY)],
                 ((648, 412), (488, 304)), RED)
    s += f'''  <path d="M1040 140 V860" stroke="#e3e8f0" stroke-width="2"/>
  <text x="1070" y="160" font-size="21" font-weight="700" fill="{NAVY}">Looking up from inside the bin</text>
  {board_top()}
  <g font-size="14" font-weight="700" fill="{NAVY}"><text x="1132" y="190" text-anchor="end">screw end</text><text x="1132" y="208" text-anchor="end">+ nut</text></g>
  <text x="1132" y="420" font-size="13.5" font-weight="600" fill="#5b6475" {NS}>Use one corner hole on the side away from the pins.</text>
'''
    s += key(474)
    s += tips(656, [('Why face down?', ["Drips and dust can't settle on the sensor,", "and it still breathes the bin's air."]),
                    ('One fan screw, shared with the screen', ['Borrow one screw + nut from the fan.',
                                                              'Snug the nut: the board clamps the stand to the lid.',
                                                              'Leave the wires some slack in the loop, so lifting',
                                                              'the lid never pulls a jumper off.'])])
    return s + foot()


# ---------------------------------------------------------------- B: a fan corner screw, swung out
def fan_top(cx, cy):
    """A 30 mm fan seen from below at 6 px/mm, centred on (cx, cy)."""
    blades = ''.join(f'<path d="M0 0 q-8 -44 22 -66 q10 30 -22 66z" transform="translate({cx} {cy}) rotate({a})" fill="#9aa4b2"/>'
                     for a in range(0, 360, 72))
    nuts = ''.join(f'<polygon points="{" ".join(f"{x + 13*math.cos(math.radians(60*i)):.1f},{y + 13*math.sin(math.radians(60*i)):.1f}" for i in range(6))}" '
                   f'fill="#aeb6bf" stroke="#6b7680" stroke-width="1.5"/><circle cx="{x}" cy="{y}" r="6" fill="#9aa4b2" stroke="#6b7680"/>'
                   for x, y in [(cx - 72, cy - 72), (cx + 72, cy - 72), (cx - 72, cy + 72)])
    return (f'<rect x="{cx-90}" y="{cy-90}" width="180" height="180" rx="10" fill="#2b313c"/>'
            f'<circle cx="{cx}" cy="{cy}" r="82" fill="#3e4652"/>{blades}'
            f'<circle cx="{cx}" cy="{cy}" r="28" fill="#20252d"/><circle cx="{cx}" cy="{cy}" r="22" fill="#e9edf2"/>'
            f'<text x="{cx}" y="{cy+5}" font-size="13" font-weight="800" fill="#1d2430" text-anchor="middle">FAN</text>{nuts}')


def slide_b():
    dx, dy = 138, 60              # screw at x 470; board top at the fan's underside, y 361
    sx = 332 + dx
    s = head('on a fan corner',
             "It hangs from one of the fan's corner screws, swung out past the fan, sensor side down.",
             "Mounting the Adafruit BME280 on a fan corner: one of the fan's M2.5 corner screws goes down through the lid and the fan, "
             "then the board, swung out past the fan so it covers none of the blades, then the fan's nut; "
             "four jumpers on VIN, GND, SCK and SDI loop down and back up through the lid's wire port to the Pico")
    s += lid([(80, 152), (sx - 44, sx + 44)])
    # the fan, side view: 30 mm wide, 7 mm tall, under the lid between its two left-hand screws
    s += f'''  <rect x="98" y="270" width="390" height="91" rx="4" fill="#2b313c"/>
  <rect x="128" y="281" width="330" height="69" fill="#3e4652"/>
  <g fill="#9aa4b2"><rect x="170" y="284" width="26" height="63" rx="6"/><rect x="236" y="284" width="30" height="63" rx="6"/><rect x="318" y="284" width="30" height="63" rx="6"/><rect x="390" y="284" width="26" height="63" rx="6"/></g>
  <rect x="270" y="281" width="46" height="69" fill="#20252d"/>
  <text x="293" y="321" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">FAN</text>
  <g fill="none" stroke="#2a9fd8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".8">
    <path d="M180 480 V418 M168 430 l12 -12 l12 12"/><path d="M250 480 V418 M238 430 l12 -12 l12 12"/><path d="M320 480 V418 M308 430 l12 -12 l12 12"/>
  </g>
  <text x="250" y="402" font-size="15" font-weight="800" fill="#2a9fd8" text-anchor="middle">air: nothing in its way</text>
  {shank(116, 230, 380)}{nut(116, 361)}{pan_head(116, 230)}
'''
    s += board_side(dx, dy)
    s += f'  {shank(sx, 230, 375 + dy)}{nut(sx, 322 + dy)}{pan_head(sx, 230)}\n'
    s += wires(dx, dy)
    s += callout(1, 74, 186, [("one of the fan's screws", B17), ('through lid + fan', GRAY)], ((282, 186), (sx - 26, 222)))
    s += callout(2, 560, 300, [('board on,', B17)], None)
    s += callout(None, 528, 322, [('sensor side DOWN', R15), ('pins point down too', GRAY)], ((666, 334), (700, 360)))
    s += callout(None, 74, 530, [('the fan\'s nut', B17), ('now holds fan + board', GRAY)], ((190, 524), (sx - 38, 405)))
    s += jumpers_and_wires_callouts(dx, dy)
    # right: looking up, the board swung out past the fan's corner
    px, py = 1222, 338            # the fan's bottom-right corner screw (fan centre 1150, 266)
    s += f'''  <path d="M1040 140 V860" stroke="#e3e8f0" stroke-width="2"/>
  <text x="1070" y="152" font-size="21" font-weight="700" fill="{NAVY}">Looking up from inside the bin</text>
  {fan_top(1150, 266)}
  <g transform="translate({px} {py}) rotate(30) scale(.5) translate(-1170 -210)">{board_top()}</g>
  <path d="M1300 200 C1360 200 1392 240 1392 296" fill="none" stroke="{RED}" stroke-width="3" stroke-dasharray="7 6"/>
  <path d="M1383 284 l9 14 l9 -14" fill="none" stroke="{RED}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="1300" y="186" font-size="15" font-weight="800" fill="{RED}">swing it out</text>
  <text x="1410" y="318" font-size="14" font-weight="600" fill="#5b6475" {NS}>so it only covers</text>
  <text x="1410" y="336" font-size="14" font-weight="600" fill="#5b6475" {NS}>the fan's corner,</text>
  <text x="1410" y="354" font-size="14" font-weight="600" fill="#5b6475" {NS}>never the blades</text>
'''
    s += key(510)
    s += tips(700, [('One screw, two jobs', ["The fan's corner screw holds the fan and the sensor.",
                                             'Swing the board clear, then snug the nut so it stays.']),
                    ('Check the screw is long enough', ['It now goes through lid + fan + board + nut.',
                                                        'Try one before you do every bin.'])])
    return s + foot()


if __name__ == '__main__':
    for name, svg in [('bme280-mount.svg', slide_a()), ('bme280-mount-fan.svg', slide_b())]:
        with open(os.path.join(OUT, name), 'w') as f:
            f.write(svg)
        print('wrote', name)
