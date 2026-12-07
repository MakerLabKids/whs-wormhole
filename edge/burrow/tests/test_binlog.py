"""What a Bin itself logged rides on its push (d["log"]) and becomes events for the website;
it is never stored with the readings."""
import shutil
import tempfile
import unittest

from tests.test_service import make_service, http, bin_payload

UID = "e66118604b7c2b2a"


class BinLogTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.svc = make_service(self.tmp, "burrow1", 1)

    def tearDown(self):
        self.svc.stop()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_log_lines_become_events_and_leave_the_reading(self):
        p = bin_payload()
        p["bin"] = {"team": "Bin 67", "bin": 67}
        p["log"] = ["[  12s] code: update b3362fa offered by the Burrow at 192.168.80.10", "[  15s] code: fetched lib/picolab.py",
                    "", 7, "x" * 900]
        st, r = http("POST", self.svc.url + "/ingest", p)
        self.assertEqual(st, 200)
        ev = [e for e in self.svc.events.recent if e["kind"] == "bin.log"]
        self.assertEqual(len(ev), 3, "empty and non-text lines are skipped")
        self.assertEqual(ev[0]["text"], "Bin 67 [  12s] code: update b3362fa offered by the Burrow at 192.168.80.10")
        self.assertEqual(ev[0]["level"], "info")
        self.assertEqual(ev[0]["data"], {"uid": UID, "bin": 67})
        self.assertLessEqual(len(ev[2]["text"]), 300)
        entry = self.svc.now.snapshot()[UID]
        self.assertNotIn("log", entry["d"], "the lines are not part of the reading")

    def test_a_push_without_a_log_or_with_junk_is_a_normal_push(self):
        for junk in (None, "not a list", {"a": 1}):
            p = bin_payload()
            if junk is not None:
                p["log"] = junk
            st, r = http("POST", self.svc.url + "/ingest", p)
            self.assertEqual(st, 200)
            self.assertTrue(r["ok"])
        self.assertEqual([e for e in self.svc.events.recent if e["kind"] == "bin.log"], [])


if __name__ == "__main__":
    unittest.main()
