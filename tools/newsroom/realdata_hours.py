"""Hour by hour from the pulled chart history (tools/newsroom/realdata/hist-<uid>.json):
  python3 tools/newsroom/realdata_hours.py <uid> [metric ...]
Each line: local time (New York), then each metric's average for the hour."""
import json
import os
import sys
from datetime import datetime, timezone, timedelta

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "realdata")
uid = sys.argv[1]
want = sys.argv[2:] or ["probe_temps_c_0", "moist1_pct", "surface_mm", "in_temp_c", "in_hum_pct", "in_press_hpa"]
pts = json.load(open(os.path.join(D, "hist-%s.json" % uid)))["points"]
hours = {}
for ts, data in pts:
    h = ts - ts % 3600
    for m in want:
        a = data.get(m)
        if isinstance(a, list) and len(a) >= 2 and isinstance(a[1], (int, float)):
            hours.setdefault(h, {}).setdefault(m, []).append(a[1])
ny = timezone(timedelta(hours=-5))
print("hour (EST)       " + " ".join("%-14s" % m[:14] for m in want))
for h in sorted(hours):
    row = hours[h]
    print(datetime.fromtimestamp(h, ny).strftime("%a %m-%d %H:00  ") + " ".join(
        "%-14s" % ("%.1f" % (sum(row[m]) / len(row[m])) if m in row else "--") for m in want))
