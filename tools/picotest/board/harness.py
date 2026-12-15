import sys
sys.path.insert(0, "../stubs"); sys.path.insert(0, ".")
import faketime, sockshim
sys.modules["time"] = faketime
import time, json, socket
import picolab
picolab.PORT = 8212
import network

def data_fn():
    return {"ok": True, "in_temp_c": 21.5 + (time.ticks_ms() % 7) / 10, "moist1_pct": 40.0,
            "probe_temps_c": [20.1, None], "relay": 0, "parts": [{"name": "x", "ok": True}]}

SETS = []
ROUTES = [("/set", lambda req: (SETS.append(picolab.query_str(req, "angle")) or {"ok": True}))]

def step(n, sec=1):
    for _ in range(n):
        app.poll(data_fn, routes=ROUTES)
        faketime.advance(sec)

def http_get(path):
    # single-threaded: the server only accepts inside app.poll(), so pump it
    s = socket.socket(); s.connect(socket.getaddrinfo("127.0.0.1", 8212)[0][-1])
    s.send(("GET %s HTTP/1.0\r\n\r\n" % path).encode())
    s.settimeout(0.05)
    out = b""
    for i in range(400):
        app.poll(data_fn, routes=ROUTES)
        try:
            c = s.recv(4096)
            if not c:
                break
            out += c
        except OSError:
            pass
    s.close()
    return out

def http_burrow(path):
    s = socket.socket(); s.connect(socket.getaddrinfo("127.0.0.1", 8211)[0][-1])
    s.send(("GET %s HTTP/1.0\r\n\r\n" % path).encode())
    out = b""
    while True:
        c = s.recv(4096)
        if not c:
            break
        out += c
    s.close()
    return out.split(b"\r\n\r\n", 1)[1]

checks = []
def check(name, cond):
    checks.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name)

import os
for f in (os.listdir("buf") if "buf" in os.listdir() else []):   # a clean board for every run
    os.remove("buf/" + f)
for f in ("boot.txt", "clock.txt", "ap.txt"):
    try:
        os.remove(f)
    except OSError:
        pass
app = picolab.WebApp()
check("boot: joined WormHole as <subnet>.<bin> (bin 7, static, not the .120 lease)", app.joined == "WormHole" and app.ip == "192.168.81.7"
      and network.WLAN.instances[network.STA_IF].ifcfg[0] == "192.168.81.7")
check("boot: no hotspot while joined", app.ap is None)
check("identity carries bin", app.identity().get("bin", {}).get("team") == "Dirt Vader")
step(8)                                           # first push is due 5 s after joining
check("push accepted by Burrow", app.edge_ok and app.edge == "127.0.0.1:8211" and app.edge_ts is not None)
check("now_ts derived from Burrow", app.now_ts() is not None)
d = json.loads(http_get("/data").split(b"\r\n\r\n", 1)[1])
check("/data has bin + edge + mode", d.get("bin", {}).get("bin") == 7 and d.get("edge") == "127.0.0.1:8211" and d["mode"] == "joined")
# the PIN: changes need it, reads do not, five misses lock the door for a minute
pin = app.pin()
# the website's class lists name the bin: the card rides on a push reply and is kept in bin.json
_card_text, _card = open("bin.json").read(), dict(app.bin)
check("team card from the website is taken and saved", app._take_ident({"team": "Cucumber Bush", "period": 2, "teacher": "Sliger", "group": 1, "bin": 99}) is True
      and json.load(open("bin.json")) == app.bin and app.bin["team"] == "Cucumber Bush" and app.bin["teacher"] == "Sliger" and app.bin["bin"] == 7)
check("the same card again writes nothing", app._take_ident({"team": "Cucumber Bush", "period": 2, "teacher": "Sliger", "group": 1}) is False)
check("the name and PIN stay the board's own", app.name == "Dirt Vader" and app.identity()["bin"]["team"] == "Cucumber Bush")
with open("bin.json", "w") as _f:
  _f.write(_card_text)
app.bin = _card
# the board's own log lines ride on its pushes and are let go once a Burrow has them
picolab.log("harness: a line for the journal")
_sent = []
_real_post0 = picolab._http_post_json
def _spy(host, port, path, body, **k):
  _sent.append(json.loads(body))
  return _real_post0(host, port, path, body, **k)
