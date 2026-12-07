"""tunnel-watchdog: pure decisions, the reboot schedule, and whole runs against
a fake Opal / fake cloud / fake Wi-Fi (no network, no clock)."""
import importlib.util
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "tools", "routers"))
TMP = tempfile.mkdtemp()
os.environ["TUNNEL_CONFIG"] = os.path.join(TMP, "tunnel.json")
os.environ["BURROW_CONFIG"] = os.path.join(TMP, "burrow.json")
os.environ["TUNNEL_STATE"] = os.path.join(TMP, "state.json")
spec = importlib.util.spec_from_file_location("tunnel_watchdog", os.path.join(HERE, "..", "tunnel-watchdog.py"))
wd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wd)
wd.fetch_bins = lambda *a, **k: None   # main() never asks a real Burrow from the tests

H = 3600


class Decide(unittest.TestCase):
    def test_connected_with_cloud_is_ok(self):
        self.assertEqual(wd.decide({"state_s": "connected"}, True, None, 1000), "ok")

    def test_connected_without_cloud_holds_then_switches(self):
        # 2026-11-01 10:00: one failed check moved Tunnel 1 off a healthy backhaul
        self.assertEqual(wd.decide({"state_s": "connected"}, False, None, 1000), "hold")
        self.assertEqual(wd.decide({"state_s": "connected"}, False, None, 1000, 1000 - 30), "hold")
        self.assertEqual(wd.decide({"state_s": "connected"}, False, None, 1000, 1000 - wd.SWITCH_AFTER_S), "switch")

    def test_idle_joins(self):
        self.assertEqual(wd.decide({"state_s": "idle"}, False, None, 1000), "join")

    def test_holdoff_waits(self):
        self.assertEqual(wd.decide({"state_s": "connecting"}, False, 1000 - 30, 1000), "wait")
        self.assertEqual(wd.decide({"state_s": "idle"}, False, 1000 - wd.HOLDOFF_S - 1, 1000), "join")

    def test_empty_status_joins(self):
        self.assertEqual(wd.decide({}, False, None, 1000), "join")

    def test_cloud_unknown_counts_as_ok_when_connected(self):
        # no cloud_url configured: the repeater state is all we have
        self.assertEqual(wd.decide({"state_s": "connected"}, None, None, 1000), "ok")


class Upstreams(unittest.TestCase):
    UPS = [{"ssid": "BYLD", "encryption": "none", "key": "x"}, {"ssid": "WormHole-Core", "key": "k"}]

    def test_old_flat_config_is_one_upstream(self):
        ups = wd.upstreams_of({"host": "h", "password": "p", "ssid": "WormHole-Core", "key": "k", "band": "5g"})
        self.assertEqual(ups, [{"ssid": "WormHole-Core", "key": "k", "band": "5g"}])

    def test_new_list_wins(self):
        self.assertEqual(wd.upstreams_of({"upstreams": self.UPS, "ssid": "old"}), self.UPS)

    def test_prefers_first_visible(self):
        self.assertEqual(wd.pick_upstream(self.UPS, {"WormHole-Core", "BYLD"})["ssid"], "BYLD")
        self.assertEqual(wd.pick_upstream(self.UPS, {"WormHole-Core"})["ssid"], "WormHole-Core")
        self.assertIsNone(wd.pick_upstream(self.UPS, {"Other"}))

    def test_blind_pick_when_scan_failed(self):
        self.assertEqual(wd.pick_upstream(self.UPS, None)["ssid"], "BYLD")

    def test_switch_skips_the_dead_current_upstream(self):
        up = wd.pick_upstream(self.UPS, {"BYLD", "WormHole-Core"}, current_ssid="BYLD", current_failed=True)
        self.assertEqual(up["ssid"], "WormHole-Core")

    def test_hidden_upstream_is_dialed_blind(self):
        ups = [{"ssid": "BYLD"}, {"ssid": "Loki", "hidden": True}, {"ssid": "Guess"}]
        self.assertEqual(wd.pick_upstream(ups, {"Guess"})["ssid"], "Loki")        # hidden beats visible Guess
        self.assertEqual(wd.pick_upstream(ups, {"BYLD", "Guess"})["ssid"], "BYLD")  # but not a visible better one

    def test_missed_blind_join_moves_down_the_list(self):
        ups = [{"ssid": "Loki", "hidden": True}, {"ssid": "Guess"}]
        self.assertEqual(wd.pick_upstream(ups, {"Guess"}, skip_ssid="Loki")["ssid"], "Guess")
        # nothing else visible: the caller falls back to the plain pick, which is Loki again
        self.assertIsNone(wd.pick_upstream(ups, {"Other"}, skip_ssid="Loki"))
        self.assertEqual(wd.pick_upstream(ups, {"Other"})["ssid"], "Loki")

    def test_hidden_flag_is_not_sent_to_the_router(self):
        self.assertNotIn("hidden", wd.connect_params({"ssid": "Loki", "key": "k", "hidden": True}))

    def test_every_join_is_remembered(self):
        # GL.iNet saves a network only when the join says remember; without it the Opal's own
        # auto-connect had an empty list (Portal and Tunnel 3, 2026-11-01)
        for up in self.UPS:
            self.assertIs(wd.connect_params(up).get("remember"), True)

    def test_every_join_takes_the_manual_flag(self):
        # the Opal's auto-connect returns to the saved network flagged manual; without the flag
        # in the join it sometimes stayed on the previous network (Tunnel 2, 2026-11-01)
        for up in self.UPS:
            self.assertIs(wd.connect_params(up).get("manual"), True)

    def test_open_network_sends_no_key(self):
        self.assertNotIn("key", wd.connect_params(self.UPS[0]))
        self.assertIn("key", wd.connect_params(self.UPS[1]))


class ChronyKick(unittest.TestCase):
    ACT = "200 OK\n2 sources online\n0 sources offline\n0 sources doing burst (return to online)\n0 sources doing burst (return to offline)\n%d sources with unknown address\n"

    def test_unresolved_names_need_a_kick(self):
        self.assertTrue(wd.chrony_needs_kick(self.ACT % 6))

    def test_all_resolved_leaves_chrony_alone(self):
        self.assertFalse(wd.chrony_needs_kick(self.ACT % 0))
        self.assertFalse(wd.chrony_needs_kick(""))
        self.assertFalse(wd.chrony_needs_kick(None))


