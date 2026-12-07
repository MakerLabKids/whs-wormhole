"""A Burrow's reply is read to its end, however long (picolab._http_post_json):
    micropython tools/picotest/test_reply.py
Until 2026-12-07 the board stopped at about 2 KB: a reply with a code update's 20-file list
(2.6 KB) was cut off and did not parse, so the update never started."""
import sys
sys.path.insert(0, "tools/picotest/stubs"); sys.path.insert(0, "lib")
import json
import picolab


class FakeSock:
  def __init__(self, reply, step):
    self.reply, self.step, self.sent, self.closed = reply, step, b"", False

  def settimeout(self, t): pass
  def connect(self, addr): pass

  def send(self, data):
    self.sent += bytes(data)
    return len(data)

  def recv(self, n):
    n = min(n, self.step)
    out, self.reply = self.reply[:n], self.reply[n:]
    return out

  def close(self):
    self.closed = True


class FakeSocketModule:
  def __init__(self, reply, step=512):
    self.sock = FakeSock(reply, step)

  def getaddrinfo(self, host, port):
    return [(0, 0, 0, "", (host, port))]

  def socket(self):
    return self.sock


def post(body_obj, step=512, head=b"HTTP/1.0 200 OK\r\nContent-Type: application/json\r\n\r\n"):
  raw = head + json.dumps(body_obj).encode()
  real = picolab.socket
  picolab.socket = FakeSocketModule(raw, step)
  try:
    return picolab._http_post_json("10.0.0.1", 8080, "/ingest", b"{}"), len(raw), picolab.socket.sock
  finally:
    picolab.socket = real


files = [{"path": "lib/somefile%02d.py" % i, "sha256": "%064x" % i, "size": 12345} for i in range(20)]
big = {"ok": True, "ts": 1796700000, "edge": "burrow1", "room": 1, "cloud": True, "code": {"version": "741fe1a", "files": files}}
(status, reply), n, sock = post(big)
assert n > 2600, n                      # the size that was cut off
assert status == 200 and reply == big and sock.closed, "a 2.6 KB reply is read whole"
(status, reply), n, _ = post(big, step=37)            # in dribbles
assert status == 200 and len(reply["code"]["files"]) == 20
(status, reply), n, _ = post({"ok": True, "ts": 5})
assert status == 200 and reply == {"ok": True, "ts": 5}
# a reply longer than anything real is not read forever, and does not crash: it just does not parse
huge = {"ok": True, "pad": "x" * (picolab.REPLY_MAX + 5000)}
(status, reply), n, _ = post(huge)
assert status == 200 and reply is None
(status, reply), n, _ = post({"ok": False, "error": "no id"}, head=b"HTTP/1.0 400 Bad Request\r\n\r\n")
assert status == 400 and reply == {"ok": False, "error": "no id"}
print("reply OK")
