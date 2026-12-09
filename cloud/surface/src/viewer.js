// Viewer API, open to anyone (viewing needs no login; changing things does): /api/now, /api/bins,
// /api/history. An anonymous /api/now gets each Burrow's status trimmed to what the wall's header
// shows (no network, tunnel or event details).
// Plus one anonymous, trimmed, 60 s-cached feed for the public wall skins:
// /api/public/now (CORS for the project's GitHub Pages site).

import { classesForNow } from "./classes.js";
import { partsHad } from "./parts.js";
import { err, json, now, safeParse, schoolHours, toInt } from "./util.js";

// /api/now is cached 10 s in school hours and 30 s outside them (the Bins post once a minute either
// way; at night it is walls left on, and the odd person poking around, who still sees each minute's posts)
const NOW_TTL_S = 10, NOW_TTL_QUIET_S = 30;
export const nowTtl = (t = now()) => (schoolHours(t) ? NOW_TTL_S : NOW_TTL_QUIET_S);
const STALE_S = 180;
const HISTORY_ROW_CAP = 10000;

// Merge the per-Burrow snapshots into one picture. For each uid the entry
// with the newest ts wins (a Bin that failed over to another room shows up
// in two snapshots). Cached 10 s at the edge: 200 pollers cost ~6 D1 reads a
// minute. Logged-in and anonymous callers are cached apart: only a session sees the full status.
const EDGE_PUBLIC = ["edge", "room", "ts", "clk", "seen", "up_s", "version", "castings", "unverified", "cloud_ok", "bins"];
export async function apiNow(request, env, ctx, session) {
  const cache = caches.default;
  const u = new URL(request.url);
  u.searchParams.set("_who", session ? "in" : "anon");
  const key = new Request(u.toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;

  const { results } = await env.DB.prepare(
    "SELECT edge_id, room, ts, clk, snapshot, status, updated_at FROM edges",
  ).all();
  const t = now();
  const edges = {}, bins = {};
  for (const r of results) {
    const status = safeParse(r.status, {}) || {};
    const full = { ...status, edge: r.edge_id, room: r.room, ts: r.ts, clk: r.clk, seen: r.updated_at };
    edges[r.edge_id] = session ? full : Object.fromEntries(EDGE_PUBLIC.filter((k) => full[k] !== undefined).map((k) => [k, full[k]]));
    const snap = safeParse(r.snapshot, {}) || {};
    for (const [uid, e] of Object.entries(snap)) {
      if (!e || typeof e !== "object") continue;
      const cur = bins[uid];
      if (!cur || (e.ts || 0) > (cur.ts || 0)) {
        bins[uid] = { ...withoutSecrets(e), edge: e.edge || r.edge_id, stale: t - (e.ts || 0) > STALE_S };
      }
    }
  }
  // the class lists, by Pico number: the wall labels a bin by these before the board's own card
  const classes = await classesForNow(env, session).catch(() => ({}));
  const stats = await dropStatsCached(env, ctx, t).catch(() => null);
  const had = await partsHad(env, t).catch(() => null);          // the parts each bin has ever had answering
  const resp = json({ ts: t, edges, bins, classes, stats, parts_had: had }, 200, { "cache-control": `public, max-age=${nowTtl(t)}` });
  ctx.waitUntil(cache.put(key, resp.clone()));
  return resp;
}

// A board's push carries its whole team card (bin.json), and that holds the teacher's PIN (the one
// that unlocks renaming the board): never on the wall, signed in or not. Found 2026-12-09 in the
// open /api/now. The boards stop sending it (picolab 0.2.11), the Burrows drop it; this is for the rest.
export function withoutSecrets(e) {
  const card = e && e.d && e.d.bin;
  if (!card || typeof card !== "object" || !("teacher_pin" in card)) return e;
  const { teacher_pin, ...rest } = card;
  return { ...e, d: { ...e.d, bin: rest } };
}

// The last 24 hours of "a bin went quiet" / "it is reporting again" (the Burrows' events), for the
// wall's numbers: how many bins dropped off, how many of those came back, how many drops in all.
// Rows read: only the quiet/back events of the day (index events_drops), never the rest
// of the events table. 2026-12-07: this read EVERY event of the day on every uncached /api/now;
// once the boards' log lines became events (tens of thousands a day) that used up D1's 5 million
// rows a day in minutes and took the site down.
export async function dropStats(env, t = now()) {
  const { results } = await env.DB.prepare(
    "SELECT kind, data FROM events WHERE kind IN ('bin.quiet', 'bin.back') AND received_at >= ?1 ORDER BY received_at, id LIMIT 5000",
  ).bind(t - 86400).all();
  const last = {};
  let drops = 0;
  for (const r of results) {
    const uid = (safeParse(r.data, {}) || {}).uid;
    if (typeof uid !== "string") continue;
    if (r.kind === "bin.quiet") { drops++; last[uid] = last[uid] || { dropped: false }; last[uid].dropped = true; last[uid].back = false; }
    else if (last[uid] && last[uid].dropped) last[uid].back = true;      // a "back" with no drop inside the day is not a recovery
  }
  const uids = Object.keys(last), back = uids.filter((u) => last[u].back);
  // dropped_uids / recovered_uids: which bins, so a click on the wall's number can show them
  return { hours: 24, drops, dropped: uids.length, recovered: back.length, dropped_uids: uids, recovered_uids: back };
}

// The same numbers, worked out at most once in DROPS_TTL_S (they move slowly); a Burrow's post
// that carries a drop or a return forgets the copy (alerts.js), so the wall still moves at once.
const DROPS_TTL_S = 300;
const DROPS_KEY = "https://surface.internal/drop-stats";
export async function dropStatsCached(env, ctx, t = now()) {
  const cache = caches.default;
  const hit = await cache.match(DROPS_KEY);
  if (hit) return hit.json();
  // Without its index the query reads every event of the day (what took the site down): until
  // schema.sql has been applied the wall goes without these numbers.
  const stats = (await hasIndex(env, "events_drops")) ? await dropStats(env, t) : null;
  const put = cache.put(DROPS_KEY, json(stats, 200, { "cache-control": `public, max-age=${DROPS_TTL_S}` }));
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put); else await put;
  return stats;
}
export const forgetDropStats = () => caches.default.delete(DROPS_KEY);
// Is this index there yet (schema.sql applied)? Once seen it stays seen; while missing it is
// looked for again on each ask (a few rows of the schema table).
const indexSeen = new Set();
export function forgetDropIndex() { indexSeen.clear(); }
export async function hasIndex(env, name) {
  if (indexSeen.has(name)) return true;
  const r = await env.DB.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'index' AND name = ?1").bind(name).first();
  if (r) indexSeen.add(name);
  return !!r;
}