class RebootSchedule(unittest.TestCase):
    def test_first_reboot_after_15_minutes(self):
        self.assertFalse(wd.should_reboot(1000, [], 1000 + 14 * 60))
        self.assertTrue(wd.should_reboot(1000, [], 1000 + 15 * 60))

    def test_no_outage_no_reboot(self):
        self.assertFalse(wd.should_reboot(None, [], 99999))

    def test_then_hourly_three_times_then_daily(self):
        t0 = 1000
        r1 = t0 + 15 * 60
        self.assertEqual(wd.reboot_due_at(t0, [r1]), r1 + H)
        r2 = r1 + H
        self.assertEqual(wd.reboot_due_at(t0, [r1, r2]), r2 + H)
        r3 = r2 + H
        self.assertEqual(wd.reboot_due_at(t0, [r1, r2, r3]), r3 + H)
        r4 = r3 + H
        self.assertEqual(wd.reboot_due_at(t0, [r1, r2, r3, r4]), r4 + 86400)
        r5 = r4 + 86400
        self.assertEqual(wd.reboot_due_at(t0, [r1, r2, r3, r4, r5]), r5 + 86400)   # forever, daily

    def test_never_two_within_an_hour(self):
        t0 = 1000
        late_first = t0 + 5 * H      # the Pi was off; first reboot happened late
        self.assertGreaterEqual(wd.reboot_due_at(t0, [late_first]), late_first + H)


class Fallback(unittest.TestCase):
    SCAN = "AA\\:BB\\:CC\\:00\\:00\\:01:WormHole:70\nAA\\:BB\\:CC\\:00\\:00\\:02:WormHole:55\n" \
           "AA\\:BB\\:CC\\:00\\:00\\:03:BYLD:80\n:--:0\n"

    def test_parse_nmcli(self):
        rows = wd.parse_nmcli_scan(self.SCAN)
        self.assertEqual(rows[0], ("AA:BB:CC:00:00:01", "WormHole", 70))
        self.assertEqual(len(rows), 4)

    def test_picks_strongest_that_is_not_ours(self):
        rows = wd.parse_nmcli_scan(self.SCAN)
        self.assertEqual(wd.choose_fallback_bssid(rows, "WormHole", []), "AA:BB:CC:00:00:01")
        self.assertEqual(wd.choose_fallback_bssid(rows, "WormHole", ["aa:bb:cc:00:00:01"]), "AA:BB:CC:00:00:02")
        self.assertIsNone(wd.choose_fallback_bssid(rows, "WormHole", ["aa:bb:cc:00:00:01", "AA:BB:CC:00:00:02"]))


# ---- whole runs -----------------------------------------------------------
class FakeRouter:
    """Scripted Opal. state: repeater state_s; calls are recorded."""
    def __init__(self, host, timeout=8):
        self.host, self.timeout = host, timeout
        self.calls = []
        self.state = FakeRouter.NEXT_STATE
        self.visible = FakeRouter.NEXT_VISIBLE
        self.unreachable = FakeRouter.NEXT_UNREACHABLE
    NEXT_STATE = "connected"
    NEXT_VISIBLE = ["BYLD", "WormHole-Core"]
    NEXT_UNREACHABLE = False
    NEXT_AUTO = False
    NEXT_BACKHAUL = False
    NEXT_FORWARDS = []
    LOG = []

    def login(self, pw):
        if self.unreachable:
            raise OSError("timed out")

    def call(self, obj, method, params=None):
        FakeRouter.LOG.append((obj, method, params))
        if (obj, method) == ("repeater", "get_status"):
            return {"state_s": self.state, "ssid": "BYLD" if self.state == "connected" else None,
                    "signal": -61, "ipv4": {"ip": "10.1.2.3"}}
        if (obj, method) == ("repeater", "scan"):
            return {"res": [{"ssid": s} for s in self.visible]}
        if (obj, method) == ("system", "get_status"):
            return {"system": {"uptime": 12345, "load": [0.1, 0.1, 0.1]}}
        if (obj, method) == ("clients", "get_list"):
            return {"clients": [{"online": True}, {"online": False}, {"online": True}]}
        if (obj, method) == ("firewall", "get_port_forward_list"):
            return {"res": list(FakeRouter.NEXT_FORWARDS)}
        if (obj, method) == ("wifi", "get_config"):
            return {"res": [{"ifaces": [{"bssid": "94:83:C4:00:00:01"}]},
                            {"ifaces": [{"bssid": "94:83:C4:00:00:02", "name": "default_radio1", "ssid": "WormHole-Core", "enabled": FakeRouter.NEXT_BACKHAUL}]}]}
        if (obj, method) == ("wifi", "set_config"):
            p = params or {}
            if "ifaces" in p or "iface_name" not in p or not isinstance(p.get("enabled"), bool):
                raise RuntimeError("HTTP 500")                # what the real Opal does with the nested form
            if p["iface_name"] == "default_radio1":
                FakeRouter.NEXT_BACKHAUL = p["enabled"]
            return []
        if (obj, method) == ("repeater", "get_config"):
            return {"auto": FakeRouter.NEXT_AUTO, "smart_reconnect": True}
        if (obj, method) == ("repeater", "set_config"):
            FakeRouter.NEXT_AUTO = bool((params or {}).get("auto"))
            return []
        return {}


class FakeWifi:
    def __init__(self, cfg):
        self.cfg = cfg
        self._up = FakeWifi.UP
        self.actions = FakeWifi.ACTIONS
    UP = False
    ACTIONS = []
    AVAILABLE = True

    def available(self):
        return FakeWifi.AVAILABLE and bool(self.cfg and self.cfg.get("ssid"))

    def is_up(self):
        return self._up

    def up(self, exclude, own_mac=None, cloud_url=None):
        self.actions.append(("up", list(exclude)))
        self._up = True
        FakeWifi.UP = True
        return "AA:BB:CC:00:00:01"

    def down(self):
        self.actions.append(("down",))
        self._up = False
        FakeWifi.UP = False


