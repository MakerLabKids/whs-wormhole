"""Uploader: snapshots, castings, rollups, and the verify read-back.

Everything here is idempotent and retried forever. 'reachable' is decided by
GET /v1/edge/ping answering with our JSON (a captive portal answers with HTML).
"""
import gzip
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request

from . import clock, rollups, util
from .util import log

SHA_RE = re.compile(r"^[0-9a-f]{64}$")
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,23}$")
PATH_RE = re.compile(r"^(main\.py|index\.html|cal\.js|msg\.js|toc\.txt|lib/[A-Za-z0-9_]+\.py|[A-Za-z0-9_]+\.mpy)$")   # = lib/ota.py code_path_ok


class Cloud:
    def __init__(self, cfg, store, now, status_fn):
        self.cfg = cfg
        self.c = cfg["cloud"]
        self.store = store
        self.now = now
        self.status_fn = status_fn
        self.token = self._read(self.c.get("token_file"))
        self.base = (self.c.get("url") or "").rstrip("/")
        self.state = {"reachable": False, "last_ok": 0, "last_try": 0, "error": None,
                      "uploaded": 0, "verified": 0, "captive": False, "server_ts": None,
                      "snapshots": 0}
        self.timeout = 20
        self._roster_sent = 0
        # Messages set on the website for the Bins, as the last snapshot reply
        # listed them: {uid: [item, ...]}. Handed to a Bin in its /ingest reply;
        # the Bin acks by seq in its next push (d.msg_seq), the Surface sees
        # that in our snapshot and stops listing them.
        self.messages = {}
        self.msg_state_fn = None        # set by the service: () -> {uid: {rev, slots, at}}
        # Shows sent from the website, as the last snapshot reply listed them: {uid: {rev, list,
        # files: [{name, sha256, size}]}}. The files are fetched once into shows_dir (by sha256)
        # and handed to a Bin, whose push reports shows_rev once it has them.
        self.shows = {}
        self.shows_dir = os.path.join(cfg.get("data_dir", "/tmp"), "shows-cache")
        # Code updates for the Bins (the admin's pick on the website): {uid: {version, files:
        # [{path, sha256, size}]}}, files fetched once into code_dir and handed over the same way.
        self.code = {}
        self.code_dir = os.path.join(cfg.get("data_dir", "/tmp"), "code-cache")
        # Calibrate mode, switched on by a teacher on the website: {session, mode, until, cfg}
        # from the last snapshot reply, for every Bin of this Burrow. It rides on each /ingest
        # reply until `until` (our clock), so a Burrow that loses the Surface still ends it.
        self.cal = None
        # Team cards from the website's class lists ({uid: {team, period, teacher, group}}), for the
        # Bins of ours whose own card says something else. Replaced by every snapshot reply; each
        # rides on that Bin's /ingest replies until the Bin reports the same and the website stops.
        self.ident = {}
        self._ident_at = 0
        self.cal_state_fn = None        # set by the service: () -> {uid: {..., at}} (what each Bin reported)
        self._cal_seen = {}             # uid -> the "at" the Surface already has

    @staticmethod
    def _read(path):
        try:
            with open(path) as f:
                return f.read().strip()
        except Exception:
            return None

    def enabled(self):
        return bool(self.base and self.token)

    def _call(self, method, path, body=None, headers=None, raw=False):
        h = {"Authorization": "Bearer " + self.token, "User-Agent": "burrow/" + self.cfg["edge"],
             "Accept": "application/json"}
        if headers:
            h.update(headers)
        data = None
        if body is not None:
            if raw:
                data = body
                h.setdefault("Content-Type", "application/gzip")
            else:
                data = json.dumps(body, separators=(",", ":")).encode("utf-8")
                h["Content-Type"] = "application/json"
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=h)
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            txt = r.read().decode("utf-8")
            date = r.headers.get("Date")
            try:
                return json.loads(txt), date
            except ValueError:
                raise RuntimeError("non-JSON reply (captive portal?)")

    # ---- reachability + clock ------------------------------------------
    def ping(self):
        self.state["last_try"] = util.now()
        try:
            j, date = self._call("GET", "/v1/edge/ping")
            if not (isinstance(j, dict) and j.get("ok")):
                raise RuntimeError("unexpected ping reply")
            self.state.update(reachable=True, last_ok=util.now(), error=None, captive=False,
                              server_ts=j.get("ts"))
            self._maybe_fix_clock(j.get("ts"))
            return True
        except urllib.error.HTTPError as e:
            self.state.update(reachable=False, error="HTTP %d" % e.code, captive=(e.code in (302, 511)))
        except Exception as e:
            msg = str(e)
            self.state.update(reachable=False, error=msg[:120], captive=("captive" in msg))
        return False

    def _maybe_fix_clock(self, server_ts):
        if not server_ts:
            return
        drift = abs(int(server_ts) - util.now())
        if drift > 60 and clock.quality(force=True) == "free":
            clock.step_to(int(server_ts), "cloud said %d, we said %d" % (server_ts, util.now()))

    # ---- snapshot ------------------------------------------------------
    def snapshot(self):
        bins = self.now.snapshot()
        body = {"edge": self.cfg["edge"], "room": self.cfg["room"], "ts": util.now(),
                "clk": clock.quality(), "bins": bins, "status": self.status_fn()}
        if self.msg_state_fn:
            state = self.msg_state_fn()
            if state:
                body["messages_state"] = state      # what each Bin says is on its screen
        cal_sent = {}
        if self.cal_state_fn:
            cal_sent = {uid: st for uid, st in self.cal_state_fn().items() if self._cal_seen.get(uid) != st.get("at")}
            if cal_sent:
                body["cal_state"] = cal_sent        # each Bin's corrections and calibration points
        if util.now() - self._roster_sent > 3600:
            body["roster"] = [{"uid": uid, "name": e.get("name"), "team": e.get("team"),
                               "period": e.get("period"), "bin": e.get("bin"), "room": e.get("home_room")}
                              for uid, e in bins.items()]
        j, _ = self._call("POST", "/v1/edge/snapshot", body)
        if body.get("roster") is not None:
            self._roster_sent = util.now()
        self.state["snapshots"] += 1
        if isinstance(j, dict):
            for uid, st in cal_sent.items():
                self._cal_seen[uid] = st.get("at")
            c = j.get("cal")
            self.cal = c if isinstance(c, dict) and c.get("mode") in ("base", "short") else None
            i = j.get("ident")
            self.ident = {u: v for u, v in i.items() if isinstance(v, dict)} if isinstance(i, dict) else {}
            self._ident_at = util.now()
        if isinstance(j, dict) and isinstance(j.get("update_to"), dict):
            self._request_update(j["update_to"])
        if isinstance(j, dict) and isinstance(j.get("messages"), list):
            by_uid = {}
            for it in j["messages"]:
                if isinstance(it, dict) and isinstance(it.get("uid"), str):
                    by_uid.setdefault(it["uid"], []).append(it)
            self.messages = by_uid
            self.state["messages"] = sum(len(v) for v in by_uid.values())
        if isinstance(j, dict) and isinstance(j.get("shows"), list):
            shows = {}
            for it in j["shows"]:
                if isinstance(it, dict) and isinstance(it.get("uid"), str) and isinstance(it.get("rev"), int):
                    shows[it["uid"]] = {"rev": it["rev"], "list": it.get("list"),
                                        "files": [f for f in (it.get("files") or []) if isinstance(f, dict)
                                                  and SHA_RE.match(str(f.get("sha256", ""))) and NAME_RE.match(str(f.get("name", "")))]}
            self.shows = shows
            self.state["shows"] = len(shows)
            self.fetch_shows()
        if isinstance(j, dict) and isinstance(j.get("code"), list):
            code = {}
            for it in j["code"]:
                if isinstance(it, dict) and isinstance(it.get("uid"), str) and isinstance(it.get("version"), str):
                    files = [f for f in (it.get("files") or []) if isinstance(f, dict) and SHA_RE.match(str(f.get("sha256", "")))
                             and PATH_RE.match(str(f.get("path", ""))) and ".." not in str(f.get("path"))]
                    if files and len(files) == len(it.get("files") or []):
                        code[it["uid"]] = {"version": it["version"][:40], "files": files}
            self.code = code
            self.state["code"] = len(code)
            self._fetch_blobs([f for c in code.values() for f in c["files"]], "/v1/edge/code/", self.code_dir, "code_error")
        return j

    # ---- shows (website -> Bin) ------------------------------------------
    def show_path(self, sha):
        return os.path.join(self.shows_dir, sha + ".pbm")

    def fetch_shows(self, cap=20):
        """Download the listed show files we do not have yet (each checked against its sha256)."""
        return self._fetch_blobs([f for s in self.shows.values() for f in s["files"]], "/v1/edge/shows/",
                                 self.shows_dir, "shows_error", cap)

    def _fetch_blobs(self, files, prefix, folder, err_key, cap=20):
        got = 0
        for f in files:
            dest = os.path.join(folder, f["sha256"] + ".pbm" if folder == self.shows_dir else f["sha256"])
            if got >= cap or os.path.exists(dest):
                continue
            label = f.get("name") or f.get("path")
            try:
                req = urllib.request.Request(self.base + prefix + f["sha256"],
                                             headers={"Authorization": "Bearer " + self.token,
                                                      "User-Agent": "burrow/" + self.cfg["edge"]})
                with urllib.request.urlopen(req, timeout=self.timeout) as r:
                    data = r.read(300 * 1024 + 1)
                if hashlib.sha256(data).hexdigest() != f["sha256"]:
                    raise ValueError("sha256 does not match")
                os.makedirs(folder, exist_ok=True)
                tmp = dest + ".tmp"
                with open(tmp, "wb") as out:
                    out.write(data)
                os.replace(tmp, dest)
                got += 1
            except Exception as e:
                self.state[err_key] = "%s: %s" % (label, str(e)[:80])
                log("cloud: %s not fetched: %s" % (label, e))
        return got

    def code_path(self, sha):
        return os.path.join(self.code_dir, sha)

    def code_for(self, uid, board_version=None):
        """A code update for a Bin, or None: only when it runs something else and every file is here."""
        c = self.code.get(uid)
        if not c or board_version == c["version"]:
            return None
        if not all(os.path.exists(self.code_path(f["sha256"])) for f in c["files"]):
            return None
        return {"version": c["version"], "files": [{"path": f["path"], "sha256": f["sha256"], "size": f.get("size")} for f in c["files"]]}

    def shows_for(self, uid, board_rev=None):
        """What to tell a Bin about its shows, or None: only when its board is behind and every
        file is here to hand over."""
        s = self.shows.get(uid)
        if not s or board_rev == s["rev"]:
            return None
        if not all(os.path.exists(self.show_path(f["sha256"])) for f in s["files"]):
            return None
        return {"rev": s["rev"], "list": s["list"],
                "files": [{"name": f["name"], "sha256": f["sha256"], "size": f.get("size")} for f in s["files"]]}

    def _request_update(self, upd):
        """The admin clicked Update for this Burrow: leave {build, sha256, url}
        in the data dir for burrow-update.service (root, watching that path),
        which downloads, verifies, installs and restarts us. Once per build."""
        build, sha, url = upd.get("build"), upd.get("sha256"), upd.get("url")
        if not (isinstance(build, str) and isinstance(sha, str) and isinstance(url, str)):
            return
        if self.state.get("update_requested") == build:
            return
        path = os.path.join(self.cfg["data_dir"], "update-request.json")
        try:
            util.atomic_write_json(path, {"build": build, "sha256": sha, "url": url, "at": util.now()})
            self.state["update_requested"] = build
            log("update: asked to move to %s; handing it to the updater" % build)
        except Exception as e:
            log("update: could not write the request:", e)

    def ident_for(self, uid):
        """This Bin's team card from the website, while the website still sends it (15 minutes
        without a snapshot reply and it is forgotten: a later reply brings it back)."""
        if util.now() - self._ident_at > 900:
            return None
        return self.ident.get(uid)

    def cal_for(self, uid=None):
        """Calibrate mode for a Bin right now ({session, mode, cfg}), or None. With a `uids`
        list from the website only those Bins get it: a Bin in service must never calibrate."""
        c = self.cal
        if c and uid is not None and isinstance(c.get("uids"), list) and uid not in c["uids"]:
            return None
        try:
            if not c or int(c.get("until") or 0) <= util.now():
                return None
        except (TypeError, ValueError):
            return None
        return {"session": c.get("session"), "mode": c["mode"], "cfg": c.get("cfg") if isinstance(c.get("cfg"), dict) else {}}

    def messages_for(self, uid):
        """Pending website messages for one Bin (each with uid, slot, seq, pin...)."""
        return list(self.messages.get(uid) or [])

    # ---- castings ------------------------------------------------------
    def pending(self):
        """Castings that still need something from the cloud, oldest first,
        own castings before mirrors (so each Burrow prefers its own work)."""
        out = []
        for m in self.store.list_metas():
            c = m.get("cloud") or {}
            if c.get("verified_at") and c.get("rollups_at"):
                continue
            out.append(m)
        mine = self.cfg["edge"]
        out.sort(key=lambda m: (0 if m.get("origin") == mine else 1, m.get("t0", 0)))
        return out

    def upload_casting(self, m):
        cid = m["id"]
        gz = self.store.gz_bytes(cid)
        meta = {k: m[k] for k in ("id", "room", "edge", "t0", "t1", "rows", "sha256", "size", "created", "origin")
                if k in m}
        j, _ = self._call("PUT", "/v1/edge/castings/" + cid, gz, raw=True,
                          headers={"X-Casting-Meta": json.dumps(meta, separators=(",", ":"))})
        if not j.get("ok"):
            raise RuntimeError("upload refused: %s" % j)
        if j.get("sha256") and j["sha256"] != m["sha256"]:
            raise RuntimeError("cloud hashed %s, we have %s" % (j["sha256"], m["sha256"]))
        self.store.mark_cloud(cid, uploaded_at=util.now(), by=self.cfg["edge"])
        self.state["uploaded"] += 1

    def upload_rollups(self, m):
        cid = m["id"]
        rows = self.store.rows_of(cid)
        fm = rollups.bucketize(rows, "5m")
        j, _ = self._call("POST", "/v1/edge/rollups", {"casting": cid, "rows": fm})
        if not j.get("ok"):
            raise RuntimeError("rollups refused: %s" % j)
        self.store.mark_cloud(cid, rollups_at=util.now())

    def verify(self, ids):
        if not ids:
            return
        j, _ = self._call("POST", "/v1/edge/verify", {"ids": ids})
        ts = util.now()
        for cid in j.get("verified") or []:
            m = self.store.metas.get(cid)
            if m and not m["cloud"].get("verified_at"):
                self.store.mark_cloud(cid, verified_at=ts, by=m["cloud"].get("by") or "cloud",
                                      uploaded_at=m["cloud"].get("uploaded_at") or ts)
                self.state["verified"] += 1
        for cid in j.get("rollups") or []:
            m = self.store.metas.get(cid)
            if m and not m["cloud"].get("rollups_at"):
                self.store.mark_cloud(cid, rollups_at=ts)
        for cid in j.get("missing") or []:
            m = self.store.metas.get(cid)
            if m and m["cloud"].get("uploaded_at"):
                log("cloud: %s reported missing; will re-upload" % cid)
                self.store.mark_cloud(cid, uploaded_at=None, verified_at=None)

    def pass_once(self, budget_s=45):
        """One upload pass: ping, snapshot, then as many castings as fit."""
        if not self.enabled():
            self.state["error"] = "no cloud url/token configured"
            return False
        if not self.ping():
            return False
        t_end = time.monotonic() + budget_s
        try:
            self.snapshot()
        except Exception as e:
            self.state["error"] = "snapshot: %s" % str(e)[:100]
            log("cloud: snapshot failed:", e)
        todo = self.pending()
        to_verify = []
        for m in todo:
            if time.monotonic() > t_end:
                break
            c = m["cloud"]
            try:
                if not c.get("uploaded_at"):
                    self.upload_casting(m)
                if not c.get("rollups_at"):
                    self.upload_rollups(m)
                if not c.get("verified_at"):
                    to_verify.append(m["id"])
            except Exception as e:
                self.state["error"] = "%s: %s" % (m["id"], str(e)[:100])
                log("cloud: %s: %s" % (m["id"], e))
                if isinstance(e, urllib.error.URLError) and not isinstance(e, urllib.error.HTTPError):
                    break               # link went away; stop the pass (an HTTP error is per-casting)
        # Verify everything not yet verified (cheap; the Worker reads R2 back).
        unverified = [m["id"] for m in self.store.list_metas() if not m["cloud"].get("verified_at")
                      and m["cloud"].get("uploaded_at")]
        for i in range(0, len(unverified), 40):
            if time.monotonic() > t_end + 30:
                break
            try:
                self.verify(unverified[i:i + 40])
            except Exception as e:
                self.state["error"] = "verify: %s" % str(e)[:100]
                log("cloud: verify failed:", e)
                break
        return True

    def send_events(self, events):
        """POST a batch of events; True when the Surface took them."""
        if not self.enabled():
            return False
        j, _ = self._call("POST", "/v1/edge/events", {"edge": self.cfg["edge"], "events": events})
        return bool(isinstance(j, dict) and j.get("ok"))

    def status(self):
        s = dict(self.state)
        s["enabled"] = self.enabled()
        s["url"] = self.base
        return s
