// Pico code over Wi-Fi: releases, targets, and the snapshot reply that carries them.
//   GET  /api/admin/pico                      releases, targets, what each bin reports running
//   POST /api/admin/pico/release {commit}     fetch that commit's worm-bin code files from GitHub, keep them
//   POST /api/admin/pico/target {uid, version}  one bin ("*" = every bin), version null = stop; {uids: [..], version} several
//   GET  /v1/edge/code/<sha>                  a file, for a Burrow to cache and hand to its Bins
// A Bin reports d.code (the version it runs), d.code_trial, d.code_error ("<version>: why" after a
// roll-back); a version that failed on a bin is not offered to it again. Only code paths travel
// (the same rule as lib/ota.py code_path_ok): never boot.py, never a data file.
import { chunks, err, json, now, readJson, safeParse, sha256Hex } from "./util.js";

const RAW = (env, commit, path) => `${env.GITHUB_RAW_BASE || "https://raw.githubusercontent.com/MakerLabKids/whs-wormhole"}/${commit}/${path}`;
const PROJECT = "projects/worm-bin";

export function codePathOk(p) {
  if (typeof p !== "string" || !p || p.includes("..") || p.startsWith("/") || p.includes("//")) return false;
  if (["main.py", "index.html", "cal.js", "msg.js", "toc.txt"].includes(p)) return true;
  return /^lib\/[A-Za-z0-9_]+\.py$/.test(p) || /^[A-Za-z0-9_]+\.mpy$/.test(p);   // <name>.mpy: the library compiled
}