def write(path, obj):
    with open(path, "w") as f:
        json.dump(obj, f)


class Runs(unittest.TestCase):
    def setUp(self):
        write(wd.CONFIG, {"host": "192.168.81.1", "password": "pw",
                          "upstreams": [{"ssid": "BYLD", "device": "radio0", "band": "2g", "encryption": "none"},
                                        {"ssid": "WormHole-Core", "key": "k", "device": "radio1", "band": "5g",
                                         "encryption": "psk2"}],
                          "wifi_fallback": {"ssid": "WormHole", "key": "w"}})
        write(wd.BURROW_CONFIG, {"cloud": {"url": "https://surface.example"}})
        try:
            os.remove(wd.STATE)
        except OSError:
            pass
        FakeRouter.LOG = []
        FakeRouter.NEXT_STATE, FakeRouter.NEXT_UNREACHABLE = "connected", False
        FakeRouter.NEXT_VISIBLE = ["BYLD", "WormHole-Core"]
        FakeRouter.NEXT_FORWARDS = []
        FakeWifi.UP, FakeWifi.ACTIONS, FakeWifi.AVAILABLE = False, [], True
        self.cloud = True

    def run_at(self, t):
        return wd.main(now=t, router_factory=FakeRouter, cloud_check=lambda url: self.cloud, wifi_factory=FakeWifi)

    def state(self):
        return json.load(open(wd.STATE))

    def calls(self, obj, method):
        return [p for o, m, p in FakeRouter.LOG if (o, m) == (obj, method)]

    def test_tunnel_pi_gets_dashboard_and_ssh_forwards(self):
        write(wd.BURROW_CONFIG, {"room": 1, "cloud": {"url": "https://surface.example"}})
        self.run_at(1000)
        adds = self.calls("firewall", "add_port_forward")
        self.assertEqual([(a["src_dport"], a["dest_ip"], a["dest_port"]) for a in adds],
                         [("8080", "192.168.81.10", "8080"), ("22", "192.168.81.10", "22"), ("5201", "192.168.81.10", "5201")])
        self.assertIn("port forward added: tcp 22 -> Pi", [e[1] for e in self.state()["events"]])
        # next run: the Opal has them, nothing is added again
        FakeRouter.NEXT_FORWARDS = [{"src_dport": "8080", "dest_ip": "192.168.81.10", "proto": "tcp"},
                                    {"src_dport": "22", "dest_ip": "192.168.81.10", "proto": "tcp"},
                                    {"src_dport": "5201", "dest_ip": "192.168.81.10", "proto": "tcp"}]
        FakeRouter.LOG = []
        self.run_at(1120)
        self.assertEqual(self.calls("firewall", "add_port_forward"), [])

    def test_portal_pi_never_gets_forwards(self):
        write(wd.CONFIG, {"host": "192.168.80.1", "password": "pw",
                          "upstreams": [{"ssid": "BYLD", "device": "radio0", "band": "2g", "encryption": "none"}]})
        write(wd.BURROW_CONFIG, {"room": 0, "cloud": {"url": "https://surface.example"}})
        self.run_at(1000)
        self.assertEqual(self.calls("firewall", "add_port_forward"), [])

    def test_healthy_run_records_diagnostics(self):
        self.run_at(1000)
        st = self.state()
        self.assertEqual(st["state"], "ok")
        self.assertTrue(st["cloud_ok"])
        self.assertEqual(st["repeater"]["ssid"], "BYLD")
        self.assertEqual(st["repeater"]["ip"], "10.1.2.3")
        self.assertEqual(st["clients"], 2)
        self.assertEqual(st["uptime_s"], 12345)
        self.assertEqual(st["own_bssids"], ["94:83:C4:00:00:01", "94:83:C4:00:00:02"])
        self.assertEqual(st["wifi_fallback"], "off")
        self.assertFalse(self.calls("repeater", "connect"))
        self.assertFalse(self.calls("system", "reboot"))

    def test_idle_repeater_joins_preferred_visible_upstream(self):
        FakeRouter.NEXT_STATE = "idle"
        self.cloud = False
        self.run_at(1000)
        c = self.calls("repeater", "connect")
        self.assertEqual(len(c), 1)
        self.assertEqual(c[0]["ssid"], "BYLD")
        self.assertNotIn("key", c[0])
        st = self.state()
        self.assertEqual(st["state"], "upstream-down")
        self.assertEqual(st["down_since"], 1000)
        # second run 60 s later: holdoff, no second join
        self.run_at(1060)
        self.assertEqual(len(self.calls("repeater", "connect")), 1)

    def test_falls_back_to_second_upstream_when_first_not_visible(self):
        FakeRouter.NEXT_STATE = "idle"
        FakeRouter.NEXT_VISIBLE = ["WormHole-Core", "Neighbour"]
        self.cloud = False
        self.run_at(1000)
        c = self.calls("repeater", "connect")
        self.assertEqual(c[0]["ssid"], "WormHole-Core")
        self.assertEqual(c[0]["key"], "k")

    def test_connected_without_internet_switches_upstream(self):
        self.cloud = False      # repeater says connected to BYLD but nothing gets out
        self.run_at(1000)
        self.assertFalse(self.calls("repeater", "connect"))      # one failed check: hold
        self.assertEqual(self.state()["state"], "no-internet?")
        self.run_at(1120)                                        # still failing next run: switch
        c = self.calls("repeater", "connect")
        self.assertEqual(c[0]["ssid"], "WormHole-Core")
        self.assertEqual(self.state()["state"], "no-internet")

    def test_reboot_after_15_minutes_then_hourly_then_daily(self):
        FakeRouter.NEXT_STATE = "idle"
        self.cloud = False
        t = 1000
        for dt in range(0, 14 * 60, 120):
            self.run_at(t + dt)
        self.assertFalse(self.calls("system", "reboot"))
        self.run_at(t + 15 * 60 + 5)
        self.assertEqual(len(self.calls("system", "reboot")), 1)
        st = self.state()
        self.assertEqual(len(st["reboots"]), 1)
        self.assertGreaterEqual(st["next_reboot_at"], st["reboots"][0] + H)
        # keeps failing: runs every 2 min for 5 hours -> reboots at +1h, +2h, +3h only
        for dt in range(15 * 60 + 120, 5 * H, 120):
            self.run_at(t + dt)
        self.assertEqual(len(self.calls("system", "reboot")), 4)
        # ...and then one more per day, not one per hour
        for dt in range(5 * H, 3 * 86400, 600):
            self.run_at(t + dt)
        self.assertEqual(len(self.calls("system", "reboot")), 4 + 2)
        events = self.state()["events"]
        self.assertTrue(any("rebooted the Opal" in e[1] for e in events))
        self.assertTrue(any(len(e) > 2 and e[2] > 1 for e in events))   # repeated joins folded, not flooding

    def test_outage_after_a_healthy_run_starts_the_clock(self):
        # healthy first (leaves down_since = None in the state file), then the uplink dies
        self.cloud = True
        self.run_at(1000)
        self.assertIsNone(self.state()["down_since"])
        self.cloud = False
        self.run_at(1120)                     # used to crash: None + REBOOT_AFTER_S
        self.assertEqual(self.state()["down_since"], 1120)
        self.assertFalse(self.calls("repeater", "connect"))   # first failed check only holds
        self.run_at(1240)
        self.assertEqual(self.state()["down_since"], 1120)
        self.assertTrue(self.calls("repeater", "connect"))

    def test_one_failed_check_moves_nothing(self):
        self.run_at(1000)
        self.cloud = False
        self.run_at(1120)
        self.cloud = True
        self.run_at(1240)
        self.assertFalse(self.calls("repeater", "connect"))
        st = self.state()
        self.assertEqual(st["state"], "ok")
        self.assertIsNone(st["no_cloud_since"])
        self.assertIsNone(st["down_since"])

    def test_recovery_clears_outage_and_drops_wifi(self):
        FakeRouter.NEXT_STATE = "idle"
        self.cloud = False
        self.run_at(1000)
        self.run_at(1000 + 6 * 60)                  # 5 min down: Wi-Fi fallback comes up
        self.assertEqual(self.state()["wifi_fallback"], "up")
        self.assertEqual(FakeWifi.ACTIONS[0][0], "up")
        self.assertEqual(FakeWifi.ACTIONS[0][1], ["94:83:C4:00:00:01", "94:83:C4:00:00:02"])  # never our own Opal
        FakeRouter.NEXT_STATE = "connected"
        self.cloud = True
        self.run_at(1000 + 8 * 60)
        st = self.state()
        self.assertEqual(st["state"], "ok")
        self.assertIsNone(st["down_since"])
        self.assertEqual(st["reboots"], [])
        self.assertEqual(FakeWifi.ACTIONS[-1], ("down",))
        self.assertTrue(any("recovered after" in e[1] for e in st["events"]))

    def test_wifi_not_used_while_cloud_still_reachable(self):
        FakeRouter.NEXT_STATE = "idle"
        self.cloud = True        # e.g. the Pi already has another path
        self.run_at(1000)
        self.run_at(1000 + 10 * 60)
        self.assertEqual(self.state()["wifi_fallback"], "off")

    def test_opal_unreachable_is_reported_and_wifi_comes_up(self):
        FakeRouter.NEXT_UNREACHABLE = True
        self.cloud = False
        self.run_at(1000)
        st = self.state()
        self.assertEqual(st["state"], "opal-unreachable")
        self.assertFalse(st["opal_reachable"])
        self.run_at(1000 + 6 * 60)
        self.assertEqual(self.state()["wifi_fallback"], "up")
        self.assertFalse(self.calls("system", "reboot"))

    def test_no_radio_is_reported_not_fatal(self):
        FakeWifi.AVAILABLE = False
        FakeRouter.NEXT_STATE = "idle"
        self.cloud = False
        self.run_at(1000)
        self.run_at(1000 + 10 * 60)
        self.assertEqual(self.state()["wifi_fallback"], "unavailable")

    def test_old_flat_config_still_works(self):
        write(wd.CONFIG, {"host": "192.168.81.1", "password": "pw", "ssid": "WormHole-Core", "key": "k",
                          "bssid": "94:83:c4:84:d2:0c", "device": "radio1", "band": "5g", "encryption": "psk2"})
        FakeRouter.NEXT_STATE = "idle"
        self.cloud = False
        self.run_at(1000)
        c = self.calls("repeater", "connect")
        self.assertEqual(c[0]["ssid"], "WormHole-Core")
        self.assertEqual(c[0]["bssid"], "94:83:c4:84:d2:0c")
        self.assertEqual(self.state()["wifi_fallback"], "unavailable")   # no fallback block = none