picolab._http_post_json = _spy
app._push_due = 0
step(5)
picolab._http_post_json = _real_post0
check("a push carries the board's recent log lines", _sent and any("harness: a line for the journal" in x for x in _sent[-1].get("log", [])) and len(_sent[-1]["log"]) <= picolab.JOURNAL_SEND)
check("an accepted push lets go of the lines it carried", not any("harness: a line" in x[1] for x in picolab._journal))
# a Burrow that took the reading but whose reply cannot be read is still a Burrow that hears us
# (2026-12-07: a reply too long for the board made it say "No Burrow hears this bin" and hop Burrows)
_real_post, _kept = picolab._http_post_json, (app.buffer.pending() if app.buffer else 0)
picolab._http_post_json = lambda *a, **k: (200, None)
app._push_due = 0
step(5)
check("an unreadable 200 reply: the Burrow still counts as hearing us", app.edge_ok is True and app.link() != "none" and app._edge_i == 0)
check("and nothing is kept back to send again", (app.buffer.pending() if app.buffer else 0) == _kept)
picolab._http_post_json = _real_post
app._push_due = 0
step(5)
check("pin follows the rule (Dirt Vader @ .7: i=9+7, e=5+7)", pin == picolab.pin_for("Dirt Vader", "192.168.81.7") == "1612")
r = http_get("/set?angle=90")
check("/set without the PIN is refused", r.startswith(b"HTTP/1.0 403") and b'"pin"' in r and SETS == [])
r = http_get("/set?angle=90&pin=" + pin)
check("/set with the PIN works", r.startswith(b"HTTP/1.0 200") and SETS == ["90"])
r = http_get("/name?pin=" + pin + "&name=")
check("/name rejects an empty name", b"error" in r and app._restart_at is None)
# a rename takes two steps: propose -> the new PIN comes back -> type it in to finish
import os
had = open(picolab.NAME_FILE).read() if picolab.NAME_FILE in os.listdir() else None
newpin = picolab.pin_for("Worm Town", app.ip)
r = http_get("/name?pin=" + pin + "&name=Worm%20Town")
check("rename step 1 only proposes and shows the new PIN", b'"pending": true' in r.replace(b'":t', b'": t') and newpin.encode() in r and app._restart_at is None)
r = http_get("/name?pin=" + pin + "&name=Worm%20Town&confirm=0000")
check("a wrong new PIN does not rename", b'"confirm"' in r and app._restart_at is None)
r = http_get("/name?pin=" + pin + "&name=Worm%20Town&confirm=" + newpin)
check("the right new PIN renames and restarts", b'"renamed": true' in r.replace(b'":t', b'": t') and app._restart_at is not None and open(picolab.NAME_FILE).read() == "Worm Town")
app._restart_at = None
if had is None:
    os.remove(picolab.NAME_FILE)
else:
    open(picolab.NAME_FILE, "w").write(had)
for i in range(5):
    http_get("/set?angle=1&pin=0000")
r = http_get("/set?angle=1&pin=" + pin)
check("link(): a Burrow without the internet reads 'burrow'", app.link() == "burrow")
check("five wrong PINs lock even the right one", r.startswith(b"HTTP/1.0 403") and b'"locked": true' in r.replace(b'":t', b'": t'))
faketime.advance(61)
r = http_get("/set?angle=2&pin=" + pin)
check("the lock lifts after a minute", r.startswith(b"HTTP/1.0 200") and SETS[-1] == "2")
d = json.loads(http_get("/data").split(b"\r\n\r\n", 1)[1])
check("/data needs no PIN and does not leak it", d.get("name") == "Dirt Vader" and "pin" not in json.dumps(d))

# history: three 5-minute samples
step(3, 300)
h = json.loads(http_get("/history").split(b"\r\n\r\n", 1)[1])
check("/history has samples", h["n"] >= 3 and "in_temp_c" in h["m"] and "probe_temps_c_0" in h["m"] and len(h["t"]) == h["n"])
check("/history nulls for missing", h["m"]["probe_temps_c_0"][0] is not None and "relay" not in h["m"])
# lose the network: every push from here on goes to the flash buffer
network.WORLD["present"] = set()
step(2)
check("loss noticed", app.joined is None and app.ap is None)
check("buffer empty at the loss", app.buffer is not None and app.buffer.pending() == 0)
step(65)
check("hotspot opened 60 s after loss (station off) at 192.168.4.<bin>", app.ap is not None and app.ip == "192.168.4.7"
      and not network.WLAN.instances[network.STA_IF].active())
