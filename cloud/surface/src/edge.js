// Burrow -> Surface: /v1/edge/*  (PROTOCOL.md "Burrow -> Surface").
// Auth: Authorization: Bearer <token>; EDGE_TOKENS is a JSON map edge -> token.

import { partsStatements } from "./parts.js";
import { postEvents } from "./alerts.js";
import { chunks, err, hex, isInt, json, now, readJson, safeParse, timingSafeEqual } from "./util.js";
import { rolloutFor } from "./admin.js";
import { authEnrolled, enrol } from "./enrol.js";
import { ackStatements, boardStateStatements, pendingMessages } from "./messages.js";
import { ackShowStatements, edgeShowFile, pendingShows } from "./shows.js";
import { edgeCodeFile, pendingCode } from "./picocode.js";
import { calFor, calStateStatements } from "./cal.js";
import { lidStatements } from "./care.js";
import { identFor } from "./classes.js";
import { addToNews } from "./news.js";

const CASTING_CAP = 8 * 1024 * 1024;   // gz bytes per PUT
const VERIFY_CAP = 40;                 // R2 reads per verify (free Workers: 50 subrequests)
const ROLLUP_CAP = 5000;               // rows per POST
const ROLLUP_ROWS_PER_STMT = 25;       // 4 params each -> 100 bound params (the D1 limit)
const BIN_ROWS_PER_STMT = 12;          // 8 params each
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

// Returns the edge name owning the bearer token, or null. Compared in
// constant time against every configured token so timing says nothing.
export function authEdge(request, env) {
  const h = request.headers.get("authorization") || "";
  if (!h.startsWith("Bearer ")) return null;
  const token = h.slice(7).trim();
  const map = safeParse(env.EDGE_TOKENS, null);
  if (!map || typeof map !== "object" || !token) return null;
  let owner = null;
  for (const [edge, t] of Object.entries(map)) {
    if (typeof t === "string" && t && timingSafeEqual(t, token)) owner = edge;
  }
  return owner;
}

export async function handleEdge(request, env, ctx, path) {
  if (path === "/v1/edge/enrol") return enrol(request, env);       // before auth: the fleet secret is the key
  const edge = authEdge(request, env) || (await authEnrolled(request, env));
  if (!edge) return err(401, "unauthorized");
  const m = request.method;

  if (path === "/v1/edge/ping" && m === "GET") return json({ ok: true, ts: now() });
  if (path === "/v1/edge/snapshot" && m === "POST") return snapshot(request, env, edge);
  if (path === "/v1/edge/events" && m === "POST") return postEvents(request, env, edge, ctx);
  if (path === "/v1/edge/rollups" && m === "POST") return rollups(request, env, edge);
  if (path === "/v1/edge/verify" && m === "POST") return verify(request, env);
  if (path.startsWith("/v1/edge/code/") && m === "GET") return edgeCodeFile(env, path.slice("/v1/edge/code/".length));
  if (path.startsWith("/v1/edge/shows/") && m === "GET") return edgeShowFile(env, path.slice("/v1/edge/shows/".length));
  if (path.startsWith("/v1/edge/rollout/") && m === "GET") return rolloutTarball(env, path.slice("/v1/edge/rollout/".length));
  if (path.startsWith("/v1/edge/castings/")) {
    const id = path.slice("/v1/edge/castings/".length);
    if (m === "PUT") return putCasting(request, env, edge, id);
    return err(405, "method not allowed");
  }
  if (["/v1/edge/ping", "/v1/edge/snapshot", "/v1/edge/events", "/v1/edge/rollups", "/v1/edge/verify"].includes(path)) {
    return err(405, "method not allowed");
  }
  return err(404, "not found");
}

// R2 key: castings/r<room>/<YYYY>/<MM>/<DD>/<id>.jsonl.gz, date from t0 (UTC).
// the tarball a rollout was made from, for the Burrow that was told to move to it
async function rolloutTarball(env, build) {
  if (!/^[0-9a-f]{7,40}$/.test(build)) return err(400, "bad build");
  const obj = await env.CASTINGS.get(`rollouts/${build}.tgz`);
  if (!obj) return err(404, "no tarball for that build");
  return new Response(obj.body, { headers: { "content-type": "application/gzip", "x-sha256": obj.customMetadata?.sha256 || "" } });
}

