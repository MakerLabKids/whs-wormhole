"""The team card from the website's class lists (picolab.ident_card): micropython tools/picotest/test_ident.py"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
from picolab import ident_card

card = {"team": "Bin 42", "bin": 42, "teacher_pin": "9999", "edges": ["192.168.81.10"]}
want = {"team": "Cucumber Bush", "period": 2, "teacher": "Sliger", "group": 1}
new = ident_card(card, want)
assert new == {"team": "Cucumber Bush", "bin": 42, "teacher_pin": "9999", "edges": ["192.168.81.10"], "period": 2, "teacher": "Sliger", "group": 1}, new
assert card["team"] == "Bin 42", "the old card is not touched"
assert ident_card(new, want) is None, "the same card again changes nothing (no flash write)"
assert ident_card(new, dict(want, team="Banana Bush"))["team"] == "Banana Bush"

# the board's number, room, PIN and Burrow list are never the website's to set
n = ident_card(card, {"team": "X", "bin": 7, "room": 3, "teacher_pin": "0000", "edges": [], "name": "evil"})
assert n["bin"] == 42 and n["teacher_pin"] == "9999" and n["edges"] == ["192.168.81.10"] and "room" not in n and "name" not in n, n

# junk is skipped field by field
assert ident_card(card, {"team": "", "period": "2", "teacher": 5, "group": True}) is None
assert ident_card(card, {"team": "   ", "period": 99, "group": -1}) is None
assert ident_card(card, "Cucumber Bush") is None and ident_card(card, None) is None
n = ident_card(card, {"team": "  A   very long team name that goes on and on and on  ", "period": 0})
assert n["team"] == "A very long team name that goes " and len(n["team"]) == 32 and n["period"] == 0, n
assert ident_card(None, want) == want, "a board with no card yet takes one"
# the teacher's own number for the bin is kept beside the board's number; neither replaces the other
n = ident_card(card, dict(want, tbin=40))
assert n["tbin"] == 40 and n["bin"] == 42, n
assert ident_card(n, dict(want, tbin=40)) is None
print("ident OK")

# the team card goes out with every push, never with the teacher's PIN in it
import picolab
class _App:
  uid, name, ip, ssid, joined, sta, push = "abc", "Bin 42", "1.2.3.4", "x", "WormHole", None, False
  bin = {"team": "Bin 42", "bin": 42, "teacher_pin": "9999"}
d = picolab.WebApp.identity(_App())
assert d["bin"] == {"team": "Bin 42", "bin": 42} and "9999" not in repr(d), d
assert _App.bin["teacher_pin"] == "9999", "the board keeps it (it checks renames against it)"
print("no PIN in a push OK")