// Roster: {uid: {name, team, period, bin, room, seen}}.
export async function apiBins(env) {
  const { results } = await env.DB.prepare("SELECT uid, name, team, period, bin, room, last_seen FROM bins").all();
  const out = {};
  for (const r of results) {
    out[r.uid] = { name: r.name, team: r.team, period: r.period, bin: r.bin, room: r.room, seen: r.last_seen };
  }
  return json(out);
}

// /api/history?uid=&from=&to=&step=5m|1h  -> {uid, step, from, to, points:[[ts, data], ...]}
// Step is picked from the span when not given: <= 3 days -> 5m, else 1h.
export async function apiHistory(request, env) {
  const q = new URL(request.url).searchParams;
  const uid = q.get("uid");
  if (!uid) return err(400, "uid required");
  const t = now();
  const to = toInt(q.get("to"), t);
  const from = toInt(q.get("from"), to - 86400);
  if (from > to) return err(400, "from must be <= to");
  let step = q.get("step");
  if (step !== "5m" && step !== "1h") step = (to - from) <= 3 * 86400 ? "5m" : "1h";

  // Read a day at a time, each day kept in the cache: a finished day (it does not change) is read
  // from D1 once in HIST_DONE_TTL_S, today once in HIST_TODAY_TTL_S, whoever is looking and whatever
  // the window (the page asks from now-24h to now, a different window every second, so caching
  // the answer itself never hit: each look read every row again).
  const points = [];
  if (to - from <= HISTORY_MAX_SPAN_S) {
    for (let d = Math.floor(from / 86400) * 86400; d <= to && points.length < HISTORY_ROW_CAP; d += 86400) {
      for (const p of await historyDay(env, uid, step, d, t)) if (p[0] >= from && p[0] <= to) points.push(p);
    }
  } else {                    // a window too long to cache by day: straight from D1, as before
    const { results } = await env.DB.prepare(
      "SELECT ts, data FROM rollups WHERE uid = ?1 AND step = ?2 AND ts >= ?3 AND ts <= ?4 ORDER BY ts LIMIT ?5",
    ).bind(uid, step, from, to, HISTORY_ROW_CAP).all();
    for (const r of results) points.push([r.ts, safeParse(r.data, {})]);
  }
  return json({ uid, step, from, to, points: points.slice(0, HISTORY_ROW_CAP) }, 200, { "cache-control": "private, max-age=60" });
}
const HISTORY_MAX_SPAN_S = 62 * 86400, HIST_DONE_TTL_S = 3600, HIST_TODAY_TTL_S = 300;
// one UTC day of a bin's rollups: [[ts, data], ...], from the cache when it is there
async function historyDay(env, uid, step, d0, t) {
  const key = `https://surface.internal/history/${encodeURIComponent(uid)}/${step}/${d0}`;
  try { const hit = await caches.default.match(key); if (hit) return await hit.json(); } catch (e) { }
  const { results } = await env.DB.prepare(
    "SELECT ts, data FROM rollups WHERE uid = ?1 AND step = ?2 AND ts >= ?3 AND ts < ?4 ORDER BY ts",
  ).bind(uid, step, d0, d0 + 86400).all();
  const pts = results.map((r) => [r.ts, safeParse(r.data, {})]);
  // a day over (and an hour for its last castings to land) is done; a day still to come is not cached
  const ttl = t >= d0 + 86400 + 3600 ? HIST_DONE_TTL_S : t >= d0 ? HIST_TODAY_TTL_S : 0;
  if (ttl) {
    try { await caches.default.put(key, new Response(JSON.stringify(pts), { headers: { "content-type": "application/json", "cache-control": `max-age=${ttl}` } })); } catch (e) { }
  }
  return pts;
}

