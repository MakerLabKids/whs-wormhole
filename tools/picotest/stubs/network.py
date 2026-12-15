STA_IF = 0; AP_IF = 1
WORLD = {"present": set(["WormHole"]), "ip": "192.168.81.120", "connect_ticks": 2, "stations": [], "scans": 0}
class WLAN:
    instances = {}
    kept = {}     # like the real chip: a fixed address outlives a soft reset (a new WLAN object), until active(False)
    def __init__(self, kind):
        self.kind = kind; self._active = False; self._ssid = None; self._pending = 0
        self._essid = None; self.ifcfg = ("0.0.0.0", "255.255.255.0", "0.0.0.0", "0.0.0.0")
        self.last_bssid = None
        if kind == STA_IF and WLAN.kept.get(kind):
            self.ifcfg = WLAN.kept[kind]; self.static = True; self._active = True
        WLAN.instances[kind] = self
    def active(self, v=None):
        if v is None: return self._active
        if v:
            # the rp2 port cannot run AP and STA together; make the test fail loudly if the firmware tries
            other = WLAN.instances.get(1 - self.kind)
            if other is not None and other is not self and other._active:
                raise OSError("rp2: AP and STA cannot both be active")
        self._active = bool(v)
        if v and self.kind == AP_IF and not getattr(self, "static", False):
            self.ifcfg = ("192.168.4.1", "255.255.255.0", "192.168.4.1", "192.168.4.1")
        if not v: self._ssid = None; self.static = False; WLAN.kept.pop(self.kind, None)
    def scan(self):
        if not self._active: raise OSError("scan on inactive interface")
        WORLD["scans"] += 1
        aps = WORLD.get("aps")             # several access points: [(ssid, bssid, rssi[, subnet])]
        if aps:
            return [(a[0].encode(), a[1], 6, a[2], 3, False) for a in aps if a[0] in WORLD["present"]]
        return [(n.encode(), b"\x00"*6, 6, -60, 3, False) for n in WORLD["present"]]
    def connect(self, ssid, pw, bssid=None):
        self.last_bssid = bssid
        self._ssid = ssid; self._pending = WORLD["connect_ticks"]
    def disconnect(self): self._ssid = None
    def isconnected(self):
        if self.kind == AP_IF: return False
        if not self._ssid or self._ssid not in WORLD["present"]: return False
        if self.last_bssid is not None and self.last_bssid in WORLD.get("refuse", ()): return False   # that access point turns us away
        if self._pending > 0:
            self._pending -= 1; return False
        return True
    def ifconfig(self, cfg=None):
        if cfg:
            self.ifcfg = cfg; self.static = True
            if self.kind == STA_IF: WLAN.kept[self.kind] = cfg
            return
        if self.kind == STA_IF and not getattr(self, "static", False):
            net = subnet_of(self.last_bssid)
            if net:                          # the lease comes from the network of the access point joined
                return (net + ".120", "255.255.255.0", net + ".1", net + ".1")
            return (WORLD["ip"], "255.255.255.0", "192.168.81.1", "192.168.81.1")
        return self.ifcfg
    def config(self, *a, **k):
        if "essid" in k:
            self._essid = k["essid"]
            # like the real chip under MicroPython 1.29: naming the hotspot restarts it at its
            # default address, so an address set BEFORE the name is lost (seen 2026-12-01)
            if self.kind == AP_IF:
                self.ifcfg = ("192.168.4.1", "255.255.255.0", "192.168.4.1", self.ifcfg[3])
    def status(self, what=None):
        if what == "rssi": return -61
        if what == "stations": return list(WORLD["stations"]) if (self.kind == AP_IF and self._active) else []
        return 3


def subnet_of(bssid):
    """The subnet behind an access point, when WORLD["aps"] gives one (its 4th field)."""
    for a in WORLD.get("aps") or []:
        if len(a) > 3 and a[1] == bssid:
            return a[3]
    return None
