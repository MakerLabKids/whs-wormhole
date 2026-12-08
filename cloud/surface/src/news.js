// The newspaper's data: each bin's day, summed up. GET /api/news (open, like the wall).
//   {ok, tz, today: "YYYY-MM-DD", days: [today, yesterday, ... 7 in all],
//    bins: {uid: {"YYYY-MM-DD": {metric: {min, avg, max, n, tmin, tmax, g}}}}}
// metric: air_t air_h air_p soil_t moist surface light sound (as web/dash/news/engine.js names
// them); tmin / tmax: when (unix s) the day's lowest / highest came; g: readings that were glitches
// (a probe off the board, a sensor's error value), left out of min / avg / max.
// Days are school days in the school's time zone. Aggregated on write: as rollups arrive, the new
// ones are added to running sums (news_acc, one row per day per Burrow; addToNews), so the whole
// week is read from a few dozen rows and the readings are never read back. Only days that began
// before the sums existed (the first week) are summed the old way (todaySoFar, pastDay / bin_days).
// The whole answer is cached for NEWS_TTL_S.
import { json, now, schoolHours } from "./util.js";

export const TZ = "America/New_York";
const NEWS_TTL_S = 600, NEWS_TTL_QUIET_S = 1800, DAYS = 7;     // 10 min in school hours, 30 outside them
const CACHE_KEY = "https://surface.internal/news";

// the rollup's keys -> the paper's metrics ("in" before "out": a board with both reports the inside)
const KEYS = [["in_temp_c", "air_t"], ["out_temp_c", "air_t"], ["in_hum_pct", "air_h"], ["out_hum_pct", "air_h"],
  ["in_press_hpa", "air_p"], ["out_press_hpa", "air_p"], ["probe_temps_c_0", "soil_t"], ["probe_temps_c_1", "soil_t"],
  ["moist1_pct", "moist"], ["moist2_pct", "moist"], ["surface_mm", "surface"], ["light_pct", "light"], ["sound_pct", "sound"]];
// the same glitch rules as tools/newsroom/thresholds.py and the engine
export const GLITCH = {
  moist: (v) => v >= 99.95 || v <= 0.5, soil_t: (v) => v <= -50 || v >= 45 || v === 85, air_t: (v) => v <= -30 || v >= 55,
  air_h: (v) => v < 0 || v > 100, air_p: (v) => v < 850 || v > 1090, surface: (v) => v <= 0 || v >= 2000,
  light: (v) => v < 0 || v > 100, sound: (v) => v < 0 || v > 100,
};

// local date (YYYY-MM-DD) of a moment, and the moment a local date starts
export function localDay(t, tz = TZ) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t * 1000));
}
export function dayStart(day, tz = TZ) {
  // the UTC moment of local midnight: try the offsets a day can have and keep the one that is that date at 00:00
  const [y, m, d] = day.split("-").map(Number);
  for (let off = -14; off <= 14; off++) {
    const t = Date.UTC(y, m - 1, d, 0, 0, 0) / 1000 - off * 3600;
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(t * 1000));
    const get = (k) => parts.find((p) => p.type === k).value;
    if (`${get("year")}-${get("month")}-${get("day")}` === day && get("hour") === "00" && get("minute") === "00") return t;
  }
  return Date.UTC(y, m - 1, d) / 1000;
}
export function nextDay(day) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + 86400000).toISOString().slice(0, 10);
}
export function prevDay(day) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - 86400000).toISOString().slice(0, 10);
}

// sum up rollup rows [{uid, ts, data}] into {uid: {metric: stats}}
export function summarise(rows) { return finish(accumulate({}, rows)); }