export function r2Key(room, t0, id) {
  const d = new Date(t0 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `castings/r${room}/${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}/${id}.jsonl.gz`;
}

async function putCasting(request, env, edge, id) {
  if (!ID_RE.test(id)) return err(400, "bad casting id");
  const meta = safeParse(request.headers.get("x-casting-meta"), null);
  if (!meta || typeof meta !== "object") return err(400, "missing or invalid X-Casting-Meta");
  if (meta.id !== undefined && meta.id !== id) return err(400, "meta id does not match path");
  if (typeof meta.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(meta.sha256)) return err(400, "meta.sha256 required");
  if (!isInt(meta.t0)) return err(400, "meta.t0 required");
  // room: from the meta, else from the id prefix r<room>-...
  const room = isInt(meta.room) ? meta.room : Number((id.match(/^r(\d+)-/) || [])[1]);
  if (!isInt(room)) return err(400, "meta.room required");

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > CASTING_CAP) return err(413, "casting too large");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > CASTING_CAP) return err(413, "casting too large");
  if (bytes.byteLength === 0) return err(400, "empty body");

  // Hash only; we never parse the rows here (CPU budget).
  const sha256 = hex(await crypto.subtle.digest("SHA-256", bytes));
  if (!timingSafeEqual(sha256, meta.sha256)) return err(400, "hash mismatch", { sha256 });

  const key = r2Key(room, meta.t0, id);
  await env.CASTINGS.put(key, bytes, {
    httpMetadata: { contentType: "application/gzip" },
    customMetadata: { sha256 },
  });

  // Idempotent upsert: keep the earliest received_at and the first uploader;
  // never touch verified_at here (only the read-back in /verify sets it).
  await env.DB.prepare(
    `INSERT INTO castings (id, room, edge, origin, t0, t1, rows, sha256, size, r2_key, received_at, uploaded_by)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
     ON CONFLICT(id) DO UPDATE SET
       room = excluded.room, edge = excluded.edge, origin = COALESCE(excluded.origin, castings.origin),
       t0 = excluded.t0, t1 = excluded.t1, rows = excluded.rows, sha256 = excluded.sha256,
       size = excluded.size, r2_key = excluded.r2_key,
       received_at = MIN(castings.received_at, excluded.received_at),
       uploaded_by = COALESCE(castings.uploaded_by, excluded.uploaded_by)`,
  ).bind(
    id, room, typeof meta.edge === "string" ? meta.edge : edge, typeof meta.origin === "string" ? meta.origin : null,
    meta.t0, isInt(meta.t1) ? meta.t1 : null, isInt(meta.rows) ? meta.rows : null, sha256,
    bytes.byteLength, key, now(), edge,
  ).run();

  return json({ ok: true, sha256 });
}

async function rollups(request, env, edge) {
  const body = await readJson(request, 4 << 20);
  const casting = typeof body.casting === "string" ? body.casting : null;
  const rows = Array.isArray(body.rows) ? body.rows : null;
  if (!rows) return err(400, "rows required");
  if (rows.length > ROLLUP_CAP) return err(400, `too many rows (max ${ROLLUP_CAP})`);
  for (const r of rows) {
    if (!r || typeof r.uid !== "string" || !r.uid || (r.step !== "5m" && r.step !== "1h") || !isInt(r.ts)
        || !r.data || typeof r.data !== "object") {
      return err(400, "bad rollup row");
    }
  }
  // Each part twice: first the rows that are new (RETURNING tells which: only they go into the
  // newspaper's running sums, so a casting sent again, or by two Burrows, is never counted twice),
  // then the rows already there whose data changed. A row sent again unchanged is not written at all
  // (INSERT OR REPLACE rewrote it, and its index entry, every time).
  const stmts = [], fresh = [];
  for (const part of chunks(rows, ROLLUP_ROWS_PER_STMT)) {
    const values = " VALUES " + part.map(() => "(?, ?, ?, ?)").join(", ");
    const params = [];
    for (const r of part) params.push(r.uid, r.step, r.ts, JSON.stringify(r.data));
    fresh.push(stmts.length);
    stmts.push(env.DB.prepare("INSERT INTO rollups (uid, step, ts, data)" + values + " ON CONFLICT (uid, step, ts) DO NOTHING RETURNING uid, step, ts, data").bind(...params));
    stmts.push(env.DB.prepare("INSERT INTO rollups (uid, step, ts, data)" + values
      + " ON CONFLICT (uid, step, ts) DO UPDATE SET data = excluded.data WHERE rollups.data IS NOT excluded.data").bind(...params));
  }
  // Stamp the casting if we know it (a no-op UPDATE when we do not).
  if (casting) stmts.push(env.DB.prepare("UPDATE castings SET rollups_at = ?1 WHERE id = ?2 AND rollups_at IS NULL").bind(now(), casting));
  const res = stmts.length ? await env.DB.batch(stmts) : [];
  const added = fresh.flatMap((i) => res[i].results || []);
  if (added.length) {
    try { await addToNews(env, edge, added); } catch (e) { console.log("news sums: " + e.message); }
  }
  return json({ ok: true, n: rows.length });
}