class AutoConnectTest(unittest.TestCase):
    """The Opal rejoins by itself: the watchdog switches "auto" on when it finds it off."""
    def setUp(self):
        FakeRouter.LOG = []
        FakeRouter.NEXT_AUTO = False

    def test_switches_auto_connect_on_once(self):
        st = {}
        r = FakeRouter("192.168.82.1")
        wd.ensure_auto_connect(r, st, 1000)
        self.assertIn(("repeater", "set_config", {"auto": True}), FakeRouter.LOG)
        self.assertTrue(any("auto-connect was off" in e[1] for e in st.get("events", [])))
        FakeRouter.LOG = []
        wd.ensure_auto_connect(r, st, 1100)           # now on: nothing to do
        self.assertNotIn(("repeater", "set_config", {"auto": True}), FakeRouter.LOG)


class WifiLadderTest(unittest.TestCase):
    """The Pi's own Wi-Fi: another WormHole access point first, else the upstream ladder by name."""
    def runner(self, scan_text):
        calls = []
        def run(*args, **kw):
            calls.append(args)
            if args[:2] == ("-t", "-f") and "status" in args:
                return 0, "wlan0:wifi\neth0:ethernet\n"
            if "wifi" in args and "list" in args:
                return 0, scan_text
            if args[:3] == ("-t", "-f", "NAME") and "connection" in args and "show" in args and "--active" not in args:
                return 0, "Wired connection 1\n"
            return 0, ""
        return run, calls

    def test_joins_the_school_net_when_no_wormhole_is_in_range(self):
        run, calls = self.runner("aa\\:bb\\:cc\\:00\\:00\\:01:BYLD:70\naa\\:bb\\:cc\\:00\\:00\\:02:Loki:40\n")
        w = wd.WifiFallback({"ssid": "WormHole", "key": "k"}, run=run,
                            upstreams=[{"ssid": "Q-tastic", "key": "q"}, {"ssid": "BYLD", "encryption": "none"}, {"ssid": "Loki", "key": "l"}])
        wd.time.sleep = lambda s: None
        self.assertEqual(w.up([]), "BYLD")                       # Q-tastic is not in range; BYLD is, and comes before Loki
        add = [c for c in calls if "add" in c]
        self.assertTrue(add and "BYLD" in add[0] and "none" in add[0])

    def test_prefers_a_wormhole_access_point(self):
        run, calls = self.runner("aa\\:bb\\:cc\\:00\\:00\\:09:WormHole:55\naa\\:bb\\:cc\\:00\\:00\\:01:BYLD:70\n")
        w = wd.WifiFallback({"ssid": "WormHole", "key": "k"}, run=run, upstreams=[{"ssid": "BYLD", "encryption": "none"}])
        wd.time.sleep = lambda s: None
        self.assertEqual(w.up([]), "aa:bb:cc:00:00:09")