// the running sums (min, max, sum, n...) that rows add to: kept part-way through a day and added to later
export function accumulate(acc, rows) {
  for (const r of rows) {
    let d; try { d = typeof r.data === "string" ? JSON.parse(r.data) : r.data; } catch (e) { continue; }
    if (!d || typeof d !== "object") continue;
    const seen = {};
    for (const [k, m] of KEYS) {
      const b = d[k];
      if (!Array.isArray(b) || b.length < 4) continue;
      if (m.startsWith("air_") && seen[m] === "in") continue;           // the inside sensor wins over the outside one
      seen[m] = k.startsWith("in_") ? "in" : "any";
      const [mn, av, mx, n] = b.map(Number);
      const s = ((acc[r.uid] = acc[r.uid] || {})[m] = acc[r.uid][m] || { min: null, max: null, sum: 0, n: 0, tmin: null, tmax: null, g: 0 });
      if (!isFinite(av) || GLITCH[m](av)) { s.g += n || 1; continue; }
      if (s.min === null || mn < s.min) { s.min = mn; s.tmin = r.ts; }
      if (s.max === null || mx > s.max) { s.max = mx; s.tmax = r.ts; }
      s.sum += av * (n || 1); s.n += n || 1;
    }
  }
  return acc;
}
const blank = () => ({ min: null, max: null, sum: 0, n: 0, tmin: null, tmax: null, g: 0 });
// add one set of running sums to another (sums are mergeable: two Burrows' halves make the whole)
export function mergeAcc(into, from) {
  for (const [uid, ms] of Object.entries(from || {})) {
    for (const [m, s] of Object.entries(ms || {})) {
      const t = ((into[uid] = into[uid] || {})[m] = into[uid][m] || blank());
      if (s.min !== null && s.min !== undefined && (t.min === null || s.min < t.min)) { t.min = s.min; t.tmin = s.tmin; }
      if (s.max !== null && s.max !== undefined && (t.max === null || s.max > t.max)) { t.max = s.max; t.tmax = s.tmax; }
      t.sum += s.sum || 0; t.n += s.n || 0; t.g += s.g || 0;
    }
  }
  return into;
}

// Aggregate on write: rollup rows that just arrived (new ones only: edge.js asks the database which)
// are added to their day's running sums for this Burrow. One small read and one write per day a
// batch touches, about one per casting (15 minutes a room). v guards against two requests from the
// same Burrow at once: an update made on stale sums is refused, and read again.
export async function addToNews(env, src, rows) {
  const byDay = {};
  for (const r of rows) if (r.step === "5m") (byDay[localDay(r.ts)] = byDay[localDay(r.ts)] || []).push(r);
  for (const [day, rs] of Object.entries(byDay)) {
    for (let tries = 0; tries < 5; tries++) {
      const cur = await env.DB.prepare("SELECT acc, v FROM news_acc WHERE day = ?1 AND src = ?2").bind(day, src).first();
      let acc = {};
      if (cur) { try { acc = JSON.parse(cur.acc) || {}; } catch (e) { acc = {}; } }
      accumulate(acc, rs);
      const v = cur ? cur.v : 0;
      const stmts = [env.DB.prepare("INSERT INTO news_acc (day, src, acc, v) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, src) DO UPDATE SET acc = excluded.acc, v = news_acc.v + 1 WHERE news_acc.v = ?4")
        .bind(day, src, JSON.stringify(acc), v)];
      // the first sums ever: note when they began (a day that started after this is whole in the sums)
      if (!cur) stmts.push(env.DB.prepare("INSERT OR IGNORE INTO news_acc (day, src, acc, v) VALUES ('#since', '', ?1, 0)").bind(String(now())));
      const res = await env.DB.batch(stmts);
      if (res[0].meta.changes) break;
    }
  }
}

// the running sums of these days, merged across Burrows: {since, days: {day: acc}}; null with no table
async function accDays(env, days) {
  let rows;
  try {
    rows = (await env.DB.prepare(`SELECT day, acc FROM news_acc WHERE day IN (${days.map((_, i) => "?" + (i + 1)).join(", ")}, '#since')`).bind(...days).all()).results;
  } catch (e) { return null; }
  const out = { since: Infinity, days: {} };
  for (const r of rows) {
    if (r.day === "#since") { out.since = Number(r.acc); continue; }
    try { mergeAcc((out.days[r.day] = out.days[r.day] || {}), JSON.parse(r.acc)); } catch (e) { }
  }
  return out;
}

export function finish(acc) {
  const out = {};
  for (const [uid, ms] of Object.entries(acc)) {
    out[uid] = {};
    for (const [m, s] of Object.entries(ms)) {
      out[uid][m] = s.n ? { min: s.min, avg: Math.round((s.sum / s.n) * 100) / 100, max: s.max, n: s.n, tmin: s.tmin, tmax: s.tmax, g: s.g } : { n: 0, g: s.g };
    }
  }
  return out;
}

async function rollupsBetween(env, t0, t1) {
  return (await env.DB.prepare("SELECT uid, ts, data FROM rollups WHERE step = '5m' AND ts >= ?1 AND ts < ?2").bind(t0, t1).all()).results;
}