// Read-back verification: fetch each object from R2, hash it, compare with
// the stored sha256, and only then stamp verified_at.
async function verify(request, env) {
  const body = await readJson(request);
  const ids = Array.isArray(body.ids) ? body.ids : null;
  if (!ids) return err(400, "ids required");
  if (ids.length > VERIFY_CAP) return err(400, `too many ids (max ${VERIFY_CAP})`);
  if (!ids.every((x) => typeof x === "string" && ID_RE.test(x))) return err(400, "bad id");

  const verified = [], rollupsDone = [], missing = [];
  if (ids.length === 0) return json({ verified, rollups: rollupsDone, missing });

  const { results } = await env.DB.prepare(
    `SELECT id, sha256, r2_key, rollups_at, verified_at FROM castings WHERE id IN (${ids.map(() => "?").join(",")})`,
  ).bind(...ids).all();
  const rows = new Map(results.map((r) => [r.id, r]));

  const checks = ids.map(async (id) => {
    const row = rows.get(id);
    if (!row) return { id, ok: false };
    const obj = await env.CASTINGS.get(row.r2_key);
    if (!obj) return { id, row, ok: false };
    const sha = hex(await crypto.subtle.digest("SHA-256", await obj.arrayBuffer()));
    return { id, row, ok: timingSafeEqual(sha, row.sha256) };
  });
  const stamps = [];
  const ts = now();
  for (const c of await Promise.all(checks)) {
    if (c.row?.rollups_at) rollupsDone.push(c.id);
    if (!c.ok) { missing.push(c.id); continue; }
    verified.push(c.id);
    if (!c.row.verified_at) stamps.push(env.DB.prepare("UPDATE castings SET verified_at = ?1 WHERE id = ?2 AND verified_at IS NULL").bind(ts, c.id));
  }
  if (stamps.length) await env.DB.batch(stamps);
  return json({ verified, rollups: rollupsDone, missing });
}

const REPEAT_S = 600;
const repeats = new Map();      // "m:<uid>" | "s:<uid>" | "r:<uid>" -> {val, at}: what was last put through, per running Worker
export function forgetRepeats() { repeats.clear(); }