class ElectionTest(unittest.TestCase):
    """The backhaul is offered after probation, withdrawn after a short failure, barred for a while
    (the acting path, behind ELECTION_ACTS, off in the field since 2026-11-01)."""
    def tearDown(self):
        wd.ELECTION_ACTS = False

    def setUp(self):
        wd.ELECTION_ACTS = True
        FakeRouter.LOG = []
        FakeRouter.NEXT_BACKHAUL = False
        self.r = FakeRouter("192.168.82.1")
        self.st = {}
        self.status = {"state_s": "connected", "ssid": "BYLD"}

    def test_probation_then_offer(self):
        t = 1000
        wd.backhaul_election(self.r, self.st, t, True, self.status)
        self.assertFalse(FakeRouter.NEXT_BACKHAUL, "not yet: probation")
        wd.backhaul_election(self.r, self.st, t + wd.PROBATION_S - 1, True, self.status)
        self.assertFalse(FakeRouter.NEXT_BACKHAUL)
        wd.backhaul_election(self.r, self.st, t + wd.PROBATION_S, True, self.status)
        self.assertTrue(FakeRouter.NEXT_BACKHAUL)
        self.assertEqual(self.st["backhaul"], "on")
        self.assertTrue(any("backhaul offered" in e[1] for e in self.st["events"]))

    def test_a_flaky_upstream_never_earns_it(self):
        t = 1000
        for k in range(20):                       # good for 4 minutes, bad for 1, over and over
            ok = (k % 5) != 4
            wd.backhaul_election(self.r, self.st, t + k * 60, ok, self.status)
        self.assertFalse(FakeRouter.NEXT_BACKHAUL)

    def test_withdraw_and_bar(self):
        FakeRouter.NEXT_BACKHAUL = True
        self.st["backhaul"] = "on"
        t = 1000
        wd.backhaul_election(self.r, self.st, t, False, self.status)
        self.assertTrue(FakeRouter.NEXT_BACKHAUL, "two minutes of grace")
        wd.backhaul_election(self.r, self.st, t + wd.DROP_AFTER_S, False, self.status)
        self.assertFalse(FakeRouter.NEXT_BACKHAUL)
        self.assertEqual(self.st["backhaul"], "barred")
        # internet back, clean for an hour: still barred until BAR_S has passed
        wd.backhaul_election(self.r, self.st, t + wd.DROP_AFTER_S + 60, True, self.status)
        for k in range(1, 12):
            wd.backhaul_election(self.r, self.st, t + wd.DROP_AFTER_S + 60 * k, True, self.status)
        self.assertFalse(FakeRouter.NEXT_BACKHAUL)
        wd.backhaul_election(self.r, self.st, t + wd.DROP_AFTER_S + wd.BAR_S + wd.PROBATION_S + 10, True, self.status)
        self.assertTrue(FakeRouter.NEXT_BACKHAUL)

    def test_a_follower_on_the_backhaul_never_offers(self):
        st = {}
        wd.backhaul_election(self.r, st, 1000, True, {"ssid": "WormHole-Core"})
        wd.backhaul_election(self.r, st, 1000 + wd.PROBATION_S + 1, True, {"ssid": "WormHole-Core"})
        self.assertFalse(FakeRouter.NEXT_BACKHAUL)


class OwnOpalTest(unittest.TestCase):
    def test_same_opal_and_the_fallback_skips_our_own(self):
        self.assertTrue(wd.same_opal("94:83:C4:84:FF:37", "92:83:c4:84:ff:37"))
        self.assertFalse(wd.same_opal("94:83:C4:85:33:A3", "92:83:c4:84:ff:37"))
        rows = [("94:83:C4:84:FF:37", "WormHole", 100), ("94:83:C4:85:33:A3", "WormHole", 70)]
        self.assertEqual(wd.choose_fallback_bssid(rows, "WormHole", [], own_mac="92:83:c4:84:ff:37"), "94:83:C4:85:33:A3")
        self.assertIsNone(wd.choose_fallback_bssid(rows[:1], "WormHole", [], own_mac="92:83:c4:84:ff:37"))


class SlowToggleTest(unittest.TestCase):
    def test_a_timed_out_toggle_that_applied_counts(self):
        class Slow(FakeRouter):
            def call(self, obj, method, params=None):
                if (obj, method) == ("wifi", "set_config"):
                    FakeRouter.call(self, obj, method, params)
                    raise OSError("timed out")
                return FakeRouter.call(self, obj, method, params)
        FakeRouter.NEXT_BACKHAUL = False
        wd.time.sleep = lambda s: None
        wd.ELECTION_ACTS = True
        self.addCleanup(setattr, wd, "ELECTION_ACTS", False)
        st = {}
        r = Slow("192.168.81.1")
        wd.backhaul_election(r, st, 1000, True, {"ssid": "BYLD"})
        wd.backhaul_election(r, st, 1000 + wd.PROBATION_S, True, {"ssid": "BYLD"})
        self.assertTrue(FakeRouter.NEXT_BACKHAUL)
        self.assertEqual(st["backhaul"], "on")
        self.assertFalse(any("failed" in e[1] for e in st.get("events", [])))


