// The wall's published quick filters: a named set of conditions (built in the wall's advanced
// filter panel) that an admin makes available to everyone, as a dropdown on the wall.
//   GET    /api/filters                  anyone (the wall is open): [{name, def, by, at}], by name
//   POST   /api/admin/filters {name, def}   admin: add, or replace the one of that name
//   DELETE /api/admin/filters?name=         admin
// def is the panel's own tree, kept as it came after a check of its shape and size: the page
// evaluates it, the server never does.
import { err, json, now, readJson, safeParse } from "./util.js";

const NAME_MAX = 60, DEF_MAX = 8000, DEPTH_MAX = 6, FILTERS_MAX = 100;
const CACHE_KEY = "https://surface.internal/wall-filters";
const TTL_S = 60;

// a group {type: "group", op: "all" | "any", not?, items: [...]} or a condition {f, op, a?, b?, not?}
export function checkNode(n, depth = 0) {
  if (!n || typeof n !== "object" || Array.isArray(n)) throw "a condition is missing";
  if (n.type === "group") {
    if (depth >= DEPTH_MAX) throw "the conditions are nested too deep";
    if (n.op !== "all" && n.op !== "any") throw "a group is all or any";
    if (!Array.isArray(n.items) || n.items.length > 40) throw "a group holds up to 40 conditions";
    return { type: "group", op: n.op, not: !!n.not, items: n.items.map((x) => checkNode(x, depth + 1)) };
  }
  if (typeof n.f !== "string" || !/^[a-z_]{1,24}$/.test(n.f)) throw "a condition needs what it is about";
  if (typeof n.op !== "string" || !/^[a-z]{1,10}$/.test(n.op)) throw "a condition needs a comparison";
  const val = (v) => (v == null ? "" : String(v).slice(0, 80));
  return { f: n.f, op: n.op, a: val(n.a), b: val(n.b), not: !!n.not };
}

export async function listFilters(env, ctx) {
  const cache = caches.default;
  const hit = await cache.match(CACHE_KEY);
  if (hit) return hit;
  let results = [];
  try {
    ({ results } = await env.DB.prepare("SELECT name, def, set_by, set_at FROM wall_filters ORDER BY name COLLATE NOCASE LIMIT ?1").bind(FILTERS_MAX).all());
  } catch (e) {
    results = [];            // no table yet (schema.sql not applied): there are none
  }
  const out = results.map((r) => ({ name: r.name, def: safeParse(r.def, null), by: r.set_by, at: r.set_at })).filter((x) => x.def);
  const resp = json({ ok: true, filters: out }, 200, { "cache-control": `public, max-age=${TTL_S}` });
  const put = cache.put(CACHE_KEY, resp.clone());
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(put); else await put;
  return resp;
}

export async function adminFilters(request, env, session) {
  const who = session?.first_name || session?.team?.name || null;
  if (request.method === "POST") {
    const body = await readJson(request, 32 << 10);
    const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > NAME_MAX) return err(400, `the name needs 1 to ${NAME_MAX} characters`);
    let def;
    try {
      const d = body.def || {};
      const root = checkNode(d.root);
      if (root.type !== "group") throw "the conditions start with a group";
      def = { root };
    } catch (e) { if (typeof e === "string") return err(400, e); throw e; }
    const text = JSON.stringify(def);
    if (text.length > DEF_MAX) return err(400, "that filter is too big to publish");
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM wall_filters WHERE name != ?1").bind(name).first("n");
    if (n >= FILTERS_MAX) return err(400, `at most ${FILTERS_MAX} quick filters`);
    await env.DB.prepare(`INSERT INTO wall_filters (name, def, set_by, set_at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT(name) DO UPDATE SET def = excluded.def, set_by = excluded.set_by, set_at = excluded.set_at`).bind(name, text, who, now()).run();
  } else if (request.method === "DELETE") {
    const name = new URL(request.url).searchParams.get("name") || "";
    if (!name) return err(400, "name required");
    await env.DB.prepare("DELETE FROM wall_filters WHERE name = ?1").bind(name).run();
  } else return err(405, "method not allowed");
  await caches.default.delete(CACHE_KEY);
  return listFilters(env, null);
}