// ---- public feed -----------------------------------------------------------
// The mission-control skins on makerlabkids.github.io run on real data through
// this. No cookie, no visit row, nothing per-person: team names, period, bin,
// room and the readings. IPs and anything about who is looking never leave.
const PUBLIC_TTL_S = 60;
const PUBLIC_ORIGINS = ["https://makerlabkids.github.io", "https://whs.makerlabkids.com"];
const PUBLIC_FIELDS = ["in_temp_c", "out_temp_c", "in_hum_pct", "out_hum_pct", "in_press_hpa", "moist1_pct",
  "moist2_pct", "light_pct", "lux", "sound_pct", "surface_mm", "probe_temps_c", "mode", "relay"];

// A bin's parts as the wall counts them: the two BME280 places ("in" 0x76, "out" 0x77) are one air
// sensor; a part the bin has never had answering is not fitted and not counted (when what it had
// is known). The same rule as the dashboard's partsOf (web/dash/app.js).
export function partsCount(parts, had) {
  const list = (Array.isArray(parts) ? parts : []).filter((p) => p && typeof p === "object");
  const isBme = (p) => /^BME280/.test(p.name || "");
  const known = Array.isArray(had), hadSet = new Set(known ? had : []);
  const bme = list.filter(isBme), others = list.filter((p) => !isBme(p));
  let ok = 0, total = 0;
  for (const p of others) {
    if (p.ok) { ok++; total++; } else if (!known || hadSet.has(p.name)) total++;
  }
  if (bme.length) {
    const bOk = bme.filter((p) => p.ok).length;
    if (bOk >= 2) { ok += bOk; total += bme.length; }            // a board with both: two parts
    else if (bOk === 1) { ok++; total++; }
    else if (!known || bme.some((p) => hadSet.has(p.name))) total++;   // none answering: missing only if one ever did
  }
  return { ok, total };
}

export function publicCors(request, headers = {}) {
  const origin = request.headers.get("origin") || "";
  const ok = PUBLIC_ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return ok ? { ...headers, "access-control-allow-origin": origin, vary: "origin" } : headers;
}

export async function apiPublicNow(request, env, ctx) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: publicCors(request, { "access-control-allow-methods": "GET", "access-control-max-age": "86400" }) });
  }
  if (request.method !== "GET") return err(405, "method not allowed");
  const cache = caches.default;
  const key = new Request(new URL(request.url).origin + "/api/public/now", { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return new Response(hit.body, { status: hit.status, headers: publicCors(request, Object.fromEntries(hit.headers)) });

  const { results } = await env.DB.prepare("SELECT edge_id, room, ts, clk, snapshot, updated_at FROM edges").all();
  const t = now();
  const had = await partsHad(env, now()).catch(() => null);      // the parts each bin has ever had answering
  const edges = {}, bins = {};
  for (const r of results) {
    edges[r.edge_id] = { edge: r.edge_id, room: r.room, ts: r.ts, clk: r.clk, seen: r.updated_at };
    const snap = safeParse(r.snapshot, {}) || {};
    for (const [uid, e] of Object.entries(snap)) {
      if (!e || typeof e !== "object") continue;
      const cur = bins[uid];
      if (cur && (cur.ts || 0) >= (e.ts || 0)) continue;
      const d = e.d && typeof e.d === "object" ? e.d : {};
      const parts = Array.isArray(d.parts) ? d.parts : [];
      const dd = {};
      for (const k of PUBLIC_FIELDS) if (d[k] !== undefined) dd[k] = d[k];
      const pc = partsCount(parts, had ? had[uid] : null);
      dd.parts_ok = pc.ok;
      dd.parts_total = pc.total;
      bins[uid] = { ts: e.ts, clk: e.clk, edge: e.edge || r.edge_id, room: e.room ?? r.room,
        team: e.team || e.name || null, period: e.period ?? null, bin: e.bin ?? null,
        stale: t - (e.ts || 0) > STALE_S, d: dd };
    }
  }
  const classes = await classesForNow(env, null).catch(() => ({}));          // the class lists name a bin before its own card does
  for (const b of Object.values(bins)) {
    const c = classes[b.bin];
    if (c) { b.team = c.team || b.team; b.period = c.period; }
  }
  const resp = json({ ts: t, edges, bins }, 200, { "cache-control": `public, max-age=${PUBLIC_TTL_S}` });
  ctx.waitUntil(cache.put(key, resp.clone()));
  return new Response(resp.body, { status: 200, headers: publicCors(request, Object.fromEntries(resp.headers)) });
}
