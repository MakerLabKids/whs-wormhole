"""A board's team card holds the teacher's PIN (bin.json "teacher_pin"): it never reaches a page."""
import unittest

from burrow.state import Now


class TestNoPin(unittest.TestCase):
    def test_the_pin_is_dropped_from_what_the_burrow_keeps_and_shows(self):
        e = Now.entry_from_row({"uid": "u1", "ts": 5, "d": {"bin": {"team": "Dirt Vader", "bin": 7, "teacher_pin": "2718"}, "moist1_pct": 50}})
        self.assertEqual(e["d"]["bin"], {"team": "Dirt Vader", "bin": 7})
        self.assertEqual(e["team"], "Dirt Vader")
        self.assertEqual(e["d"]["moist1_pct"], 50)
        self.assertNotIn("2718", repr(e))


if __name__ == "__main__":
    unittest.main()
