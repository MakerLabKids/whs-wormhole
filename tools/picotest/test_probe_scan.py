"""picolab.probe_scan: the DS18B20 search that can not stall on a floating pin."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import picolab

def crc8(data):
  crc = 0
  for b in data:
    for _ in range(8):
      mix = (crc ^ b) & 1
      crc >>= 1
      if mix:
        crc ^= 0x8C
      b >>= 1
  return crc
def rom(family, n):
  r = bytearray([family, n, 2, 3, 4, 5, 6])
  return r + bytearray([crc8(r)])

class OW:
  def __init__(self, found):
    self.found, self.calls = found, 0
  def crc8(self, d):
    return crc8(d)
  def _search_rom(self, last, diff):
    i = self.calls
    self.calls += 1
    if i >= len(self.found):
      return None, 0
    return self.found[i], (0 if i == len(self.found) - 1 else 5)
class DS:
  def __init__(self, found):
    self.ow = OW(found)

# three probes and a chip of another family
ds = DS([rom(0x28, 1), rom(0x28, 2), rom(0x01, 9), rom(0x28, 3)])
assert [r[1] for r in picolab.probe_scan(ds)] == [1, 2, 3]
# nothing answers
ds = DS([]); assert picolab.probe_scan(ds) == [] and ds.ow.calls == 1
# a floating pin: 256 phantoms, all with a wrong checksum. One look, not 256
ds = DS([bytearray(b"\xff" * 7 + bytes([n])) for n in range(255, -1, -1)])
assert picolab.probe_scan(ds) == [] and ds.ow.calls == 1, ds.ow.calls
# a glitch after two good probes keeps the two
ds = DS([rom(0x28, 1), rom(0x28, 2), bytearray(b"\xff" * 8)])
assert len(picolab.probe_scan(ds)) == 2
# never more than `most` steps
ds = DS([rom(0x28, n) for n in range(40)]); picolab.probe_scan(ds); assert ds.ow.calls == 16
print("probe_scan OK")
