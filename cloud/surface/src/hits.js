// Which pages are popular: POST /api/hit {path, key?} from the page each time a view opens (the
// dashboard is one page, so the server never sees most navigation). Counted by day, page and key
// (a newspaper's key: which class's paper), nothing about who: no cookie, no address, no name.
// Sums are kept in memory and added to page_views about every 5 minutes, so a busy wall costs a
// few rows a minute, not one per view. GET /api/admin/pages shows them.
import { err, json, now, readJson } from "./util.js";
import { localDay } from "./news.js";

const FLUSH_S = 300;
const sums = new Map();       // "day\u0001path\u0001key" -> n
let lastFlush = 0;

export function cleanPath(p) {
  p = String(p || "/").split("?")[0].split("#")[0].slice(0, 80);
  if (!p.startsWith("/")) return null;
  return p.replace(/^\/bin\/[^/]+/, "/bin/*").replace(/^\/news\/bin\/[^/]+/, "/news/bin/*").replace(/^\/signal\/\d+/, "/signal/*") || "/";
}

export async function hit(request, env, ctx) {
  const b = await readJson(request, 2048).catch(() => ({}));
  const path = cleanPath(b.path);
  if (!path) return err(400, "path required");
  const key = typeof b.key === "string" ? b.key.slice(0, 60) : "";
  const k = [localDay(now()), path, key].join("\u0001");
  sums.set(k, (sums.get(k) || 0) + 1);
  const f = flushHits(env);
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(f.catch(() => {})); else await f.catch(() => {});
  return json({ ok: true });
}

export async function flushHits(env, force = false, t = now()) {
  if (!lastFlush) lastFlush = t;
  if (!force && t - lastFlush < FLUSH_S) return 0;
  lastFlush = t;
  const rows = [...sums.entries()]; sums.clear();
  if (!rows.length) return 0;
  try {
    await env.DB.batch(rows.map(([k, n]) => { const [day, path, key] = k.split("\u0001");
      return env.DB.prepare("INSERT INTO page_views (day, path, key, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(day, path, key) DO UPDATE SET n = n + excluded.n").bind(day, path, key, n); }));
    return rows.length;
  } catch (e) {
    for (const [k, n] of rows) sums.set(k, (sums.get(k) || 0) + n);      // no table yet: keep them for later
    return 0;
  }
}

// GET /api/admin/pages?days=7 -> {days: [...], pages: [{path, key, n, by_day: {day: n}}] most viewed first}
export async function pagesReport(request, env) {
  await flushHits(env, true);
  const days = Math.min(60, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 7));
  const since = localDay(now() - (days - 1) * 86400);
  let results = [];
  try { ({ results } = await env.DB.prepare("SELECT day, path, key, n FROM page_views WHERE day >= ?1").bind(since).all()); }
  catch (e) { return json({ ok: true, pages: [], note: "apply schema.sql (table page_views)" }); }
  const by = new Map();
  for (const r of results) {
    const k = r.path + "\u0001" + r.key;
    if (!by.has(k)) by.set(k, { path: r.path, key: r.key, n: 0, by_day: {} });
    const x = by.get(k); x.n += r.n; x.by_day[r.day] = (x.by_day[r.day] || 0) + r.n;
  }
  return json({ ok: true, since, pages: [...by.values()].sort((a, b) => b.n - a.n) });
}
