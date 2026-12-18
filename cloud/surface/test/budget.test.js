// What a request costs in D1 rows. The free plan allows 5 million rows read and 100 thousand rows
// written a day; on 2026-12-07 both ran out and the site went down (see src/viewer.js dropStats,
// src/alerts.js BIN_LOG_NOISE). These tests count the rows the hot requests read and write, with
// tables as full as a busy week makes them, so that a query that reads a whole table shows up here.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index.js";
import { forgetDropIndex, forgetDropStats } from "../src/viewer.js";
import { applySchema, bearer, bootstrapAdmin } from "./helpers.js";

const T = () => Math.floor(Date.now() / 1000);

// env with a DB that adds up meta.rows_read / rows_written of everything run through it
function counting() {
  const tally = { read: 0, written: 0, queries: 0 };
  const raw = new WeakMap();
  const add = (r) => { tally.queries++; tally.read += r?.meta?.rows_read || 0; tally.written += r?.meta?.rows_written || 0; return r; };
  const wrap = (stmt) => {
    const w = {
      bind: (...a) => wrap(stmt.bind(...a)),
      all: async () => add(await stmt.all()),
      run: async () => add(await stmt.run()),
      first: async (col) => { const row = add(await stmt.all()).results[0] ?? null; return col ? (row ? row[col] ?? null : null) : row; },
    };
    raw.set(w, stmt);
    return w;
  };
  const DB = {
    prepare: (sql) => wrap(env.DB.prepare(sql)),
    batch: async (stmts) => (await env.DB.batch(stmts.map((s) => raw.get(s)))).map(add),
  };
  return { tally, env: { ...env, DB } };
}

async function cost(path, init = {}) {
  const c = counting(), ctx = createExecutionContext();
  const res = await worker.fetch(new Request("https://example.com" + path, init), c.env, ctx);
  const body = await res.text();
  await waitOnExecutionContext(ctx);
  return { status: res.status, body, json: () => JSON.parse(body), ...c.tally };
}

const BINS = 50, LOG_LINES = 3000;
const uid = (i) => "e66" + String(i).padStart(5, "0");
const snapshotBody = () => {
  const bins = {}, state = {};
  for (let i = 0; i < BINS; i++) {
    bins[uid(i)] = { ts: T() - 5, clk: "ntp", edge: "burrow1", room: 1, bin: 30 + i, d: { code: "abc1234", shows_rev: 3, msg_seq: { 1: 7 }, bin: { bin: 30 + i, team: "Bin " + (30 + i), period: 1 + (i % 5), teacher: "Ms T", group: i } } };
    state[uid(i)] = { rev: 4, slots: [{ title: "hello", lines: ["a"] }], at: T() - 5 };
  }
  return JSON.stringify({ edge: "burrow1", room: 1, ts: T(), clk: "ntp", bins, status: { version: "x" }, messages_state: state });
};
const post = (body) => ({ method: "POST", body, headers: { ...bearer("burrow1"), "content-type": "application/json" } });

