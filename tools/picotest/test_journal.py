"""The board's journal (picolab.log / journal_*): micropython tools/picotest/test_journal.py"""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import os
import picolab

os.chdir("/tmp")
try:
  os.remove(picolab.JOURNAL_FILE)
except OSError:
  pass
del picolab._journal[:]

picolab.log("Joined", "wormmaster", "as", "192.168.81.67")
picolab.log("push:", "Burrow", "burrow1", "accepted us")
seq, lines = picolab.journal_take()
assert len(lines) == 2 and lines[0].endswith("Joined wormmaster as 192.168.81.67") and lines[0].startswith("["), lines
assert picolab.journal_take() == (seq, lines), "taking does not remove: only an accepted push does"
picolab.log("a line logged while the push was on its way")
picolab.journal_sent(seq)
seq2, lines2 = picolab.journal_take()
assert len(lines2) == 1 and "on its way" in lines2[0] and seq2 > seq
picolab.journal_sent(seq2)
assert picolab.journal_take() == (0, [])

# the worm bin's heartbeat (main.py logs it every few seconds) is printed, never kept for a push
picolab.log("all parts OK")
picolab.log("TROUBLE: " + "BME280 in (0x76)")
picolab.log("screen %d/%d:" % (2, 4), "Bin 67 | AIR: 21.5C 40% | PRESS: 1012 hPa")
assert picolab.journal_take() == (0, []), "heartbeat lines must not reach the journal"
picolab.log("trouble with the screen")          # only those exact beginnings
seq_h, lines_h = picolab.journal_take()
assert len(lines_h) == 1
picolab.journal_sent(seq_h)

# say() is for the USB port only: nothing for a push to carry (a show finishing, all day long)
picolab.say("worm: 12 of 12 frames in 2400 ms")
assert picolab.journal_take() == (0, []), "say() must not reach the journal"

# a flood: the oldest lines go, a push carries a few at a time, in order
for i in range(100):
  picolab.log("line", i, "x" * 30)
assert len(picolab._journal) == picolab.JOURNAL_KEEP
seq, lines = picolab.journal_take()
assert len(lines) == picolab.JOURNAL_SEND and "line 60 " in lines[0] and all(len(x) <= 140 for x in lines), lines[0]
picolab._journal.append((picolab._journal_seq, "y" * 500)); picolab.log("z" * 500)
assert len(picolab._journal[-1][1]) == 140, "a long line is cut"
picolab.journal_sent(seq)
assert "line 72 " in picolab.journal_take()[1][0]
del picolab._journal[:]

# across a restart for a code update: saved, then first in line after the start, marked
picolab.log("code: update abc1234 offered")
picolab.log("code: abc1234 staged (2 files); restarting to switch over")
picolab.journal_save()
del picolab._journal[:]                       # the restart
picolab.log("code: started on abc1234, on trial")
picolab.journal_load()
lines = picolab.journal_take()[1]
assert len(lines) == 3 and lines[0].startswith("before the restart: ") and "offered" in lines[0] and "staged" in lines[1] and "started on" in lines[2], lines
assert picolab.JOURNAL_FILE not in os.listdir("."), "the file is used once"
picolab.journal_load()                         # nothing saved: nothing happens
assert len(picolab.journal_take()[1]) == 3
# a broken file is no reason to stop
with open(picolab.JOURNAL_FILE, "w") as f:
  f.write("{not json")
picolab.journal_load()
print("journal OK")