class ObserveOnlyTest(unittest.TestCase):
    """In the field the election never switches an AP off; it switches a disabled backhaul AP on."""
    def setUp(self):
        FakeRouter.LOG = []
        wd.ELECTION_ACTS = False

    def test_never_switches_off_and_heals(self):
        FakeRouter.NEXT_BACKHAUL = True
        st = {}
        r = FakeRouter("192.168.81.1")
        for k in range(10):                                   # a follower, no internet for 10 min
            wd.backhaul_election(r, st, 1000 + 60 * k, False, {"ssid": "WormHole-Core"})
        self.assertTrue(FakeRouter.NEXT_BACKHAUL, "left on")
        self.assertNotIn(("wifi", "set_config", {"iface_name": "default_radio1", "enabled": False}), FakeRouter.LOG)
        FakeRouter.NEXT_BACKHAUL = False                      # found off: switched back on
        wd.backhaul_election(r, st, 2000, True, {"ssid": "WormHole-Core"})
        self.assertTrue(FakeRouter.NEXT_BACKHAUL)
        self.assertTrue(any("heal" in e[1] for e in st["events"]))


class ProvenFallbackTest(unittest.TestCase):
    """A WormHole whose Opal has no internet is dropped and the next one tried; nothing works -> Wi-Fi off."""
    def make(self, scan_text, good):
        joins = []
        def run(*args, **kw):
            if "status" in args and "device" in args:
                return 0, "wlan0:wifi\n" if "TYPE" in args else "wlan0:disconnected\n"
            if "wifi" in args and "list" in args:
                return 0, scan_text
            if args[:3] == ("-t", "-f", "NAME") and "show" in args and "--active" not in args:
                return 0, "burrow-wifi\n"
            if args[:3] == ("connection", "modify", "burrow-wifi"):
                joins.append(args[args.index("802-11-wireless.bssid") + 1] or args[args.index("802-11-wireless.ssid") + 1])
            return 0, ""
        w = wd.WifiFallback({"ssid": "WormHole", "key": "k"}, run=run, upstreams=[{"ssid": "Loki", "key": "l"}])
        wd.time.sleep = lambda s: None
        return w, joins, (lambda: joins[-1] in good)

    def test_skips_a_wormhole_with_no_internet(self):
        scan = "94\\:83\\:C4\\:85\\:33\\:A3:WormHole:100\n94\\:83\\:C4\\:84\\:D2\\:0B:WormHole:80\n"
        w, joins, ok = self.make(scan, {"94:83:C4:84:D2:0B"})
        self.assertEqual(w.up([], verify=ok), "94:83:C4:84:D2:0B")
        self.assertEqual(joins, ["94:83:C4:85:33:A3", "94:83:C4:84:D2:0B"])

    def test_falls_to_the_ladder_then_gives_up(self):
        scan = "94\\:83\\:C4\\:85\\:33\\:A3:WormHole:100\naa\\:bb\\:cc\\:00\\:00\\:01:Loki:70\n"
        w, joins, ok = self.make(scan, {"Loki"})
        self.assertEqual(w.up([], verify=ok), "Loki")
        w, joins, ok = self.make(scan, set())
        self.assertIsNone(w.up([], verify=ok))


class StandbyTest(unittest.TestCase):
    def test_a_standby_never_touches_the_opal(self):
        tmp = tempfile.mkdtemp()
        old = (wd.BURROW_CONFIG, wd.NEEDS_IDENTITY)
        try:
            wd.BURROW_CONFIG = os.path.join(tmp, "burrow.json")
            wd.NEEDS_IDENTITY = os.path.join(tmp, "nope")
            with open(wd.BURROW_CONFIG, "w") as f:
                json.dump({"edge": "burrow2-sb-00b2", "room": 2, "role": "standby"}, f)
            def no_router(*a, **k):
                raise AssertionError("a standby must not talk to the Opal")
            self.assertEqual(wd.main(now=1000, router_factory=no_router, cloud_check=lambda u: True), 0)
        finally:
            wd.BURROW_CONFIG, wd.NEEDS_IDENTITY = old
            shutil.rmtree(tmp, ignore_errors=True)


class FreshCloneTest(unittest.TestCase):
    """A card written by clone-card.sh carries the donor's tunnel.json (burrow0's points at the
    Portal). Until enrolment removes /etc/burrow/needs-identity the watchdog must not touch any
    router (2026-11-01: burrow2's clone sat on the Portal's Wi-Fi with burrow0's config)."""

    def test_watchdog_is_idle_on_a_fresh_clone(self):
        import tempfile
        with tempfile.NamedTemporaryFile() as mark:
            old = wd.NEEDS_IDENTITY
            wd.NEEDS_IDENTITY = mark.name
            try:
                def no_router(*a, **k):
                    raise AssertionError("a fresh clone must not talk to any router")
                self.assertEqual(wd.main(now=1000, router_factory=no_router), 0)
            finally:
                wd.NEEDS_IDENTITY = old



