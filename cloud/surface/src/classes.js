// The class lists: which team has which Pico.
//
// A Pico is flashed with a number and nothing else ("Bin 42": the number on its lid, the last
// part of its address). Who it belongs to is decided later, on the Classes page: one row per
// group of a class, {teacher, period, grp (group 1, 2, ...), tbin (the number the teacher gave
// the bin, which is not the Pico's), team, bin (the Pico's number)}. The rows are the record; three things follow from them:
//   - /api/now carries them (classesForNow), so the wall shows the team, period and class of a
//     Pico the moment the row is saved, whatever the board itself says;
//   - a Burrow's snapshot reply carries, for each of its bins whose own team card differs, the
//     row (identFor); the Burrow hands it to the bin in its next push reply and the bin writes
//     it into bin.json (picolab: _take_ident). The bin's number, hotspot name and PIN stay;
//   - the page shows per row what the Pico says now, so "saved" and "on the board" are told apart.

import { err, isInt, json, now, readJson, safeParse } from "./util.js";

const TEAM_MAX = 32, TEACHER_MAX = 24, ROWS_MAX = 400;
const FRESH_S = 15 * 60;           // only a bin heard this recently is sent its card

// the numbers a bin can have (lib/picolab.py valid_octet)
export function validBin(n) { return isInt(n) && n >= 2 && n <= 99 && n !== 10 && !(n >= 16 && n <= 23); }

const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// One row from the page or an import file, checked. Throws a string the page can show.
export function checkRow(r) {
  if (!r || typeof r !== "object") throw "a row is not an object";
  const teacher = clean(r.teacher, TEACHER_MAX);
  if (!teacher) throw "teacher: a name is needed";
  const period = Number(r.period), grp = Number(r.grp ?? r.group);
  if (!isInt(period) || period < 0 || period > 12) throw `${teacher}: period must be a number from 0 to 12`;
  if (!isInt(grp) || grp < 1 || grp > 40) throw `${teacher}, period ${period}: the group number must be from 1 to 40`;
  const team = clean(r.team, TEAM_MAX) || null;
  let bin = r.bin ?? r.pico;
  bin = bin === "" || bin === null || bin === undefined ? null : Number(bin);
  if (bin !== null && !validBin(bin)) throw `${teacher}, period ${period}, group ${grp}: ${r.bin ?? r.pico} is not a Pico number (2 to 99, not 10 or 16 to 23)`;
  let tbin = r.tbin === "" || r.tbin === null || r.tbin === undefined ? null : Number(r.tbin);
  if (tbin !== null && (!isInt(tbin) || tbin < 0 || tbin > 9999)) throw `${teacher}, period ${period}, group ${grp}: the teacher's bin number must be a whole number`;
  return { teacher, period, grp, tbin, team, bin };
}

const keyOf = (r) => `${r.teacher}\u0001${r.period}\u0001${r.grp}`;

async function allRows(env) {
  const { results } = await env.DB.prepare(
    "SELECT teacher, period, grp, tbin, team, bin, updated_at, updated_by FROM classes ORDER BY teacher, period, grp",
  ).all();
  return results;
}

// {bin number: {uid, team, period, teacher, group, name, ts, edge}}: what each Pico itself says,
// from the Burrows' latest snapshots (the newest entry per board).
async function livePicos(env) {
  const { results } = await env.DB.prepare("SELECT edge_id, snapshot FROM edges").all();
  const byUid = {};
  for (const r of results) {
    const snap = safeParse(r.snapshot, {}) || {};
    for (const [uid, e] of Object.entries(snap)) {
      if (!e || typeof e !== "object") continue;
      if (!byUid[uid] || (e.ts || 0) > (byUid[uid].ts || 0)) byUid[uid] = { ...e, uid, edge: e.edge || r.edge_id };
    }
  }
  const out = {};
  for (const e of Object.values(byUid)) {
    const card = (e.d && e.d.bin) || {};
    const n = isInt(e.bin) ? e.bin : card.bin;
    if (!isInt(n)) continue;
    if (out[n] && (out[n].ts || 0) > (e.ts || 0)) continue;
    out[n] = { uid: e.uid, name: e.name ?? null, team: e.team ?? card.team ?? null, period: e.period ?? card.period ?? null,
      teacher: card.teacher ?? null, group: card.group ?? null, tbin: card.tbin ?? null, ts: e.ts || null, edge: e.edge };
  }
  return out;
}

async function page(env) {
  return { ok: true, now: now(), rows: await allRows(env), picos: await livePicos(env) };
}