check("mode is ap", app.identity()["mode"] == "ap")
scans = network.WORLD["scans"]
step(130)                                         # one rescan with nothing around: hotspot comes back
check("rescanned and put the hotspot back", network.WORLD["scans"] > scans and app.joined is None and app.ap is not None)
# a phone is on the hotspot: do not yank it
network.WORLD["stations"] = ["phone"]
scans = network.WORLD["scans"]
step(130)
check("no rescan while a phone is on the hotspot", network.WORLD["scans"] == scans and app.ap is not None)
network.WORLD["stations"] = []
buffered = app.buffer.pending()
check("pushes buffered while lost (%d)" % buffered, buffered >= 5)
check("link(): no Burrow reads 'none' while lost", app.link() == "none")
for name in app.buffer.files:
    print("   buffered in", name, [(r[0], r[1]) for r in app.buffer.records(name)])
network.WORLD["present"] = set(["WormHole"])
step(130)                                         # next rescan finds it and joins
check("rejoined after network returned", app.joined == "WormHole" and app.ip == "192.168.81.7")
check("hotspot closed on rejoin (rp2: one interface at a time)", app.ap is None and app.identity()["mode"] == "joined")
step(10)
check("push resumed after rejoin", app.edge_ok)
check("buffer drained into the Burrow", app.buffer.pending() == 0)
st = json.loads(http_burrow("/api/status"))
check("Burrow counted the backfill rows", st.get("counts", {}).get("backfill", 0) == buffered)
# hotspot hold has a limit: a phone on the hotspot for 10 min still gets a rescan
network.WORLD["present"] = set()
step(70)
network.WORLD["stations"] = ["phone"]
network.WORLD["present"] = set(["WormHole"])
scans = network.WORLD["scans"]
step(790)                                         # hold starts at the first deferred rescan (+120), lasts 600
check("rescan happens anyway after 10 min of hotspot use", network.WORLD["scans"] > scans and app.joined == "WormHole")
check("same PIN on the hotspot and the classroom network", picolab.pin_for("Dirt Vader", "192.168.4.7") == pin)
# rescue ladder: wormmaster beats WormHole when present
network.WORLD["stations"] = []
network.WORLD["present"] = set()
step(70)
network.WORLD["present"] = set(["WormHole", "wormmaster"])
step(130)
check("ladder prefers wormmaster", app.joined == "wormmaster")
# a network whose Burrows never answer: leave it after DEAD_NET_S, avoid that access point, rejoin elsewhere
app.edges = ["127.0.0.1:1"]                       # every push refused from here on (nothing listens on port 1)
app._edge_i = 0; app.edge_ok = False; app._push_due = 0
step(picolab.DEAD_NET_S - 30)
check("still on the network before DEAD_NET_S", app.joined == "wormmaster")
step(70)
check("walked away from the dead network after DEAD_NET_S", app.net_leaves == 1)   # (it rejoins at once: the stub has one AP, so the grudge is forgiven)
network.WORLD["present"] = set(["WormHole", "wormmaster"])
step(130)
check("rejoined, asking for an access point it has not given up on", app.joined is not None and network.WLAN.instances[network.STA_IF].last_bssid is not None)
app.close()

# A restart that lands on an access point that carries nothing (2026-12-09: bins 48 and 59 joined in 5 s
# after an update, then no Burrow answered for 10 and 20 minutes, 5 minutes per try, nothing logged).
BAD, GOOD = b"\xaa\xbb\xcc\x00\x00\x01", b"\xaa\xbb\xcc\x00\x00\x02"
network.WORLD["present"] = set(["WormHole"])
network.WORLD["aps"] = [("WormHole", BAD, -50), ("WormHole", GOOD, -58)]
def _ap_post(host, port, path, body, **k):
    if network.WLAN.instances[network.STA_IF].last_bssid == BAD:
        raise OSError(110)
    return _real_post0(host, port, path, body, **k)
picolab._http_post_json = _ap_post
try:
    os.remove("ap.txt")
except OSError:
    pass
def _lines(t):
    return [x[1] for x in picolab._journal if t in x[1]]
app = picolab.WebApp()
sta = lambda: network.WLAN.instances[network.STA_IF]
check("restart, nothing remembered: the loudest access point", sta().last_bssid == BAD and app.joined == "WormHole")
check("the join line names the access point", any("via access point 00:00:01 (-50 dBm)" in x for x in _lines("Joined WormHole")))
step(picolab.DEAD_NET_FRESH_S - 10)
check("pushes fail there, and it says why, once per address", len(_lines("push: 127.0.0.1:8211 no answer")) == 1 and app.net_leaves == 0)
step(20)
check("no Burrow since power-on: it leaves after DEAD_NET_FRESH_S, not DEAD_NET_S", app.net_leaves == 1
      and any("leaving its access point 00:00:01" in x for x in _lines("has no working Burrow after %ds" % picolab.DEAD_NET_FRESH_S)))
