"""Host side of the jig (tools/jig/run.py):  python3 tools/jig/test_run.py"""
import io, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run

src = open(os.path.join(run.HERE, "jig.py")).read()
out = run.configured(src, {"MODE": "bath", "TOF_TARGETS_MM": (175,), "BATH_C": 0.0, "TOF_XSHUT": 3})
ns = {}
exec(compile(out.split("# ==================")[0].split("# ===== CONFIG =====")[1], "cfg", "exec"), ns)
assert ns["MODE"] == "bath" and ns["TOF_TARGETS_MM"] == (175,) and ns["BATH_C"] == 0.0 and ns["TOF_XSHUT"] == 3
assert ns["TEMP_PIN"] == 22, "untouched constants stay"
compile(out, "jig", "exec")

assert run.fit_tof([{"kind": "tof", "verdict": "PASS", "stats": [{"target": None, "median": 212, "spread": 3}]}]) is None, "simple-test rows carry no calibration"
def unit(seq, raw_far, raw_near, verdict="PASS"):
  return {"kind": "tof", "seq": seq, "verdict": verdict, "problems": ["x"] if verdict != "PASS" else [],
          "stats": [{"target": 150, "median": raw_far, "err": raw_far - 150},
                    {"target": 50, "median": raw_near, "err": raw_near - 50}]}
# true = raw * 0.9 - 10  ->  raw = (true + 10) / 0.9
rows = [unit(i, 177.8 + d, 66.7 + d) for i, d in enumerate((-2, -1, 0, 1, 2))]
rows.append(unit(9, 400, 300, "FAIL"))
fit = run.fit_tof(rows)
assert abs(fit["scale"] - 0.9) < 0.002 and abs(fit["offset"] + 10) < 0.5, fit
assert fit["units"] == 5 and fit["worst_left_mm"] < 2.5, fit
one = run.fit_tof([{"kind": "tof", "verdict": "PASS", "stats": [{"target": 150, "median": 158 + d, "err": 8 + d}]} for d in (0, 1, 2)])
assert one["scale"] == 1.0 and one["offset"] == -9.0, one
assert run.fit_tof([unit(1, 400, 300, "FAIL")]) is None

rows += [{"kind": "temp", "seq": 1, "rom": "28aa", "verdict": "WARN", "delta_c": 2.4, "problems": ["warm"]},
         {"kind": "temp", "seq": 2, "rom": "28aa", "verdict": "PASS", "delta_c": 0.2, "problems": []},
         {"kind": "bath", "rom": "28bb", "verdict": "PASS", "offset_c": -0.12, "problems": []}]
buf = io.StringIO(); run.summary(rows, buf); text = buf.getvalue()
assert "DISTANCE: 6 tested, 5 PASS, 0 WARN, 1 FAIL" in text, text
assert '"distance": {"scale": 0.9' in text, text
assert "SOIL TEMPERATURE (hot-swap): 1 tested, 1 PASS" in text, "a retested probe counts once, by its last result"
assert "28bb  -0.12 C" in text
print(text)
print("ok")
