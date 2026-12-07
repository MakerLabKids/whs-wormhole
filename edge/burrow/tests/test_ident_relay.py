"""A Bin's team card from the website's class lists rides down to it
(Surface snapshot reply -> Burrow -> that Bin's /ingest reply) until the website stops sending it."""
import os
import shutil
import tempfile
import unittest

from tests.fake_surface import FakeSurface
from tests.test_service import make_service, http, bin_payload

UID = "e66118604b7c2b2a"
CARD = {"team": "Cucumber Bush", "period": 2, "teacher": "Sliger", "group": 1}


class IdentRelayTest(unittest.TestCase):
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

    def test_the_card_goes_to_its_bin_only_and_stops_when_the_website_stops(self):
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("ident", r)
        self.fs.ident = {UID: CARD, "junk": "not a card"}
        self.assertTrue(self.svc.cloud.pass_once())
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertEqual(r["ident"], CARD)
        st, r = http("POST", self.svc.url + "/ingest", bin_payload(uid="other"))
        self.assertNotIn("ident", r, "another bin never gets this bin's card")
        st, r = http("POST", self.svc.url + "/ingest", bin_payload(uid="junk"))
        self.assertNotIn("ident", r)
        self.fs.ident = None                      # the bin reported the same: the website stops
        self.assertTrue(self.svc.cloud.pass_once())
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("ident", r)

    def test_a_card_is_forgotten_when_the_surface_has_been_gone_a_while(self):
        self.fs.ident = {UID: CARD}
        self.assertTrue(self.svc.cloud.pass_once())
        self.svc.cloud._ident_at -= 1000
        st, r = http("POST", self.svc.url + "/ingest", bin_payload())
        self.assertNotIn("ident", r)


if __name__ == "__main__":
    unittest.main()