function b64(buf) {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function makeRelease(request, env, session) {
  const body = await readJson(request, 8 << 10);
  const commit = typeof body.commit === "string" && /^[0-9a-f]{7,40}$/.test(body.commit) ? body.commit : null;
  if (!commit) return err(400, "commit (a sha from git log on main) required");
  return storeRelease(env, commit, session?.team?.name || session?.role || "admin", now());
}

// Fetch a commit's worm-bin code files from GitHub and keep them as a release. `at` orders the
// list on the page: a release made by hand is "now"; one fetched only to know what the bins
// already run (a baseline, see pendingCode) is 0, so it never becomes the one offered first.
async function storeRelease(env, commit, who, at) {
  const version = commit.slice(0, 7);
  let pkg;
  try {
    const r = await fetch(RAW(env, commit, `${PROJECT}/package.json`), { headers: { "user-agent": "wormhole-surface" } });
    if (!r.ok) return err(502, `GitHub answered ${r.status} for ${PROJECT}/package.json at ${version}`);
    pkg = await r.json();
  } catch (e) {
    return err(502, "could not read the package list: " + (e.message || e));
  }
  const files = [], blobs = [];
  for (const pair of pkg.urls || []) {
    const dest = String(pair[0] || "").replace(/^fs:/, "");
    const src = String(pair[1] || "").replace(/^github:MakerLabKids\/whs-wormhole\//, "");
    if (!codePathOk(dest)) continue;                       // boot.py and anything else stay off the air
    const r = await fetch(RAW(env, commit, src), { headers: { "user-agent": "wormhole-surface" } });
    if (!r.ok) return err(502, `GitHub answered ${r.status} for ${src} at ${version}`);
    const buf = await r.arrayBuffer();
    const sha = await sha256Hex(buf);
    files.push({ path: dest, sha256: sha, size: buf.byteLength });
    blobs.push([sha, b64(buf)]);
  }
  if (!files.some((f) => f.path === "main.py")) return err(502, "that commit's worm-bin has no main.py");
  const stale = await staleCompiled(env, commit, files);
  if (stale) return err(409, stale);
  const stmts = blobs.map(([sha, data]) => env.DB.prepare("INSERT OR IGNORE INTO pico_blobs (sha256, data) VALUES (?1, ?2)").bind(sha, data));
  stmts.push(env.DB.prepare(`INSERT INTO pico_releases (version, files, created_by, created_at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT(version) DO UPDATE SET files = excluded.files`).bind(version, JSON.stringify(files), who, at));
  await env.DB.batch(stmts);
  return json({ ok: true, version, files });
}

// The targets change only here, a few times a day; every Burrow's snapshot (each minute) needs them.
// They are kept 60 s in this Worker (46 rows a snapshot, ~180 k rows a day, in Dec 2026). A change made
// here is seen at once; one made through another running Worker reaches the bins within the minute.
const TARGETS_TTL_S = 60;
let targetsMemo = null;       // {at, rows}
export function forgetTargets() { targetsMemo = null; }
async function snapshotTargets(env) {
  const t = now();
  if (targetsMemo && t - targetsMemo.at < TARGETS_TTL_S && t >= targetsMemo.at) return targetsMemo.rows;
  const rows = (await env.DB.prepare("SELECT uid, version, set_at FROM pico_targets").all()).results;
  targetsMemo = { at: t, rows };
  return rows;
}

export async function setTarget(request, env, session) {
  try { return await changeTarget(request, env, session); } finally { targetsMemo = null; }
}
async function changeTarget(request, env, session) {
  const body = await readJson(request, 16 << 10);
  // several bins at once (the Devices page: the ones ticked, or the ones its filter shows): one row each
  if (Array.isArray(body.uids)) {
    const uids = [...new Set(body.uids.filter((u) => typeof u === "string" && /^[0-9a-f]{8,32}$/.test(u)))];
    if (!uids.length || uids.length !== body.uids.length || uids.length > 200) return err(400, "uids: 1 to 200 bins' uids");
    if (body.version === null) {
      for (const part of chunks(uids, 50)) await env.DB.prepare(`DELETE FROM pico_targets WHERE uid IN (${part.map(() => "?").join(", ")})`).bind(...part).run();
      return picoStatus(env);
    }
    const rel = await env.DB.prepare("SELECT version FROM pico_releases WHERE version = ?1").bind(String(body.version || "")).first();
    if (!rel) return err(404, "no release " + body.version + " (make it first)");
    const who = session?.team?.name || session?.role || "admin", t = now();
    await env.DB.batch(uids.map((u) => env.DB.prepare(`INSERT INTO pico_targets (uid, version, set_by, set_at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT(uid) DO UPDATE SET version = excluded.version, set_by = excluded.set_by, set_at = excluded.set_at`).bind(u, rel.version, who, t)));
    await learnBaselines(env, new Set(uids)).catch((e) => console.error("baseline", e?.message || e));
    return picoStatus(env);
  }
  const uid = typeof body.uid === "string" && /^(\*|[0-9a-f]{8,32})$/.test(body.uid) ? body.uid : null;
  if (!uid) return err(400, "uid (a bin's uid, or * for every bin) required");
  if (body.version === null) {
    await env.DB.prepare("DELETE FROM pico_targets WHERE uid = ?1").bind(uid).run();
    return picoStatus(env);
  }
  const rel = await env.DB.prepare("SELECT version FROM pico_releases WHERE version = ?1").bind(String(body.version || "")).first();
  if (!rel) return err(404, "no release " + body.version + " (make it first)");
  await env.DB.prepare(`INSERT INTO pico_targets (uid, version, set_by, set_at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT(uid) DO UPDATE SET version = excluded.version, set_by = excluded.set_by, set_at = excluded.set_at`)
    .bind(uid, rel.version, session?.team?.name || session?.role || "admin", now()).run();
  await learnBaselines(env, uid).catch((e) => console.error("baseline", e?.message || e));
  return picoStatus(env);
}

export async function picoStatus(env) {
  const releases = (await env.DB.prepare("SELECT version, files, created_by, created_at FROM pico_releases ORDER BY created_at DESC LIMIT 20").all()).results
    .map((r) => ({ ...r, files: safeParse(r.files, []).length }));
  const targets = (await env.DB.prepare("SELECT uid, version, set_by, set_at FROM pico_targets").all()).results;
  // what every bin reports, from the Burrows' latest snapshots (the newest reading of each bin wins)
  const bins = {};
  for (const e of (await env.DB.prepare("SELECT edge_id, snapshot FROM edges").all()).results) {
    for (const [uid, x] of Object.entries(safeParse(e.snapshot, {}) || {})) {
      if (!x || typeof x !== "object") continue;
      if (bins[uid] && (bins[uid].ts || 0) >= (x.ts || 0)) continue;
      const d = x.d || {};
      bins[uid] = { uid, name: x.name || d.name || null, bin: x.bin ?? d.bin?.bin ?? null, ts: x.ts || null, edge: x.edge || e.edge_id,
        code: d.code || null, trial: !!d.code_trial, error: d.code_error || null };
    }
  }
  // the bin's class (the Classes page): teacher, period, group number and team name, by the Pico's number
  const cls = new Map(((await env.DB.prepare("SELECT teacher, period, grp, team, bin FROM classes WHERE bin IS NOT NULL").all()).results || [])
    .map((r) => [r.bin, r]));
  for (const b of Object.values(bins)) {
    const c = b.bin != null ? cls.get(Number(b.bin)) : null;
    Object.assign(b, { teacher: c?.teacher ?? null, period: c?.period ?? null, group: c?.grp ?? null, team: c?.team ?? null });
  }
  return json({ ok: true, releases, targets, bins: Object.values(bins).sort((a, b) => (a.bin ?? 999) - (b.bin ?? 999)) });
}

// What every bin reports running, from the Burrows' latest snapshots: {uid: code}.
async function codesNow(env) {
  const out = {}, ts = {};
  for (const e of (await env.DB.prepare("SELECT snapshot FROM edges").all()).results) {
    for (const [uid, x] of Object.entries(safeParse(e.snapshot, {}) || {})) {
      if (!x || typeof x !== "object" || (ts[uid] || 0) >= (x.ts || 0)) continue;
      ts[uid] = x.ts || 0;
      out[uid] = typeof x.d?.code === "string" ? x.d.code : null;
    }
  }
  return out;
}

// A board is only sent the files that differ from what it runs (pendingCode), and for that the
// website must know the files of what it runs. The boards report a commit ("7235aa1": what the
// flasher put on them); when a target is set, the commits the targeted boards report that are not
// releases yet are fetched from GitHub and kept as baselines. Best effort: a commit GitHub does
// not have just stays unknown, and such a board gets the whole list.
async function learnBaselines(env, uid) {
  const codes = await codesNow(env);
  const wanted = new Set(Object.entries(codes).filter(([u]) => uid === "*" || u === uid || (uid instanceof Set && uid.has(u))).map(([, c]) => c).filter((c) => /^[0-9a-f]{7}$/.test(c || "")));
  if (!wanted.size) return;
  const have = new Set((await env.DB.prepare("SELECT version FROM pico_releases").all()).results.map((r) => r.version));
  for (const c of [...wanted].filter((x) => !have.has(x)).slice(0, 4)) await storeRelease(env, c, "baseline", 0);
}

// The library compiled (tools/build-mpy.py) must be from this very commit's source: a board runs the
// .mpy, not the .py beside it, so a .mpy left over from older source would put old code on every
// bin. build/mpy/manifest.json names each .mpy's source and fingerprints; both must match the commit.
// The answer: null when all is well, else why the release is refused.
async function staleCompiled(env, commit, files) {
  const mpys = files.filter((f) => f.path.endsWith(".mpy"));
  if (!mpys.length) return null;
  let man;
  try {
    const r = await fetch(RAW(env, commit, "build/mpy/manifest.json"), { headers: { "user-agent": "wormhole-surface" } });
    if (!r.ok) return `the release has compiled files but no build/mpy/manifest.json (GitHub answered ${r.status})`;
    man = await r.json();
  } catch (e) {
    return "could not read build/mpy/manifest.json: " + (e.message || e);
  }
  const bad = [];
  for (const f of mpys) {
    const m = man && man.files && man.files[f.path];
    if (!m || m.sha256 !== f.sha256) { bad.push(f.path); continue; }
    const r = await fetch(RAW(env, commit, m.source), { headers: { "user-agent": "wormhole-surface" } });
    if (!r.ok || (await sha256Hex(await r.arrayBuffer())) !== m.source_sha256) bad.push(f.path);
  }
  return bad.length ? `compiled files not made from this commit's source: ${bad.join(", ")} (run python3 tools/build-mpy.py, commit, and release that commit)` : null;
}

// The files of `target` a board running `base` needs: those whose content differs, and new ones.
// Nothing differs (the same code under another name): main.py alone, so the board still moves on.
export function changedFiles(target, base) {
  if (!Array.isArray(base) || !base.length) return target;
  const old = new Map(base.map((f) => [f.path, f.sha256]));
  const diff = target.filter((f) => old.get(f.path) !== f.sha256);
  // a source that changes takes its compiled one along, even unchanged: a board removes a .mpy whose
  // source arrives without it (lib/ota.py stale_mpy), the way back to a release from before compiling
  for (const f of target) {
    const m = /^lib\/([A-Za-z0-9_]+)\.py$/.exec(f.path);
    const c = m && target.find((x) => x.path === m[1] + ".mpy");
    if (c && diff.includes(f) && !diff.includes(c)) diff.push(c);
  }
  return diff.length ? diff : target.filter((f) => f.path === "main.py");
}

// The release a bin should run, from {uid|"*": {version, set_at}}: the newest instruction wins. Its
// own target (Update this bin) only when set after the one for every bin; an older one of its own
// used to win for good, and "Update every bin" passed such a bin by without a word (2026-12-09).
// The Devices page (web/dash/app.js) follows the same rule.
export function targetFor(targets, uid) {
  const own = targets[uid], all = targets["*"];
  if (own && (!all || (own.set_at || 0) > (all.set_at || 0))) return own.version;
  return all ? all.version : null;
}

// For a snapshot reply: the bins in THIS snapshot that should run another release, each with the
// files it needs. Only the changed files travel: an update is quicker, and the reply to a board's
// push stays small (the boards flashed 2026-12-01 read at most about 2.5 KB of reply, which a
// whole list of 20 files does not fit in: a board that got one never started its update).
export async function pendingCode(env, bins) {
  const uids = Object.keys(bins || {});
  if (!uids.length) return [];
  const targets = {};
  for (const t of await snapshotTargets(env)) targets[t.uid] = t;
  const want = {};
  for (const uid of uids) {
    const v = targetFor(targets, uid);
    const d = bins[uid]?.d || {};
    if (!v || d.code === v) continue;
    if (typeof d.code_error === "string" && d.code_error.startsWith(v + ":")) continue;   // it failed there: not again
    want[uid] = v;
  }
  const versions = [...new Set(Object.values(want))];
  if (!versions.length) return [];
  const running = [...new Set(Object.keys(want).map((uid) => bins[uid]?.d?.code).filter((c) => typeof c === "string" && c))];
  versions.push(...running.filter((c) => !versions.includes(c)));
  const rel = {};
  for (const r of (await env.DB.prepare(`SELECT version, files FROM pico_releases WHERE version IN (${versions.map(() => "?").join(", ")})`).bind(...versions).all()).results) {
    rel[r.version] = safeParse(r.files, []);
  }
  return Object.entries(want).filter(([, v]) => rel[v]).map(([uid, v]) => ({ uid, version: v, files: changedFiles(rel[v], rel[bins[uid]?.d?.code]) }));
}

export async function edgeCodeFile(env, sha) {
  if (!/^[0-9a-f]{64}$/.test(sha)) return err(400, "bad sha256");
  const r = await env.DB.prepare("SELECT data FROM pico_blobs WHERE sha256 = ?1").bind(sha).first();
  if (!r) return err(404, "no such file");
  const bin = atob(r.data), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