class PortalBackhaulWatchTest(unittest.TestCase):
    """2026-11-01: the Portal's backhaul AP refused new Tunnels after an upstream switch."""

    BCFG = {"room": 0, "peers": {"burrow1": {"url": "http://192.168.80.21:8080"},
                                 "burrow2": {"url": "http://192.168.80.22:8080"}}}

    class R:
        def __init__(self):
            self.calls = []
            self.timeout = 8
        def call(self, obj, method, params=None):
            self.calls.append((obj, method, params))
            return {}

    def setUp(self):
        self._sleep = wd.time.sleep
        wd.time.sleep = lambda s: None
        self._evlog = wd.persist_event
        wd.persist_event = lambda *a, **k: None

    def tearDown(self):
        wd.time.sleep = self._sleep
        wd.persist_event = self._evlog

    def toggles(self, r):
        return [p["enabled"] for o, m, p in r.calls if (o, m) == ("wifi", "set_config")]

    def test_a_reachable_tunnel_resets_the_clock(self):
        r, st = self.R(), {"backhaul_peers_seen_at": 0}
        wd.portal_backhaul_watch(r, st, 5000, self.BCFG, reachable=lambda u: u.endswith("22:8080"))
        self.assertEqual(st["backhaul_peers_seen_at"], 5000)
        self.assertEqual(self.toggles(r), [])

    def test_first_silent_run_only_starts_the_clock(self):
        r, st = self.R(), {}
        wd.portal_backhaul_watch(r, st, 5000, self.BCFG, reachable=lambda u: False)
        self.assertEqual(st["backhaul_peers_seen_at"], 5000)
        self.assertEqual(self.toggles(r), [])

    def test_ten_silent_minutes_restart_the_ap_off_then_on(self):
        r, st = self.R(), {"backhaul_peers_seen_at": 1000}
        wd.portal_backhaul_watch(r, st, 1000 + 601, self.BCFG, reachable=lambda u: False)
        self.assertEqual(self.toggles(r), [False, True])
        self.assertEqual(st["backhaul_kicked_at"], 1601)

    def test_at_most_one_kick_an_hour(self):
        r, st = self.R(), {"backhaul_peers_seen_at": 1000, "backhaul_kicked_at": 1601}
        wd.portal_backhaul_watch(r, st, 1601 + 1200, self.BCFG, reachable=lambda u: False)
        self.assertEqual(self.toggles(r), [])
        wd.portal_backhaul_watch(r, st, 1601 + 3601, self.BCFG, reachable=lambda u: False)
        self.assertEqual(self.toggles(r), [False, True])

    def test_plain_string_peers_count_too(self):
        # burrow0's hand-made burrow.json: "burrow1": "http://192.168.80.21:8080"
        r, st = self.R(), {}
        bcfg = {"room": 0, "peers": {"burrow1": "http://192.168.80.21:8080"}}
        wd.portal_backhaul_watch(r, st, 7000, bcfg, reachable=lambda u: u == "http://192.168.80.21:8080")
        self.assertEqual(st["backhaul_peers_seen_at"], 7000)

    def test_only_the_portals_pi_does_this(self):
        r, st = self.R(), {"backhaul_peers_seen_at": 0}
        wd.portal_backhaul_watch(r, st, 99999, dict(self.BCFG, room=2), reachable=lambda u: False)
        self.assertEqual(self.toggles(r), [])

    def test_a_failed_off_never_leaves_the_ap_off(self):
        class Flaky(self.R):
            def call(self, obj, method, params=None):
                self.calls.append((obj, method, params))
                if (obj, method) == ("wifi", "set_config") and params["enabled"] is False:
                    raise RuntimeError("HTTP 500")
                if (obj, method) == ("wifi", "get_config"):
                    return {"res": [{"ifaces": [{"name": wd.BACKHAUL_IFACE, "enabled": True}]}]}
                return {}
        r, st = Flaky(), {"backhaul_peers_seen_at": 0}
        wd.portal_backhaul_watch(r, st, 5000, self.BCFG, reachable=lambda u: False)
        self.assertEqual(self.toggles(r)[-1], True)



class ReturnHomeRouter:
    def __init__(self, bssids):
        self.bssids, self.calls, self.timeout = bssids, [], 8

    def call(self, obj, method, params=None):
        self.calls.append((obj, method, params))
        if (obj, method) == ("repeater", "scan"):
            return {"res": [{"ssid": "", "bssid": b} for b in self.bssids]}
        return {}


class ReturnHomeTest(unittest.TestCase):
    UPS = [{"ssid": "WormHole-Core", "bssid": "94:83:c4:84:d2:0c", "key": "k", "hidden": True},
           {"ssid": "Loki", "key": "l"}]
    LOKI = {"state_s": "connected", "ssid": "Loki"}

    def setUp(self):
        self.events = []
        self._event = wd.event
        wd.event = lambda st, now, text: self.events.append(text)

    def tearDown(self):
        wd.event = self._event

    def joins(self, r):
        return [p for o, m, p in r.calls if (o, m) == ("repeater", "connect")]

    def test_waits_15_min_then_rejoins_when_backhaul_seen(self):
        r, st = ReturnHomeRouter(["94:83:C4:84:D2:0B"]), {}      # the Portal's visible 2.4 GHz AP: hidden ones are not listed
        self.assertIsNone(wd.return_home(r, st, 1000, self.UPS, self.LOKI, True))
        self.assertIsNone(wd.return_home(r, st, 1000 + 14 * 60, self.UPS, self.LOKI, True))
        self.assertEqual(wd.return_home(r, st, 1000 + 15 * 60, self.UPS, self.LOKI, True), "joined")
        j = self.joins(r)
        self.assertEqual(len(j), 1)
        self.assertEqual(j[0]["ssid"], "WormHole-Core")
        self.assertTrue(j[0]["remember"])
        self.assertEqual(st["last_join_ssid"], "WormHole-Core")   # a miss falls back via the hidden-miss rule
        self.assertIn("back to the backhaul", self.events[0])

    def test_backoff_doubles_and_resets_at_home(self):
        r, st = ReturnHomeRouter(["94:83:c4:84:d2:0c"]), {}
        t = 1000
        wd.return_home(r, st, t, self.UPS, self.LOKI, True)
        t += 15 * 60
        wd.return_home(r, st, t, self.UPS, self.LOKI, True)          # try 1
        wd.return_home(r, st, t + 29 * 60, self.UPS, self.LOKI, True)
        self.assertEqual(len(self.joins(r)), 1)                        # next wait is 30 min
        wd.return_home(r, st, t + 30 * 60, self.UPS, self.LOKI, True)  # try 2
        self.assertEqual(len(self.joins(r)), 2)
        self.assertEqual(st["home_backoff"], 60 * 60)
        for i in range(10):
            st["home_try_at"] = 0
            wd.return_home(r, st, t + 10 * 3600, self.UPS, self.LOKI, True)
        self.assertEqual(st["home_backoff"], wd.RETURN_MAX_BACKOFF_S)
        wd.return_home(r, st, t + 20 * 3600, self.UPS, {"state_s": "connected", "ssid": "WormHole-Core"}, True)
        self.assertIsNone(st["home_backoff"])
        self.assertIsNone(st["off_home_since"])

    def test_not_seen_in_scan_stays_put(self):
        r, st = ReturnHomeRouter(["aa:bb:cc:dd:ee:ff"]), {"off_home_since": 1, "home_try_at": None}
        self.assertEqual(wd.return_home(r, st, 1 + 20 * 60, self.UPS, self.LOKI, True), "not-seen")
        self.assertFalse(self.joins(r))
        self.assertIsNone(st.get("home_backoff"))

    def test_no_return_without_internet_or_for_the_portal(self):
        r, st = ReturnHomeRouter(["94:83:c4:84:d2:0c"]), {"off_home_since": 1}
        self.assertIsNone(wd.return_home(r, st, 99999, self.UPS, self.LOKI, False))
        self.assertIsNone(wd.return_home(r, st, 99999, self.UPS, self.LOKI, None))
        portal = [{"ssid": "BYLD"}, {"ssid": "Loki", "key": "l"}]
        self.assertIsNone(wd.return_home(r, {"off_home_since": 1}, 99999, portal, self.LOKI, True))
        self.assertFalse(r.calls)

