"""Calibrate mode rides down to the Bins (Surface snapshot reply -> Burrow -> /ingest reply),
and what each Bin reports about its calibration rides up in the next snapshot."""
import os
import shutil
import tempfile
import time
import unittest

from tests.fake_surface import FakeSurface
from tests.test_service import make_service, http, bin_payload

UID = "e66118604b7c2b2a"


class CalRelayTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.fs = FakeSurface(token="tok1")
        tf = os.path.join(self.tmp, "cloud.token")
        with open(tf, "w") as f:
            f.write("tok1")
        self.svc = make_service(self.tmp, "burrow1", 1, cloud_url=self.fs.url, token_file=tf)

    def tearDown(self):
        self.svc.stop()
        self.fs.close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_the_mode_rides_on_every_ingest_reply_until_it_ends(self):
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("cal", r)
        self.fs.cal = {"session": 4, "mode": "base", "until": int(time.time()) + 600,
                       "cfg": {"dist_long_mm": 180, "dist_short_mm": 45}}
        self.assertTrue(self.svc.cloud.pass_once())
        for uid in (UID, "other"):                      # every Bin of this Burrow, not one
            st, r = http("POST", self.svc.url + "/ingest", bin_payload(uid=uid))
            self.assertEqual(r["cal"], {"session": 4, "mode": "base", "cfg": {"dist_long_mm": 180, "dist_short_mm": 45}})
        # only the bins the teacher chose
        self.fs.cal = dict(self.fs.cal, uids=["other"])
        self.svc._cal_tick()
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("cal", r, "a bin that is not listed never calibrates")
        st, r = http("POST", self.svc.url + "/ingest", bin_payload(uid="other"))
        self.assertEqual(r["cal"]["mode"], "base")
        self.fs.cal = dict(self.fs.cal, uids=[UID, "other"])
        # the teacher's next step
        self.fs.cal = dict(self.fs.cal, mode="short")
        self.svc._cal_tick()                            # the 10 s exchange while the mode is on
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertEqual(r["cal"]["mode"], "short")
        # switched off on the website
        self.fs.cal = None
        self.svc._cal_tick()
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("cal", r)
        n = len(self.fs.snapshots)
        self.svc._cal_tick()
        self.assertEqual(len(self.fs.snapshots), n, "no fast exchange once the mode is off")

    def test_the_mode_ends_by_the_clock_even_without_the_surface(self):
        self.fs.cal = {"session": 5, "mode": "base", "until": int(time.time()) + 600, "cfg": {}}
        self.assertTrue(self.svc.cloud.pass_once())
        self.svc.cloud.cal["until"] = int(time.time()) - 1      # time passes, the Surface is unreachable
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("cal", r)
        self.fs.cal = {"session": 6, "mode": "sideways", "until": int(time.time()) + 600}
        self.assertTrue(self.svc.cloud.pass_once())
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("cal", r, "an unknown mode is no mode")

    def test_what_a_bin_reports_goes_up_once_and_is_not_stored_with_the_readings(self):
        calib = {"s": 4, "mode": "base", "data": {"distance": {"scale": 1.0, "offset": -15.5}},
                 "pts": {"dist_long": 190.5}, "notes": {}}
        st, r = http("POST", self.svc.url + "/ingest", bin_payload(calib=calib))
        self.assertEqual(st, 200)
        self.assertNotIn("calib", self.svc.now.snapshot()[UID]["d"])
        self.assertTrue(self.svc.cloud.pass_once())
        up = self.fs.snapshots[-1]["cal_state"][UID]
        self.assertEqual(up["data"]["distance"]["offset"], -15.5)
        self.assertEqual(up["pts"], {"dist_long": 190.5})
        self.assertNotIn("calib", self.fs.snapshots[-1]["bins"][UID]["d"])
        self.assertTrue(self.svc.cloud.pass_once())
        self.assertNotIn("cal_state", self.fs.snapshots[-1], "already delivered: not sent again")
        calib["pts"]["dist_short"] = 71
        http("POST", self.svc.url + "/ingest", bin_payload(calib=calib))
        self.assertTrue(self.svc.cloud.pass_once())
        self.assertEqual(self.fs.snapshots[-1]["cal_state"][UID]["pts"]["dist_short"], 71)


if __name__ == "__main__":
    unittest.main()
