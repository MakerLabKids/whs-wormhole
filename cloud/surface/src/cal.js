// Calibrate mode for the bins, from the teacher's Calibrate page.
//
// One row (cal_mode) holds the teacher's numbers and whether the mode is on: {session, mode,
// until, uids, cfg}. While it is on, every Burrow's snapshot reply carries it and the Burrow
// hands it to the listed bins in their push replies; a bin then takes its calibration points by
// itself (lib/calmode.py) and reports its corrections and raw points, which arrive here in the
// snapshot's cal_state and are kept per bin (bin_cal) for the page's table.
//
// mode "base": everything a bin can recognise by itself (empty-bin distance, ice water, a probe
// dry in air or in water). mode "short": the teacher says the short distance target is in now.
// The mode never applies to a bin that is not listed: a bin in service would take its bedding
// for the empty-bin distance.

import { err, isInt, json, now, readJson, safeParse } from "./util.js";

export const CAL_DEFAULTS = {
  dist_long_mm: 175, dist_short_mm: 50, ice_c: 0, moist_dry_min_v: 1.8, moist_wet_max_v: 1.3,
  do: ["dist", "temp", "moist"], minutes: 30,
};
const LIMITS = {
  dist_long_mm: [40, 600], dist_short_mm: [20, 400], ice_c: [-5, 10],
  moist_dry_min_v: [0.5, 3.3], moist_wet_max_v: [0.1, 3.0], minutes: [1, 180],
};
const PARTS = ["dist", "temp", "moist"];
const UID_RE = /^[0-9a-f]{6,32}$/;

// The teacher's numbers, checked. Throws a string the page can show.
export function checkCfg(input, base = CAL_DEFAULTS) {
  const cfg = { ...base };
  if (!input || typeof input !== "object") throw "settings required";
  for (const k of Object.keys(LIMITS)) {
    if (input[k] === undefined) continue;
    const v = Number(input[k]);
    if (!Number.isFinite(v) || v < LIMITS[k][0] || v > LIMITS[k][1]) throw `${k}: a number from ${LIMITS[k][0]} to ${LIMITS[k][1]}`;
    cfg[k] = k.endsWith("_mm") || k === "minutes" ? Math.round(v) : Math.round(v * 100) / 100;
  }
  if (input.do !== undefined) {
    if (!Array.isArray(input.do)) throw "do: a list";
    cfg.do = PARTS.filter((p) => input.do.includes(p));
  }
  if (cfg.dist_short_mm >= cfg.dist_long_mm - 20) throw "the short distance must be at least 20 mm less than the empty-bin distance";
  if (cfg.moist_wet_max_v >= cfg.moist_dry_min_v) throw "the wet voltage must be below the dry voltage";
  return cfg;
}

async function load(env) {
  const r = await env.DB.prepare("SELECT session, mode, until, uids, cfg, set_by, set_at FROM cal_mode WHERE id = 1").first();
  const cfg = { ...CAL_DEFAULTS, ...(safeParse(r?.cfg, {}) || {}) };
  const t = now();
  const on = !!r && (r.mode === "base" || r.mode === "short") && r.until > t;
  return {
    session: r?.session || 0, mode: on ? r.mode : "off", until: on ? r.until : 0,
    uids: on ? safeParse(r.uids, null) : null, cfg, set_by: r?.set_by || null, set_at: r?.set_at || null,
  };
}

async function save(env, m, who) {
  await env.DB.prepare(
    `INSERT INTO cal_mode (id, session, mode, until, uids, cfg, set_by, set_at) VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT(id) DO UPDATE SET session = excluded.session, mode = excluded.mode, until = excluded.until,
       uids = excluded.uids, cfg = excluded.cfg, set_by = excluded.set_by, set_at = excluded.set_at`,
  ).bind(m.session, m.mode, m.until, m.uids ? JSON.stringify(m.uids) : null, JSON.stringify(m.cfg), who, now()).run();
}

// For a Burrow's snapshot reply: the mode while it is on, else nothing.
export async function calFor(env) {
  const m = await load(env);
  if (m.mode === "off") return null;
  const { minutes, ...cfg } = m.cfg;
  const out = { session: m.session, mode: m.mode, until: m.until, cfg };
  if (m.uids) out.uids = m.uids;
  return out;
}

