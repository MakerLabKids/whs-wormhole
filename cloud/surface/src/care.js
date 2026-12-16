// Feeding and weighing: what a class does for its worm bin, logged on the website (the bin's page and
// the Classes page). One row per event: a feeding (what food, how many grams) or a weighing (the whole
// bin's weight, grams), by the Pico's number (the number on the lid, as on the Classes page), with the
// class it was in at the time (teacher, period, group, team), so the log reads right after a change.
//
//   GET  /api/care?bin=40[&limit=100]  that bin's log, newest day first        (anyone: viewing is open)
//   GET  /api/care                     every bin's latest feeding and weighing: {latest: {40: {feed, weigh}}}
//   POST /api/care {bin, kind: "feed"|"weigh", day: "2026-12-16", food, grams, note}     (signed in)
//   POST /api/care {bin, kind: "condition", day, stars: 1-5, note}   how the worms look; rated by the kids (a
//        team) or by a teacher, separately: a teacher's ratings are shown only to teachers and admins
//   POST /api/care {action: "delete", id}
// A teacher or admin logs for any bin; a team for its own bin only, and deletes only what it logged.

import { err, isInt, json, now, readJson } from "./util.js";
import { validBin } from "./classes.js";
import { localDay } from "./news.js";
const LID_FRESH_S = 2 * 86400;             // a lid opening older than this in a push is old news, already logged

const FOOD_MAX = 40, NOTE_MAX = 120, LIMIT_MAX = 500;
const GRAMS_MAX = 100000;                  // 100 kg: more than any bin with its stand
const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const COLS = "id, bin, kind, day, food, grams, stars, rater, secs, note, teacher, period, grp, team, by_name, by_team, at";
const isStaff = (session) => !!session && (session.role === "teacher" || session.role === "admin");
// a teacher's condition ratings, only for teachers and admins
const seen = (session) => (isStaff(session) ? "1" : "NOT (kind = 'condition' AND rater = 'teacher')");

// "2026-12-16", a real day, not more than a day ahead (time zones) nor more than two years back
export function checkDay(s, t = now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
  if (!m) return null;
  const d = Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000;
  if (new Date(d * 1000).toISOString().slice(0, 10) !== s) return null;
  if (d > t + 86400 * 1.5 || d < t - 86400 * 731) return null;
  return s;
}

function mayLog(session, bin) {
  if (session.role === "teacher" || session.role === "admin") return null;
  if (session.role === "team" && session.team && session.team.bin === bin) return null;
  return err(403, "only a teacher, or the bin's own team, can log for this bin");
}

async function binLog(env, bin, limit, session) {
  return (await env.DB.prepare(`SELECT ${COLS} FROM care WHERE bin = ?1 AND ${seen(session)} ORDER BY day DESC, id DESC LIMIT ?2`).bind(bin, limit).all()).results;
}

// every bin's latest of each: {bin: {feed, weigh, kids, teacher}} (kids / teacher: the condition ratings; within a day the latest logged wins)
export async function latestCare(env, session) {
  const { results } = await env.DB.prepare(
    `SELECT ${COLS} FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY bin, kind, rater ORDER BY day DESC, id DESC) AS rn FROM care WHERE ${seen(session)}) WHERE rn = 1`).all();
  const out = {};
  for (const r of results) (out[r.bin] = out[r.bin] || {})[r.kind === "condition" ? r.rater : r.kind] = r;
  return out;
}

