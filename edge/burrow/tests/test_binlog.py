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

    def test_a_finished_show_is_not_passed_on(self):
        # picolab 0.2.7 logged this each time a show ended: 12 lines a minute from every board
        p = bin_payload()
        p["log"] = ["[ 312s] worm: 12 of 12 frames in 2400 ms", "[ 315s] show: 1 of 1 frames in 3000 ms", "[ 316s] code: started on abc1234",
                    "[ 318s] TROUBLE: BME280 in (0x76)", "[ 318s] screen 2/4: Bin 67 | AIR: 21.5C 40% | PRESS: 1012 hPa | SOIL: 20.1", "[ 320s] all parts OK"]
        st, r = http("POST", self.svc.url + "/ingest", p)
        self.assertEqual(st, 200)
        ev = [e["text"] for e in self.svc.events.recent if e["kind"] == "bin.log"]
        self.assertEqual(len(ev), 1)
        self.assertTrue(ev[0].endswith("code: started on abc1234"))

    def test_a_chatty_board_is_capped(self):
        from burrow import service
        said = []
        self.svc.events.emit = lambda kind, text, level="info", data=None: said.append((kind, text, level))
        for push in range(6):
            p = bin_payload()
            p["log"] = ["[%4ds] something new %d" % (push, push * 100 + i) for i in range(12)]
            self.assertEqual(http("POST", self.svc.url + "/ingest", p)[0], 200)
        logs = [x for x in said if x[0] == "bin.log"]
        self.assertEqual(len(logs), service.BIN_LOG_MAX + 1, "40 lines, then one that says the rest are held back")
        self.assertIn("more than 40 log lines in 10 min", logs[-1][1])
        self.assertEqual(logs[-1][2], "warn")
        # the window over: its lines pass again
        self.svc._bin_log[UID][0] -= service.BIN_LOG_WINDOW_S + 1
        p = bin_payload()
        p["log"] = ["[ 900s] calm again"]
        self.assertEqual(http("POST", self.svc.url + "/ingest", p)[0], 200)
        self.assertTrue(said[-1][1].endswith("calm again"))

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