// What the bins reported (a Burrow's snapshot cal_state: {uid: {s, mode, data, pts, notes}}).
export function calStateStatements(env, state, edge, t) {
  const out = [];
  if (!state || typeof state !== "object") return out;
  for (const uid of Object.keys(state).slice(0, 200)) {
    const s = state[uid];
    if (!s || typeof s !== "object" || uid.length > 64) continue;
    const obj = (v) => JSON.stringify(v && typeof v === "object" && !Array.isArray(v) ? v : {}).slice(0, 4000);
    out.push(env.DB.prepare(
      `INSERT INTO bin_cal (uid, session, mode, data, pts, notes, edge, seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT(uid) DO UPDATE SET session = excluded.session, mode = excluded.mode, data = excluded.data,
         pts = excluded.pts, notes = excluded.notes, edge = excluded.edge, seen_at = excluded.seen_at`,
    ).bind(uid, isInt(s.s) ? s.s : 0, typeof s.mode === "string" ? s.mode.slice(0, 8) : "off", obj(s.data), obj(s.pts), obj(s.notes), edge, t));
  }
  return out;
}

// GET /api/admin/cal: the settings, the mode, and every bin with what it last reported.
// POST /api/admin/cal {action: "config", cfg} | {action: "start", uids: [...] | "all"} |
//   (start also takes do: ["dist", "temp", "moist"], what to calibrate in this run)
//   {action: "short"} | {action: "base"} | {action: "stop"}. Teachers and admins.
export async function apiCal(request, env, session) {
  if (request.method === "GET") return json(await page(env));
  if (request.method !== "POST") return err(405, "method not allowed");
  const body = await readJson(request);
  const m = await load(env);
  const who = session?.team?.name || session?.first_name || null;
  const action = body.action;
  if (action === "config") {
    if (m.mode !== "off") return err(409, "stop calibrate mode before changing the settings");
    try { m.cfg = checkCfg(body.cfg, m.cfg); } catch (e) { if (typeof e === "string") return err(400, e); throw e; }
  } else if (action === "start") {
    let uids = null;
    if (body.uids !== "all") {
      if (!Array.isArray(body.uids) || !body.uids.length) return err(400, "choose the bins to calibrate");
      uids = [...new Set(body.uids.filter((u) => typeof u === "string" && UID_RE.test(u)))].slice(0, 200);
      if (!uids.length) return err(400, "choose the bins to calibrate");
    }
    if (body.do !== undefined) {              // what to calibrate in THIS run (a rerun for the ice water: just "temp")
      if (!Array.isArray(body.do) || !PARTS.some((p) => body.do.includes(p))) return err(400, "choose what to calibrate");
      m.cfg = { ...m.cfg, do: PARTS.filter((p) => body.do.includes(p)) };
    }
    m.session += 1;
    m.mode = "base";
    m.until = now() + m.cfg.minutes * 60;
    m.uids = uids;
  } else if (action === "short" || action === "base") {
    if (m.mode === "off") return err(409, "calibrate mode is not on");
    m.mode = action;
  } else if (action === "stop") {
    m.mode = "off";
    m.until = 0;
    m.uids = null;
  } else {
    return err(400, "unknown action");
  }
  await save(env, m, who);
  return json(await page(env));
}

async function page(env) {
  const m = await load(env);
  const { results } = await env.DB.prepare(
    `SELECT b.uid, b.name, b.team, b.period, b.bin, b.room, b.last_seen,
            c.session, c.mode, c.data, c.pts, c.notes, c.seen_at
       FROM bins b LEFT JOIN bin_cal c ON c.uid = b.uid
      ORDER BY b.room, b.period, b.bin, b.name`,
  ).all();
  const bins = results.map((r) => ({
    uid: r.uid, name: r.name, team: r.team, period: r.period, bin: r.bin, room: r.room, last_seen: r.last_seen,
    cal: r.seen_at ? { session: r.session, mode: r.mode, data: safeParse(r.data, {}), pts: safeParse(r.pts, {}), notes: safeParse(r.notes, {}), seen_at: r.seen_at } : null,
  }));
  return { ok: true, now: now(), mode: m, defaults: CAL_DEFAULTS, bins };
}
