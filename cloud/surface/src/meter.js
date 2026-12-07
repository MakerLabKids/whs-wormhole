// What the database costs, by kind of request: rows read and rows written (D1 bills by rows, and
// its limits are in rows; on 2026-12-07 the free plan's daily rows ran out and nobody could say
// which requests had used them). Every request's queries are counted here as they run; the sums
// are added to the table db_cost (one row per day and kind of request) about every 5 minutes.
// A running Worker that is shut down keeps at most those few minutes to itself, so the figures
// are a little under the truth, never over. GET /api/admin/dbcost shows them.
import { json, now } from "./util.js";

const FLUSH_S = 300;
const totals = new Map();        // route -> {n, read, written}, not yet in the table
let lastFlush = 0;               // 0: the first request of a running Worker starts the clock

// "POST /v1/edge/snapshot", "GET /api/now", "GET /api/admin/castings/*", "GET page", "cron"
export function routeName(method, path) {
  if (!path.startsWith("/api/") && !path.startsWith("/v1/") && !path.startsWith("/live/")) return method + " page";
  const p = path.split("/").map((s, i) => (i > 2 && /^(\d+|[0-9a-f]{7,64}|[0-9A-Za-z_-]{20,})$/.test(s) ? "*" : s)).join("/");
  return (method + " " + p).slice(0, 80);
}

function entry(route) {
  let e = totals.get(route);
  if (!e) { e = { n: 0, read: 0, written: 0 }; totals.set(route, e); }
  return e;
}

// env with a DB that counts. Work that goes on after the reply (ctx.waitUntil) is still counted:
// the sums are looked up at each query, not handed over when the reply leaves.
export function metered(env, route) {
  if (!env.DB) return env;
  const raw = new WeakMap();
  const add = (r) => {
    const e = entry(route);
    e.read += r?.meta?.rows_read || 0;
    e.written += r?.meta?.rows_written || 0;
    return r;
  };
  const wrap = (stmt) => {
    const w = {
      bind: (...a) => wrap(stmt.bind(...a)),
      all: async () => add(await stmt.all()),
      run: async () => add(await stmt.run()),
      raw: (...a) => stmt.raw(...a),
      // first() gives no figures: the same through all()
      first: async (col) => {
        const row = add(await stmt.all()).results?.[0] ?? null;
        return col === undefined ? row : (row ? row[col] ?? null : null);
      },
    };
    raw.set(w, stmt);
    return w;
  };
  entry(route).n++;
  const DB = {
    prepare: (sql) => wrap(env.DB.prepare(sql)),
    batch: async (stmts) => (await env.DB.batch(stmts.map((s) => raw.get(s) || s))).map(add),
    exec: (...a) => env.DB.exec(...a),
  };
  return { ...env, DB };
}

const dayOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// Add the sums to the table when FLUSH_S has passed (or now, with force). Its own queries are not
// counted: they are about 2 rows per kind of request.
export async function flushMeter(env, force = false, t = now()) {
  if (!lastFlush) lastFlush = t;
  if (!force && t - lastFlush < FLUSH_S) return 0;
  lastFlush = t;
  const rows = [...totals.entries()].filter(([, e]) => e.n || e.read || e.written).map(([route, e]) => [route, { ...e }]);
  if (!rows.length) return 0;
  for (const [route, took] of rows) { const e = totals.get(route); e.n -= took.n; e.read -= took.read; e.written -= took.written; }
  try {
    const day = dayOf(t);
    await env.DB.batch(rows.map(([route, e]) => env.DB.prepare(
      `INSERT INTO db_cost (day, route, n, rows_read, rows_written) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(day, route) DO UPDATE SET n = n + excluded.n, rows_read = rows_read + excluded.rows_read,
         rows_written = rows_written + excluded.rows_written`).bind(day, route, e.n, e.read, e.written)));
    return rows.length;
  } catch (err) {
    // no table yet (schema.sql not applied), or D1 refusing: keep the sums for the next try
    for (const [route, took] of rows) { const e = entry(route); e.n += took.n; e.read += took.read; e.written += took.written; }
    return 0;
  }
}

// GET /api/admin/dbcost?days=2 -> per day: the totals and each kind of request, dearest first
export async function dbCost(request, env) {
  const days = Math.min(31, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 2));
  await flushMeter(env, true);
  let results = [];
  try {
    ({ results } = await env.DB.prepare("SELECT day, route, n, rows_read, rows_written FROM db_cost WHERE day >= ?1 ORDER BY day DESC, rows_read + rows_written DESC")
      .bind(dayOf(now() - (days - 1) * 86400)).all());
  } catch (e) {
    return json({ ok: true, days: [], note: "apply schema.sql (table db_cost)" });
  }
  const byDay = new Map();
  for (const r of results) {
    if (!byDay.has(r.day)) byDay.set(r.day, { day: r.day, requests: 0, rows_read: 0, rows_written: 0, routes: [] });
    const d = byDay.get(r.day);
    d.requests += r.n; d.rows_read += r.rows_read; d.rows_written += r.rows_written;
    d.routes.push({ route: r.route, n: r.n, rows_read: r.rows_read, rows_written: r.rows_written });
  }
  return json({ ok: true, ts: now(), note: "UTC days; counted since this code was deployed; a few minutes behind", days: [...byDay.values()] });
}