// a finished day: from bin_days, summed and kept the first time it is asked for
async function pastDay(env, day) {
  let rows;
  try {
    rows = (await env.DB.prepare("SELECT uid, data FROM bin_days WHERE day = ?1").bind(day).all()).results;
  } catch (e) {
    rows = null;                                           // no table yet: sum it every time (the cache still spares D1)
  }
  if (rows && rows.length) {
    const out = {};
    for (const r of rows) if (r.uid !== "*") { try { out[r.uid] = JSON.parse(r.data); } catch (e) { } }
    return out;
  }
  const sum = summarise(await rollupsBetween(env, dayStart(day), dayStart(nextDay(day))));          // (a day can be 23 or 25 h long)
  if (rows) {
    const stmts = Object.entries(sum).map(([uid, ms]) => env.DB.prepare("INSERT OR REPLACE INTO bin_days (uid, day, data) VALUES (?1, ?2, ?3)").bind(uid, day, JSON.stringify(ms)));
    stmts.push(env.DB.prepare("INSERT OR REPLACE INTO bin_days (uid, day, data) VALUES ('*', ?1, '{}')").bind(day));      // done, even with no bins
    for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  }
  return sum;
}

// Today so far, without reading the whole day each time: the hours that have settled (older than
// SETTLE_S: a Burrow sends its rollups in batches, so the newest rows can still be on their way) are
// summed once and kept in the cache (no D1 rows); each answer reads only the rows since. Until
// 2026-12-08 every answer read all of today's 5-minute rows for every bin: up to ~14 thousand rows
// every 10 minutes, about a million a day. A row arriving more than SETTLE_S late is missed in
// today's paper only: a finished day is summed again from every row (pastDay).
const SETTLE_S = 2 * 3600;
async function todaySoFar(env, today, t) {
  const start = dayStart(today), settled = Math.max(start, Math.floor((t - SETTLE_S) / 3600) * 3600);
  const key = "https://surface.internal/news-today/" + today;
  let ck = null;
  try { const hit = await caches.default.match(key); if (hit) ck = await hit.json(); } catch (e) { ck = null; }
  if (!ck || typeof ck.through !== "number" || ck.through > settled || ck.through < start) ck = { through: start, acc: {} };
  if (ck.through < settled) {                         // add the hours that have settled since
    accumulate(ck.acc, await rollupsBetween(env, ck.through, settled));
    ck.through = settled;
    try { await caches.default.put(key, new Response(JSON.stringify(ck), { headers: { "content-type": "application/json", "cache-control": "max-age=172800" } })); } catch (e) { }
  }
  const acc = JSON.parse(JSON.stringify(ck.acc));
  return finish(accumulate(acc, await rollupsBetween(env, ck.through, t + 60)));
}

export async function newsData(env, t = now()) {
  const today = localDay(t), days = [today];
  while (days.length < DAYS) days.push(prevDay(days[days.length - 1]));
  const bins = {};
  const put = (day, sums) => { for (const [uid, ms] of Object.entries(sums)) (bins[uid] = bins[uid] || {})[day] = ms; };
  // the week from the running sums (a handful of rows); only a day that began before the sums did
  // (the week they were first deployed) is summed the old way
  const sums = await accDays(env, days);
  for (const day of days) {
    if (sums && sums.since <= dayStart(day)) put(day, finish(sums.days[day] || {}));
    else put(day, day === today ? await todaySoFar(env, today, t) : await pastDay(env, day));
  }
  return { ok: true, tz: TZ, today, days, bins };
}

export async function apiNews(request, env, ctx) {
  const cache = caches.default;
  const hit = await cache.match(CACHE_KEY);
  if (hit) return hit;
  const resp = json(await newsData(env), 200, { "cache-control": `public, max-age=${schoolHours() ? NEWS_TTL_S : NEWS_TTL_QUIET_S}` });
  const put = cache.put(CACHE_KEY, resp.clone());
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put); else await put;
  return resp;
}

// GET /api/news/art?uid= : a bin's screen drawings (its shows, PBM, base64) for its story in the
// paper. The human chose to show the teams' art in the papers (2026-12-08). At most 6, newest first.
export async function newsArt(request, env) {
  const uid = new URL(request.url).searchParams.get("uid") || "";
  if (!/^[0-9a-zA-Z_-]{4,40}$/.test(uid)) return json({ ok: false, error: "uid required" }, 400);
  let files = [];
  try {
    files = (await env.DB.prepare("SELECT name, data FROM show_files WHERE uid = ?1 ORDER BY set_at DESC LIMIT 6").bind(uid).all()).results;
  } catch (e) { files = []; }
  return json({ ok: true, uid, files }, 200, { "cache-control": "public, max-age=300" });
}