describe("D1 rows per request", () => {
  let admin;
  beforeAll(async () => {
    await applySchema();
    admin = await bootstrapAdmin();
    const t = T(), stmts = [];
    for (let i = 0; i < LOG_LINES; i += 30) {
      const part = Array.from({ length: 30 }, (_, k) => i + k);
      stmts.push(env.DB.prepare("INSERT INTO events (ts, edge, kind, level, text, data, received_at) VALUES " + part.map(() => "(?, 'burrow1', 'bin.log', 'info', ?, NULL, ?)").join(", "))
        .bind(...part.flatMap((n) => [t - 7200 + n, "Bin 40 line " + n, t - 7200 + n])));
    }
    for (let i = 0; i < 20; i++) {
      stmts.push(env.DB.prepare("INSERT INTO events (ts, edge, kind, level, text, data, received_at) VALUES (?1, 'burrow1', ?2, 'warn', 'x', ?3, ?1)")
        .bind(t - 3600 + i, i % 2 ? "bin.back" : "bin.quiet", JSON.stringify({ uid: uid(i % 5) })));
    }
    for (let i = 0; i < BINS; i++) {
      stmts.push(env.DB.prepare("INSERT INTO classes (teacher, period, grp, tbin, team, bin) VALUES ('Ms T', ?1, ?2, NULL, ?3, ?4)").bind(1 + (i % 5), i, "Bin " + (30 + i), 30 + i));
      stmts.push(env.DB.prepare("INSERT INTO messages (uid, slot, seq, title, set_at, delivered_at, result) VALUES (?1, 1, 7, 'hello', ?2, ?2, 'ok')").bind(uid(i), t - 500));
      stmts.push(env.DB.prepare("INSERT INTO show_lists (uid, rev, list, set_at, board_rev, board_at) VALUES (?1, 3, NULL, ?2, 3, ?2)").bind(uid(i), t - 500));
      stmts.push(env.DB.prepare("INSERT INTO alerts (key, edge, text, opened_at, closed_at) VALUES (?1, 'burrow1', 'x', ?2, ?3)").bind("k" + i, t - 900, t - 800));
      stmts.push(env.DB.prepare("INSERT INTO pico_targets (uid, version, set_at) VALUES (?1, 'abc1234', ?2)").bind(uid(i), t - 500));   // every bin told what to run (46 rows live, Dec 2026)
    }
    stmts.push(env.DB.prepare("INSERT INTO pico_targets (uid, version) VALUES ('*', 'abc1234')"));
    await env.DB.batch(stmts);
  });

  it("a Burrow's snapshot: nothing changed, so it reads and writes a handful of rows, not the tables", async () => {
    let r = await cost("/v1/edge/snapshot", post(snapshotBody()));
    expect(r.status).toBe(200);
    r = await cost("/v1/edge/snapshot", post(snapshotBody()));       // the steady state: every minute, from every Burrow
    expect(r.status).toBe(200);
    expect(r.json().ident).toBeUndefined();
    expect(r.written).toBeLessThanOrEqual(2);                        // the Burrow's own row
    expect(r.read).toBeLessThanOrEqual(15);                          // the boards said nothing new: no look-up per board
  });

  it("the wall (/api/now): the events table is not read, however many log lines it holds", async () => {
    let r = await cost("/api/now?budget=1");
    expect(r.status).toBe(200);
    expect(r.json().stats).toMatchObject({ hours: 24, drops: 10, dropped: 5, recovered: 3 });
    expect(r.json().stats.recovered_uids.length).toBe(3);
    expect(r.read).toBeLessThanOrEqual(120);                         // 20 quiet/back events, the Burrows, the class lists at most once
    r = await cost("/api/now?budget=2");                             // the next uncached one: the drop numbers and class lists are remembered
    expect(r.status).toBe(200);
    expect(r.json().stats.drops).toBe(10);
    expect(r.read).toBeLessThanOrEqual(10);
  });

  it("a drop or a return shows on the wall at once (the remembered numbers are forgotten)", async () => {
    const ev = JSON.stringify({ edge: "burrow1", events: [{ ts: T(), kind: "bin.quiet", level: "warn", text: "Bin 99 quiet", data: { uid: "zzz" } }] });
    expect((await cost("/v1/edge/events", post(ev))).status).toBe(200);
    expect((await cost("/api/now?budget=3")).json().stats.drops).toBe(11);
  });

  it("code deployed before schema.sql was applied: no drop numbers, and still no walk through the events", async () => {
    await env.DB.prepare("DROP INDEX events_drops").run();
    forgetDropIndex(); await forgetDropStats();
    const r = await cost("/api/now?budget=4");
    expect(r.status).toBe(200);
    expect(r.json().stats).toBeNull();
    expect(Object.keys(r.json().classes).length).toBe(50);
    expect(r.read).toBeLessThanOrEqual(150);
    await env.DB.prepare("DROP INDEX events_notlog").run();
    const ev = await cost("/api/admin/events?limit=60&not=bin.log", { headers: { cookie: admin.cookie } });
    expect(ev.json().events).toEqual([]);
    expect(ev.json().note).toMatch(/schema\.sql/);
    expect(ev.read).toBeLessThanOrEqual(90);                         // the session, and a look through the list of tables and indexes
    await applySchema();
    forgetDropIndex(); await forgetDropStats();
    expect((await cost("/api/now?budget=5")).json().stats.drops).toBe(11);
  });

  it("the Devices page's event lists read about as many rows as they show", async () => {
    const h = { headers: { cookie: admin.cookie } };
    let r = await cost("/api/admin/events?limit=60&kind=bin.log", h);
    expect(r.json().events.length).toBe(60);
    expect(r.json().events[0].text).toBe("Bin 40 line " + (LOG_LINES - 1));
    expect(r.read).toBeLessThanOrEqual(200);
    // 3000 log lines NEWER than every other event (2026-12-07: 36 thousand show lines on top)
    const t = T(), top = [];
    for (let i = 0; i < 3000; i += 30) {
      top.push(env.DB.prepare("INSERT INTO events (ts, edge, kind, level, text, data, received_at) VALUES " + Array.from({ length: 30 }, () => "(?, 'burrow1', 'bin.log', 'info', 'Bin 41 top', NULL, ?)").join(", "))
        .bind(...Array.from({ length: 30 }, () => [t, t + 5]).flat()));
    }
    await env.DB.batch(top);
    r = await cost("/api/admin/events?limit=60&not=bin.log", h);
    expect(r.read).toBeLessThanOrEqual(200);
    expect(r.json().events.length).toBeGreaterThan(5);
    expect(r.json().events.some((e) => e.kind === "bin.log")).toBe(false);
    const ts = r.json().events.map((e) => e.ts);
    expect(ts).toEqual([...ts].sort((a, b) => b - a));
    r = await cost("/api/admin/alerts", h);
    expect(r.json().closed.length).toBe(50);
    expect(r.read).toBeLessThanOrEqual(120);
  });

  it("a show finishing on a board's screen is not stored (picolab 0.2.7 sent 12 such lines a minute per board)", async () => {
    const n = async () => env.DB.prepare("SELECT COUNT(*) n FROM events").first("n");
    const before = await n();
    const ev = JSON.stringify({ edge: "burrow1", events: [
      { ts: T(), kind: "bin.log", level: "info", text: "Bin 40 [ 312s] worm: 12 of 12 frames in 2400 ms", data: { uid: uid(1), bin: 40 } },
      { ts: T(), kind: "bin.log", level: "info", text: "Bin 40 [ 315s] show: 1 of 1 frames in 3000 ms", data: { uid: uid(1), bin: 40 } },
      { ts: T(), kind: "bin.log", level: "info", text: "Bin 67 [ 318s] TROUBLE: BME280 in (0x76)", data: { uid: uid(1), bin: 67 } },
      { ts: T(), kind: "bin.log", level: "info", text: "Bin 67 [ 318s] screen 2/4: Bin 67 | AIR: 21.5C 40% | PRESS: 1012 hPa | SOIL: 20.1", data: { uid: uid(1), bin: 67 } },
      { ts: T(), kind: "bin.log", level: "info", text: "Bin 67 [ 320s] all parts OK", data: { uid: uid(1), bin: 67 } },
      { ts: T(), kind: "bin.log", level: "info", text: "Bin 40 [ 316s] code: update b3362fa offered", data: { uid: uid(1), bin: 40 } }] });
    const r = await cost("/v1/edge/events", post(ev));
    expect(r.json()).toEqual({ ok: true, n: 1, new: 1, dup: 0, noise: 5 });
    expect(await n()).toBe(before + 1);
  });
});
