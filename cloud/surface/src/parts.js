// Which parts each bin has ever had answering, so a part that is not there is told apart from one
// that stopped: a bin that never had a BME280 is not a warning; one whose BME280 stopped is.
// (2026-12-07: 36 of the wall's warnings were bins that had never had a BME280.)
//
// bin_parts (uid, part, first_ok): one row per part a bin was ever seen with working. A snapshot
// adds the new ones (rarely: only the first time a part answers), and /api/now sends the lists.
// Read from D1 at most once in HAD_TTL_S per running Worker; schema.sql fills it once from the
// chart history so a part that died before this existed still counts as one the bin had.
import { now } from "./util.js";

const HAD_TTL_S = 600;
let memo = null;              // {at, had: Map uid -> Set(part)}

async function load(env, t) {
  if (memo && t - memo.at < HAD_TTL_S && t >= memo.at) return memo.had;
  const had = new Map();
  try {
    const { results } = await env.DB.prepare("SELECT uid, part FROM bin_parts").all();
    for (const r of results) {
      if (!had.has(r.uid)) had.set(r.uid, new Set());
      had.get(r.uid).add(r.part);
    }
    memo = { at: t, had };
  } catch (e) {
    return null;              // no table yet (schema.sql not applied): nothing is known
  }
  return had;
}
export function forgetParts() { memo = null; }

// For a snapshot's batch: the parts answering now that were never recorded for that bin.
export async function partsStatements(env, bins, t = now()) {
  const had = await load(env, t);
  if (!had) return [];
  const out = [];
  for (const [uid, e] of Object.entries(bins || {})) {
    const parts = e && e.d && Array.isArray(e.d.parts) ? e.d.parts : [];
    for (const p of parts) {
      if (!p || !p.ok || typeof p.name !== "string" || !p.name || p.name.length > 60) continue;
      if (had.get(uid)?.has(p.name)) continue;
      if (!had.has(uid)) had.set(uid, new Set());
      had.get(uid).add(p.name);                   // known from here on, in this Worker
      out.push(env.DB.prepare("INSERT OR IGNORE INTO bin_parts (uid, part, first_ok) VALUES (?1, ?2, ?3)").bind(uid, p.name, t));
    }
  }
  return out;
}

// For /api/now: {uid: [part, ...]}, or null when not known (no table): the page then warns as before.
export async function partsHad(env, t = now()) {
  const had = await load(env, t);
  if (!had) return null;
  const out = {};
  for (const [uid, set] of had) out[uid] = [...set].sort();
  return out;
}
