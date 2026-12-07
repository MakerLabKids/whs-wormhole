"""The Burrow's look at its own Cloudflare tunnel (burrow/cfcheck.py)."""
import unittest

from burrow import cfcheck


class R:
    def __init__(self, out):
        self.stdout = out


def runner(active="active", journal=""):
    def run(cmd, **kw):
        return R(active + "\n") if cmd[0] == "systemctl" else R(journal)
    return run


class CfCheck(unittest.TestCase):
    def test_port_blocked_is_told_apart_from_hosts_unreachable(self):
        tried = []

        def connect(host, port, timeout=5):
            tried.append((host, port))
            return (port == 443), (None if port == 443 else "TimeoutError: timed out")
        c = cfcheck.check(connect=connect, run=runner("active", "2026-12-07T19:00:00Z ERR Unable to establish connection with Cloudflare edge error=\"dial tcp 198.41.200.13:7844: i/o timeout\"\n"),
                          which=lambda x: "/usr/bin/" + x, now=lambda: 1000)
        self.assertEqual(c["service"], "active")
        self.assertIs(c["tcp7844"], False)
        self.assertIs(c["tcp443"], True, "443 to the same hosts works: it is the port")
        self.assertIn("timed out", c["tcp7844_error"])
        self.assertIn("i/o timeout", c["log"])
        self.assertEqual(c["at"], 1000)
        self.assertIn(("region2.v2.argotunnel.com", 7844), tried, "both regions are tried before giving up")

    def test_all_well(self):
        c = cfcheck.check(connect=lambda h, p, timeout=5: (True, None), run=runner("active", "INF Registered tunnel connection connIndex=0\n"),
                          which=lambda x: "/usr/bin/" + x, now=lambda: 5)
        self.assertEqual(c, {"at": 5, "service": "active", "tcp7844": True, "log": "INF Registered tunnel connection connIndex=0"})

    def test_no_cloudflared_on_this_pi(self):
        c = cfcheck.check(connect=lambda h, p, timeout=5: (True, None), run=runner(),
                          which=lambda x: None if x == "cloudflared" else "/usr/bin/" + x, now=lambda: 5)
        self.assertEqual(c["service"], "missing")
        self.assertNotIn("log", c)

    def test_never_raises_on_a_machine_without_systemd(self):
        c = cfcheck.check(connect=lambda h, p, timeout=5: (False, "OSError: no route"), which=lambda x: None, now=lambda: 5)
        self.assertEqual(c["service"], "unknown")
        self.assertIs(c["tcp443"], False)


if __name__ == "__main__":
    unittest.main()
