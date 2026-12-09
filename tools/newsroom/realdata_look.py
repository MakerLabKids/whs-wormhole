"""A first look at the pulled data (tools/newsroom/realdata/, not in git):  python3 tools/newsroom/realdata_look.py
Prints each bin's week, per metric: the day's min / avg / max, with its name, team and class."""
import json
import os
import sys

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "realdata")
news = json.load(open(os.path.join(D, "news.json")))
now = json.load(open(os.path.join(D, "now.json")))
bins, classes = now.get("bins", {}), now.get("classes", {})
print("today", news["today"], "days", news["days"])
print("bins with news data:", len(news["bins"]), " bins on the wall:", len(bins), " classes:", len(classes))
for uid, days in sorted(news["bins"].items(), key=lambda kv: str((bins.get(kv[0]) or {}).get("bin"))):
    b = bins.get(uid) or {}
    card = (b.get("d") or {}).get("bin") if isinstance((b.get("d") or {}).get("bin"), dict) else {}
    num = b.get("bin") or card.get("bin")
    cl = classes.get(str(num)) or {}
    print("\n== %s  bin %s  %s  team=%s period=%s class=%s stale=%s" % (uid, num, b.get("name"), cl.get("team"), cl.get("period"), cl.get("cls"), b.get("stale")))
    metrics = sorted({m for d in days.values() for m in d})
    for m in metrics:
        row = []
        for day in reversed(news["days"]):
            s = (days.get(day) or {}).get(m)
            row.append("   --        " if not s or not s.get("n") else "%5s/%5s/%5s" % (s["min"], s["avg"], s["max"]))
        print("  %-8s %s" % (m, " ".join(row)))
    if "-v" in sys.argv:
        print("  now:", json.dumps({k: v for k, v in (b.get("d") or {}).items() if k not in ("parts", "log")})[:600])