export async function apiCare(request, env, session) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    const q = url.searchParams.get("bin");
    if (q == null) return json({ ok: true, latest: await latestCare(env, session) });
    const bin = Number(q), limit = Math.min(LIMIT_MAX, Math.max(1, Number(url.searchParams.get("limit")) || 100));
    if (!validBin(bin)) return err(400, "bin: a Pico number");
    return json({ ok: true, bin, log: await binLog(env, bin, limit, session) });
  }
  if (request.method !== "POST") return err(405, "method not allowed");
  if (!session) return err(401, "login required");
  const body = await readJson(request, 4096);
  if (!body || typeof body !== "object") return err(400, "a JSON body is needed");
  const by = session.first_name ? `${session.first_name} (${session.team?.name || session.role})` : (session.team?.name || session.role);

  if (body.action === "delete") {
    if (!isInt(body.id)) return err(400, "id required");
    const row = await env.DB.prepare("SELECT bin, by_team FROM care WHERE id = ?1").bind(body.id).first();
    if (!row) return err(404, "no such entry");
    const staff = isStaff(session);
    if (!staff && row.by_team !== session.team?.id) return err(403, "a team deletes only what it logged");
    await env.DB.prepare("DELETE FROM care WHERE id = ?1").bind(body.id).run();
    return json({ ok: true, bin: row.bin, log: await binLog(env, row.bin, 100, session) });
  }

  const bin = Number(body.bin);
  if (!validBin(bin)) return err(400, "bin: a Pico number");
  const denied = mayLog(session, bin);
  if (denied) return denied;
  const kind = body.kind;
  if (kind !== "feed" && kind !== "weigh" && kind !== "condition") return err(400, "kind: feed, weigh or condition");
  const day = checkDay(body.day);
  if (!day) return err(400, "day: a date like 2026-12-16, not in the future");
  let grams = null, stars = null, rater = null;
  if (kind === "condition") {
    stars = Number(body.stars);
    if (!isInt(stars) || stars < 1 || stars > 5) return err(400, "stars: 1 to 5");
    rater = isStaff(session) ? "teacher" : "kids";
  } else {
    grams = Number(body.grams);
    if (!Number.isFinite(grams) || grams <= 0 || grams > GRAMS_MAX) return err(400, "grams: a weight in grams, more than 0");
    grams = Math.round(grams * 10) / 10;
  }
  const food = kind === "feed" ? clean(body.food, FOOD_MAX) : "";
  if (kind === "feed" && !food) return err(400, "food: what was fed (banana peel, coffee grounds...)");
  const note = clean(body.note, NOTE_MAX);
  const c = await env.DB.prepare("SELECT teacher, period, grp, team FROM classes WHERE bin = ?1").bind(bin).first();
  const r = await env.DB.prepare(
    `INSERT INTO care (bin, kind, day, food, grams, stars, rater, note, teacher, period, grp, team, by_name, by_team, at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`).bind(
    bin, kind, day, food || null, grams, stars, rater, note || null, c?.teacher ?? null, c?.period ?? null, c?.grp ?? null, c?.team ?? null,
    by, session.team?.id ?? null, now()).run();
  return json({ ok: true, bin, id: r.meta?.last_row_id ?? null, log: await binLog(env, bin, 100, session) });
}

// The bins' lid openings, from their pushes (the Burrow's snapshot): d.lid_last (unix time the lid came off,
// by the bin's clock) and d.lid_secs (how long, once it is back on). Each opening is one row, written once
// (the partial unique index care_lid); its length is filled in when it comes. Statements for the snapshot batch.
export function lidStatements(env, bins) {
  const out = [];
  for (const uid of Object.keys(bins || {})) {
    const x = bins[uid] || {}, d = x.d || {};
    const bin = Number(x.bin ?? d.bin?.bin), at = d.lid_last;
    if (!validBin(bin) || !isInt(at) || at < now() - LID_FRESH_S || at > now() + 600) continue;
    const secs = isInt(d.lid_secs) && d.lid_secs >= 0 && !d.lid_open ? d.lid_secs : null;
    out.push(env.DB.prepare(
      `INSERT INTO care (bin, kind, day, secs, teacher, period, grp, team, by_name, at)
       SELECT ?1, 'lid', ?2, ?3, c.teacher, c.period, c.grp, c.team, 'the bin', ?4 FROM (SELECT 1) LEFT JOIN classes c ON c.bin = ?1
       ON CONFLICT (bin, at) WHERE kind = 'lid' DO UPDATE SET secs = COALESCE(excluded.secs, care.secs)`).bind(bin, localDay(at), secs, at));
  }
  return out;
}