step(40)
check("rejoins on the other access point, and a Burrow takes its push", sta().last_bssid == GOOD and app.edge_ok)
check("that access point is kept on flash", picolab._read_ap() == ("WormHole", GOOD) and _lines("carries our pushes"))
app.close()
app = picolab.WebApp()
check("the next restart goes back to it, though another is louder", sta().last_bssid == GOOD)
step(8)
check("and its first push is taken", app.edge_ok)
app.close()
network.WORLD["aps"] = [("WormHole", BAD, -40), ("WormHole", GOOD, -70)]
app = picolab.WebApp()
check("unless the remembered one is much weaker than the loudest", sta().last_bssid == BAD)
app.close()

# A restart onto the OTHER network: the real cause (2026-12-09). Bin 36 was 192.168.80.36 on one access
# point's network, restarted, joined the other (192.168.81.x) and still called itself .80.36: the fixed
# address outlives a soft reset and a rejoin, no Burrow answered on the wrong subnet. A join must ask the
# network it lands on for an address, then fix <that subnet>.<bin>.
N80, N81 = b"\x84\xd2\x0b\x00\x00\x01", b"\xa9\x41\xf1\x00\x00\x02"
network.WORLD["aps"] = [("WormHole", N80, -45, "192.168.80"), ("WormHole", N81, -60, "192.168.81")]
def _net_post(host, port, path, body, **k):
    st = network.WLAN.instances[network.STA_IF]
    if st.ifcfg[0].rsplit(".", 1)[0] != network.subnet_of(st.last_bssid):
        raise OSError(110)                 # on the wrong subnet nothing answers
    return _real_post0(host, port, path, body, **k)
picolab._http_post_json = _net_post
for _f in ("ap.txt",):
    try:
        os.remove(_f)
    except OSError:
        pass
network.WLAN.kept.clear()                           # a power-on: nothing kept on the chip
app = picolab.WebApp()
step(8)
check("on the 80 network: 192.168.80.7, and a Burrow takes the push", app.ip == "192.168.80.7" and app.edge_ok)
app.close()                                         # a soft reset: the chip keeps its fixed address
network.WORLD["aps"] = [("WormHole", N81, -50, "192.168.81")]
app = picolab.WebApp()
check("restarted where only the 81 network reaches: it takes 192.168.81.7", app.ip == "192.168.81.7" and sta().last_bssid == N81)
step(8)
check("and its first push is taken", app.edge_ok)
app.close()

# An access point that turns new joins away (2026-12-15: WormHole's a9:41:f1 refused bins 30, 48, 50, 63 and
# 71 after a restart while its own bins stayed on; each went back to it, as ap.txt said, failed, and never tried
# the other one: "could not join WormHole", hotspot, the same every 2 minutes). Bin 50, over USB, got in at
# once on the other access point.
network.WORLD["aps"] = [("WormHole", N80, -42, "192.168.80"), ("WormHole", N81, -57, "192.168.81")]
network.WORLD["refuse"] = set([N81])
with open("ap.txt", "w") as f:
    f.write("WormHole\n" + "".join("%02x" % c for c in N81) + "\n")
network.WLAN.kept.clear()
app = picolab.WebApp()
check("the remembered access point refuses: it joins the other one", app.joined == "WormHole" and sta().last_bssid == N80 and app.ip == "192.168.80.7")
check("says so, and forgets the one that refused", any("would not take us" in x for x in _lines("Wi-Fi: access point")) and picolab._read_ap() is None)
step(8)
check("a Burrow takes its push, and the new one is kept", app.edge_ok and picolab._read_ap() == ("WormHole", N80))
app.close()
network.WORLD["refuse"] = set([N80, N81])           # neither takes it: the hotspot, then the 2-minute look
network.WLAN.kept.clear()
app = picolab.WebApp()
check("no access point takes it: its own hotspot", app.joined is None)
network.WORLD["refuse"] = set([N81])                # the remembered one (N80 now) still fine, N81 not
step(picolab.RESCAN_EVERY_S + 30)
check("the hotspot's look finds the one that takes it", app.joined == "WormHole" and sta().last_bssid == N80)
app.close()
network.WORLD["refuse"] = set()
del network.WORLD["aps"]
picolab._http_post_json = _real_post0
bad = [n for n, ok in checks if not ok]
print("\n%d checks, %d failed %s" % (len(checks), len(bad), bad))
sys.exit(1 if bad else 0)
