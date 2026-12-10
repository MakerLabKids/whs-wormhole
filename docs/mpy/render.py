# Runs a show's code in the browser the way tools/gen-team-shows.py runs it for the gallery: every show
# class in SHOWS is drawn frame by frame on a 128x64 one-colour framebuf (the bin's screen), with the same
# rules (1 to 100 frames, 1 to 20 frames a second). The kid's code is /myshow.py, the helper kit /showkit.py.
# Out: /out.bin (every frame of every show, 1024 bytes each, rows of 16 bytes, left dot = 0x80) and
# /out.json ([{title, frames, fps, hold}] in the same order).
import sys, json, framebuf
if "/" not in sys.path:
    sys.path.insert(0, "/")
for _m in ("myshow", "showkit"):
    if _m in sys.modules:
        del sys.modules[_m]

import myshow

_shows = getattr(myshow, "SHOWS", None)
if not _shows:
    _shows = [v for v in myshow.__dict__.values() if isinstance(v, type) and hasattr(v, "draw")]
if not _shows:
    raise ValueError("no show found: the code needs SHOWS = [YourShow], a class with a draw(o, t)")

_buf = bytearray(1024)
_o = framebuf.FrameBuffer(_buf, 128, 64, framebuf.MONO_HLSB)
_info = []
with open("/out.bin", "wb") as _f:
    for _cls in _shows:
        _s = _cls()
        _n, _fps = int(_s.frames), int(getattr(_s, "fps", 10))
        _hold = int(getattr(_s, "hold", 600))
        if not 1 <= _n <= 100:
            raise ValueError("frames is %d: a show has 1 to 100" % _n)
        if not 1 <= _fps <= 20:
            raise ValueError("fps is %d: 1 to 20" % _fps)
        for _t in range(_n):
            _o.fill(0)
            _s.draw(_o, _t)
            _f.write(_buf)
        _info.append({"title": getattr(_s, "name", _cls.__name__), "frames": _n, "fps": _fps, "hold": _hold})
with open("/out.json", "w") as _f:
    _f.write(json.dumps(_info))