class EventLevel(unittest.TestCase):
    def test_a_recovery_is_never_an_alert(self):
        self.assertEqual(wd.event_level("cable healthy again: Wi-Fi fallback dropped"), "info")
        self.assertEqual(wd.event_level("recovered after 8 min (0 reboots)"), "info")
        self.assertEqual(wd.event_level("back to the backhaul: 335 min on BYLD with good internet"), "info")
        self.assertEqual(wd.event_level("Wi-Fi fallback up via Loki"), "alert")
        self.assertEqual(wd.event_level("down 12 min: rebooted the Opal (#1)"), "alert")
        self.assertEqual(wd.event_level("repeater connecting: joined BYLD"), "warn")


if __name__ == "__main__":
    unittest.main()


class BinApWatch(unittest.TestCase):
    """The room's 2.4 GHz WormHole: restart it when every recently heard Bin went silent."""
    BCFG = {"edge": "burrow2", "room": 2, "port": 8080}

    class R:
        def __init__(self):
            self.calls = []
            self.timeout = 8
        def call(self, obj, method, params=None):
            self.calls.append((obj, method, params))
            return {}

    def setUp(self):
        self._sleep = wd.time.sleep
        wd.time.sleep = lambda s: None
        self._evlog = wd.persist_event
        wd.persist_event = lambda *a, **k: None

    def tearDown(self):
        wd.time.sleep = self._sleep
        wd.persist_event = self._evlog

    def bins(self, *ages, edge="burrow2", now=100000):
        return lambda b: {"b%d" % i: {"ts": now - a, "edge": edge, "src": "push"} for i, a in enumerate(ages)}

    def acts(self, r):
        return [("ap", p["iface_name"], p["enabled"]) if m == "set_config" else (o, m) for o, m, p in r.calls]

    def test_a_bin_still_reporting_means_the_ap_works(self):
        r, st = self.R(), {}
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=self.bins(30, 900))
        self.assertEqual(r.calls, [])

    def test_all_silent_ten_minutes_restarts_the_wormhole_ap(self):
        r, st = self.R(), {}
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=self.bins(601, 900))
        self.assertEqual(self.acts(r), [("ap", "default_radio0", False), ("ap", "default_radio0", True)])
        self.assertEqual(st["bins_kicked_at"], 100000)

    def test_then_a_reboot_if_still_silent_ten_minutes_later_and_only_once(self):
        r, st = self.R(), {"bins_kicked_at": 100000}
        self.assertIsNone(wd.bin_ap_watch(r, st, 100300, self.BCFG, fetch=self.bins(901, now=100300)))
        self.assertEqual(r.calls, [], "5 min after the restart: wait")
        self.assertEqual(wd.bin_ap_watch(r, st, 100601, self.BCFG, fetch=self.bins(1202, now=100601)), "rebooted")
        self.assertEqual(self.acts(r), [("system", "reboot")])
        r2 = self.R()
        wd.bin_ap_watch(r2, st, 101000, self.BCFG, fetch=self.bins(1600, now=101000))
        self.assertEqual(r2.calls, [], "no second reboot within 6 h, no second restart within the hour")
        r3 = self.R()
        wd.bin_ap_watch(r3, st, 100000 + 3601, self.BCFG, fetch=self.bins(3700, now=103601))
        self.assertEqual(self.acts(r3)[0], ("ap", "default_radio0", False), "an hour on: restart again")

    def test_a_new_silence_after_recovery_starts_with_a_restart_again(self):
        r, st = self.R(), {"bins_kicked_at": 100000, "bins_rebooted_at": 100601}
        # the Bins came back at 101000 and went silent again
        wd.bin_ap_watch(r, st, 101700, self.BCFG, fetch=lambda b: {"x": {"ts": 101000, "edge": "burrow2", "src": "push"}})
        self.assertEqual(self.acts(r), [("ap", "default_radio0", False), ("ap", "default_radio0", True)])

    def test_bins_off_for_hours_stop_counting(self):
        r, st = self.R(), {}
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=self.bins(7201, 9000))
        self.assertEqual(r.calls, [])

    def test_other_rooms_bins_and_live_rows_do_not_count(self):
        r, st = self.R(), {}
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=self.bins(900, edge="burrow1"))
        f = lambda b: {"x": {"ts": 100000 - 900, "edge": "burrow2", "src": "live"}}
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=f)
        self.assertEqual(r.calls, [])

    def test_no_burrow_answer_or_no_bins_does_nothing(self):
        r, st = self.R(), {}
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=lambda b: None)
        wd.bin_ap_watch(r, st, 100000, self.BCFG, fetch=lambda b: {})
        self.assertEqual(r.calls, [])
