"""Is this Pi's Cloudflare tunnel up, and if not, why? Nobody can ssh in to look when it is
down (ssh rides the same tunnel), so the Burrow looks itself and says so in its status, which
goes out with every cloud snapshot over plain HTTPS: the Devices page then shows the reason.

2026-12-07: all four tunnels had been answering 530 since the Pis went into the school on
2026-11-03, while readings arrived fine. cloudflared (run with --protocol http2) dials
region1/region2.v2.argotunnel.com on TCP 7844; a network that only lets 80/443 out stops it.

check() -> {"at", "service": active | inactive | failed | missing | unknown,
            "tcp7844": true | false, "tcp7844_error": text when false,
            "tcp443": true | false (the same hosts on 443: is it the port, or the hosts?),
            "log": the service's last line that says what is wrong, if any}
"""
import shutil
import socket
import subprocess
import time

HOSTS = ("region1.v2.argotunnel.com", "region2.v2.argotunnel.com")
PORT = 7844


def _connect(host, port, timeout=5):
    try:
        s = socket.create_connection((host, port), timeout=timeout)
        s.close()
        return True, None
    except Exception as e:
        return False, ("%s: %s" % (type(e).__name__, e))[:100]


def _service(run=subprocess.run, which=shutil.which):
    if not which("systemctl"):
        return "unknown"
    if not which("cloudflared"):
        return "missing"
    try:
        r = run(["systemctl", "is-active", "cloudflared"], capture_output=True, text=True, timeout=5)
        return (r.stdout or "").strip() or "unknown"
    except Exception:
        return "unknown"


def _last_log(run=subprocess.run, which=shutil.which):
    if not which("journalctl"):
        return None
    try:
        r = run(["journalctl", "-u", "cloudflared", "-n", "40", "--no-pager", "-o", "cat"], capture_output=True, text=True, timeout=8)
    except Exception:
        return None
    lines = [ln.strip() for ln in (r.stdout or "").splitlines() if ln.strip()]
    for ln in reversed(lines):
        if " ERR " in ln or "error" in ln.lower() or "failed" in ln.lower():
            return ln[-200:]
    return lines[-1][-200:] if lines else None


def check(connect=_connect, run=subprocess.run, which=shutil.which, now=time.time):
    out = {"at": int(now()), "service": _service(run, which)}
    ok, err = False, None
    for h in HOSTS:
        ok, err = connect(h, PORT)
        if ok:
            break
    out["tcp7844"] = ok
    if not ok:
        out["tcp7844_error"] = err
        out["tcp443"] = any(connect(h, 443)[0] for h in HOSTS)
    if out["service"] != "missing":
        log = _last_log(run, which)
        if log:
            out["log"] = log
    return out