async function snapshot(request, env, edge) {
  const body = await readJson(request, 2 << 20);
  // A token may only speak for its own Burrow.
  if (body.edge !== edge) return err(403, "edge does not match token");
  const ts = isInt(body.ts) ? body.ts : now();
  const bins = body.bins && typeof body.bins === "object" ? body.bins : {};
  const roster = Array.isArray(body.roster) ? body.roster.filter((r) => r && typeof r.uid === "string" && r.uid) : null;
  const t = now();

  const stmts = [
    env.DB.prepare(
      `INSERT INTO edges (edge_id, room, ts, clk, snapshot, status, roster_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT(edge_id) DO UPDATE SET
         room = excluded.room, ts = excluded.ts, clk = excluded.clk, snapshot = excluded.snapshot,
         status = excluded.status, roster_at = COALESCE(excluded.roster_at, edges.roster_at),
         updated_at = excluded.updated_at`,
    ).bind(edge, isInt(body.room) ? body.room : null, ts, typeof body.clk === "string" ? body.clk : null,
      JSON.stringify(bins), JSON.stringify(body.status ?? {}), roster ? t : null, t),
  ];
  if (roster && roster.length) {
    for (const part of chunks(roster, BIN_ROWS_PER_STMT)) {
      const sql = "INSERT INTO bins (uid, name, team, period, bin, room, first_seen, last_seen) VALUES "
        + part.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ")
        + ` ON CONFLICT(uid) DO UPDATE SET
             name = COALESCE(excluded.name, bins.name), team = COALESCE(excluded.team, bins.team),
             period = COALESCE(excluded.period, bins.period), bin = COALESCE(excluded.bin, bins.bin),
             room = COALESCE(excluded.room, bins.room), last_seen = MAX(COALESCE(bins.last_seen, 0), excluded.last_seen)`;
      const params = [];
      for (const r of part) {
        const seen = isInt(bins[r.uid]?.ts) ? bins[r.uid].ts : ts;
        params.push(r.uid, r.name ?? null, r.team ?? null, isInt(r.period) ? r.period : null,
          isInt(r.bin) ? r.bin : null, isInt(r.room) ? r.room : null, seen, seen);
      }
      stmts.push(env.DB.prepare(sql).bind(...params));
    }
  }
  // the Bins' acks for website messages ride in their data; the reply lists what is still waiting.
  // A board repeats the same acks and the same screen state on every push: what this running
  // Worker already put through in the last REPEAT_S is not sent to D1 again (it was three
  // look-ups per board per Burrow per minute, all day, to change nothing).
  const fresh = [];
  const news = (kind, obj, pick) => {
    const out = {};
    for (const uid of Object.keys(obj || {})) {
      const v = pick(obj[uid]);
      if (v === undefined) continue;
      const key = kind + uid, val = JSON.stringify(v), had = repeats.get(key);
      if (had && had.val === val && t - had.at < REPEAT_S && t >= had.at) continue;
      fresh.push([key, val]);
      out[uid] = obj[uid];
    }
    return out;
  };
  stmts.push(...ackStatements(env, news("m:", bins, (e) => e?.d?.msg_seq), t));
  stmts.push(...boardStateStatements(env, news("s:", body.messages_state && typeof body.messages_state === "object" ? body.messages_state : {}, (s) => (s && typeof s === "object" ? [s.rev, s.slots] : undefined)), edge, t));
  stmts.push(...ackShowStatements(env, news("r:", bins, (e) => e?.d?.shows_rev), t));          // the boards' shows_rev
  stmts.push(...calStateStatements(env, body.cal_state, edge, t));   // the boards' corrections and calibration points
  stmts.push(...lidStatements(env, news("l:", bins, (e) => (isInt(e?.d?.lid_last) ? [e.d.lid_last, e.d.lid_secs ?? null, e.d.lid_open ?? 0] : undefined))));   // the lid came off
  stmts.push(...(await partsStatements(env, bins, t).catch(() => [])));   // a part answering for the first time on a bin
  await env.DB.batch(stmts);
  if (repeats.size > 5000) repeats.clear();
  for (const [key, val] of fresh) repeats.set(key, { val, at: t });   // only once D1 has taken them
  const reply = { ok: true, messages: await pendingMessages(env), shows: await pendingShows(env), code: await pendingCode(env, bins) };
  const upd = await rolloutFor(env, edge, body.status, t);
  if (upd) reply.update_to = upd;           // this Burrow's turn: download, verify, install, report
  const cal = await calFor(env);
  if (cal) reply.cal = cal;                 // a teacher has calibrate mode on: the Burrow hands it to the listed bins
  try {                                     // on its own: a fault here must never cost a Burrow its reply (messages, code updates)
    const ident = await identFor(env, bins, t);
    if (ident) reply.ident = ident;         // bins whose own team card differs from the class lists: the Burrow hands each its card
  } catch (e) {
    console.error("ident failed", e?.message || e);
  }
  return json(reply);
}

