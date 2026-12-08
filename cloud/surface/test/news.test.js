// The newspaper's data (src/news.js): each bin's day summed up from the 5-minute rollups.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { dayStart, localDay, newsData, prevDay, summarise } from "../src/news.js";
import { applySchema, get } from "./helpers.js";

describe("the newspaper's data", () => {
  beforeAll(applySchema);

  it("knows the school's days: local midnight, across the clock change", () => {
    expect(localDay(Date.UTC(2026, 11, 8, 4, 59) / 1000)).toBe("2026-12-07");     // 23:59 in New York
    expect(localDay(Date.UTC(2026, 11, 8, 5, 0) / 1000)).toBe("2026-12-08");
    expect(dayStart("2026-12-08")).toBe(Date.UTC(2026, 11, 8, 5) / 1000);         // EST: UTC-5
    expect(dayStart("2026-07-01")).toBe(Date.UTC(2026, 6, 1, 4) / 1000);          // EDT: UTC-4
    expect(dayStart("2026-11-01") - dayStart("2026-10-31")).toBe(86400);
    expect(dayStart("2026-11-02") - dayStart("2026-11-01")).toBe(90000);          // the day the clocks go back is 25 h
    expect(prevDay("2026-03-01")).toBe("2026-02-28");
  });

  it("sums a day: min, average weighted by readings, max and when, glitches counted apart", () => {
    const b = (ts, d) => ({ uid: "u1", ts, data: JSON.stringify(d) });
    const s = summarise([
      b(100, { out_temp_c: [20, 21, 22, 5], moist1_pct: [60, 61, 62, 5], probe_temps_c_0: [19, 19.5, 20, 5] }),
      b(400, { out_temp_c: [22, 23, 25, 10], moist1_pct: [100, 100, 100, 10], probe_temps_c_0: [20, 20.5, 21, 5], probe_temps_c_1: [18, 18.5, 19, 5] }),
      b(700, { in_temp_c: [30, 30, 30, 5], out_temp_c: [1, 1, 1, 5] }),          // a board with both: the inside one
    ]);
    expect(s.u1.air_t).toEqual({ min: 20, avg: Math.round(((21 * 5 + 23 * 10 + 30 * 5) / 20) * 100) / 100, max: 30, n: 20, tmin: 100, tmax: 700, g: 0 });
    expect(s.u1.moist).toEqual({ min: 60, avg: 61, max: 62, n: 5, tmin: 100, tmax: 100, g: 10 });   // the 100 % (a probe off) is a glitch
    expect(s.u1.soil_t.min).toBe(18);
    expect(s.u1.soil_t.n).toBe(15);
  });

  it("serves today and the week; a finished day is summed once and kept", async () => {
    const t = Math.floor(Date.now() / 1000), today = localDay(t), yday = prevDay(today);
    const t0 = dayStart(today), y0 = dayStart(yday);
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('nb1', '5m', ?1, ?2)").bind(t0 + 60, JSON.stringify({ moist1_pct: [70, 71, 72, 5] })),
      env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('nb1', '5m', ?1, ?2)").bind(y0 + 3600, JSON.stringify({ moist1_pct: [40, 41, 42, 5] })),
      env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('nb1', '1h', ?1, ?2)").bind(y0 + 3600, JSON.stringify({ moist1_pct: [1, 1, 1, 5] })),   // not a 5-minute row
    ]);
    const j = await newsData(env, t);
    expect(j.today).toBe(today);
    expect(j.days.length).toBe(7);
    expect(j.days[1]).toBe(yday);
    expect(j.bins.nb1[today].moist.avg).toBe(71);
    expect(j.bins.nb1[yday].moist.avg).toBe(41);
    const kept = await env.DB.prepare("SELECT data FROM bin_days WHERE uid = 'nb1' AND day = ?1").bind(yday).first("data");
    expect(JSON.parse(kept).moist.avg).toBe(41);
    expect(await env.DB.prepare("SELECT COUNT(*) n FROM bin_days WHERE uid = '*'").first("n")).toBe(6);
    // a rollup arriving late for a kept day is not summed again (the day is done)
    await env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('nb1', '5m', ?1, ?2)").bind(y0 + 7200, JSON.stringify({ moist1_pct: [10, 10, 10, 5] })).run();
    expect((await newsData(env, t)).bins.nb1[yday].moist.avg).toBe(41);
  });

  it("is open to anyone, and cached", async () => {
    const r = await get("/api/news");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toMatch(/max-age=600/);
    expect((await r.json()).ok).toBe(true);
  });

  it("serves a bin's screen drawings for its story", async () => {
    await env.DB.prepare("INSERT OR REPLACE INTO show_files (uid, name, sha256, size, frames, w, h, data, set_by, set_at) VALUES ('artbin', 'worm', 'abc', 10, 1, 8, 8, 'UDQKOCA4CgA=', 'x', 1)").run();
    const j = await (await get("/api/news/art?uid=artbin")).json();
    expect(j.files).toEqual([{ name: "worm", data: "UDQKOCA4CgA=" }]);
    expect((await (await get("/api/news/art?uid=nobody1")).json()).files).toEqual([]);
    expect((await get("/api/news/art?uid=")).status).toBe(400);
  });
});