// GET /api/admin/classes: every row, and what each Pico says now.
// POST {action: "save", rows: [{teacher, period, grp, tbin, team, bin}]}   add or change rows (also the import)
//      {action: "delete", teacher, period, grp}                      one row
//      {action: "rename_teacher", from, to}
// Teachers and admins. A Pico number can be in one row only: the save says which row has it.
export async function apiClasses(request, env, session) {
  if (request.method === "GET") return json(await page(env));
  if (request.method !== "POST") return err(405, "method not allowed");
  const body = await readJson(request, 256 << 10);
  const who = session?.first_name || session?.team?.name || null;
  const t = now();
  forgetAssigned();           // whatever this changes, the next snapshot reply reads it afresh
  if (body.action === "save") {
    if (!Array.isArray(body.rows) || !body.rows.length) return err(400, "rows required");
    if (body.rows.length > ROWS_MAX) return err(400, "too many rows");
    let rows;
    try { rows = body.rows.map(checkRow); } catch (e) { if (typeof e === "string") return err(400, e); throw e; }
    const have = new Map((await allRows(env)).map((r) => [keyOf(r), r]));
    for (const r of rows) have.set(keyOf(r), r);          // the picture after this save
    const owner = new Map();
    for (const r of have.values()) {
      if (r.bin === null || r.bin === undefined) continue;
      const o = owner.get(r.bin);
      if (o) {
        return err(409, `Pico ${r.bin} is in two rows: ${o.teacher} period ${o.period} group ${o.grp}` +
          ` and ${r.teacher} period ${r.period} group ${r.grp}. Clear one first.`, { bin: r.bin });
      }
      owner.set(r.bin, r);
    }
    // numbers first set aside, then written: two rows may swap their Picos in one save
    const stmts = rows.map((r) => env.DB.prepare("UPDATE classes SET bin = NULL WHERE teacher = ?1 AND period = ?2 AND grp = ?3").bind(r.teacher, r.period, r.grp));
    for (const r of rows) {
      stmts.push(env.DB.prepare(
        `INSERT INTO classes (teacher, period, grp, tbin, team, bin, updated_at, updated_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(teacher, period, grp) DO UPDATE SET tbin = excluded.tbin, team = excluded.team, bin = excluded.bin,
           updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      ).bind(r.teacher, r.period, r.grp, r.tbin, r.team, r.bin, t, who));
    }
    await env.DB.batch(stmts);
  } else if (body.action === "delete") {
    let r;
    try { r = checkRow({ ...body, bin: null }); } catch (e) { if (typeof e === "string") return err(400, e); throw e; }
    await env.DB.prepare("DELETE FROM classes WHERE teacher = ?1 AND period = ?2 AND grp = ?3").bind(r.teacher, r.period, r.grp).run();
  } else if (body.action === "rename_teacher") {
    const from = clean(body.from, TEACHER_MAX), to = clean(body.to, TEACHER_MAX);
    if (!from || !to) return err(400, "from and to required");
    if (from !== to) {
      const clash = await env.DB.prepare("SELECT COUNT(*) AS n FROM classes WHERE teacher = ?1").bind(to).first();
      if (clash && clash.n) return err(409, `there is already a teacher called ${to}`);
      await env.DB.prepare("UPDATE classes SET teacher = ?1, updated_at = ?2, updated_by = ?3 WHERE teacher = ?4").bind(to, t, who, from).run();
    }
  } else {
    return err(400, "unknown action");
  }
  forgetAssigned();
  return json(await page(env));
}

// Asked for by every Burrow snapshot and every uncached /api/now, and it changes a few times a
// term: read from D1 at most once in ASSIGNED_TTL_S per running Worker. A save on the Classes page
// forgets the copy where the save landed; another running Worker catches up within the TTL.
const ASSIGNED_TTL_S = 60;
let assignedMemo = null;      // {at, rows}
export function forgetAssigned() { assignedMemo = null; }
async function assigned(env) {
  const t = now();
  if (assignedMemo && t - assignedMemo.at < ASSIGNED_TTL_S && t >= assignedMemo.at) return assignedMemo.rows;
  try {
    const { results } = await env.DB.prepare("SELECT teacher, period, grp, tbin, team, bin FROM classes WHERE bin IS NOT NULL").all();
    assignedMemo = { at: t, rows: results };
    return results;
  } catch (e) {
    return [];            // no table yet (schema not applied): nothing is assigned
  }
}

// For /api/now: {bin number: {team, period, group, tbin, cls}}. cls is what the wall groups by: the
// teacher's name for someone signed in, "Class A" / "Class B" for everyone else (the public wall
// keeps two teachers' second periods apart without naming anyone).
export async function classesForNow(env, session) {
  const rows = await assigned(env);
  const teachers = [...new Set(rows.map((r) => r.teacher))].sort();
  const out = {};
  for (const r of rows) {
    out[r.bin] = { team: r.team, period: r.period, group: r.grp, tbin: r.tbin,
      cls: session ? r.teacher : "Class " + String.fromCharCode(65 + teachers.indexOf(r.teacher)) };
  }
  return out;
}

// For a Burrow's snapshot reply: {uid: {team, period, teacher, group, tbin?}} for each of its bins,
// heard lately, whose own card says something else. Nothing once the boards agree.
export async function identFor(env, bins, t = now()) {
  const rows = await assigned(env);
  if (!rows.length) return null;
  const byBin = new Map(rows.map((r) => [r.bin, r]));
  const out = {};
  for (const [uid, e] of Object.entries(bins || {})) {
    if (!e || typeof e !== "object" || !isInt(e.ts) || t - e.ts > FRESH_S) continue;
    const card = (e.d && typeof e.d.bin === "object" && e.d.bin) || {};
    const n = isInt(e.bin) ? e.bin : card.bin;
    const r = byBin.get(n);
    if (!r) continue;
    const want = { team: r.team || "Bin " + r.bin, period: r.period, teacher: r.teacher, group: r.grp };
    const has = { team: e.team ?? card.team, period: e.period ?? card.period, teacher: card.teacher, group: card.group };
    if (r.tbin !== null && r.tbin !== undefined) { want.tbin = r.tbin; has.tbin = card.tbin; }     // the teacher's own number for the bin rides along; the Pico's number is never sent
    if (Object.keys(want).some((k) => want[k] !== has[k])) out[uid] = want;
  }
  return Object.keys(out).length ? out : null;
}
