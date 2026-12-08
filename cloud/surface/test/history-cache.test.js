// /api/history reads a day at a time and keeps each day in the cache: a second look, at any window
// over the same days, reads nothing from D1.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, get } from "./helpers.js";

describe("chart history, kept by the day", () => {
  beforeAll(applySchema);

  it("a finished day is read once; another window over it comes from the cache", async () => {
    const d0 = Date.UTC(2026, 9, 1) / 1000;                 // 2026-10-01, long finished
    const rows = Array.from({ length: 24 }, (_, i) => env.DB.prepare("INSERT INTO rollups (uid, step, ts, data) VALUES ('hc1', '5m', ?1, ?2)").bind(d0 + 43200 + i * 3600, JSON.stringify({ t: [i, i, i, 1] })));
    await env.DB.batch(rows);                                // 12:00 on the 1st to 11:00 on the 2nd
    let h = await (await get(`/api/history?uid=hc1&from=${d0 + 43200}&to=${d0 + 43200 + 86400}`)).json();
    expect(h.step).toBe("5m");
    expect(h.points.length).toBe(24);
    expect(h.points[0]).toEqual([d0 + 43200, { t: [0, 0, 0, 1] }]);
    await env.DB.prepare("DELETE FROM rollups WHERE uid = 'hc1'").run();
    // a window a second later, and a narrower one: the same days, from the cache, trimmed to the window
    h = await (await get(`/api/history?uid=hc1&from=${d0 + 43201}&to=${d0 + 43201 + 86400}`)).json();
    expect(h.points.length).toBe(23);
    h = await (await get(`/api/history?uid=hc1&from=${d0 + 86400}&to=${d0 + 86400 + 7200}`)).json();
    expect(h.points.map((p) => p[0] - d0)).toEqual([86400, 90000, 93600]);
  });

  it("today is read again after a few minutes, a day to come is never kept", async () => {
    const t = Math.floor(Date.now() / 1000), d = Math.floor(t / 86400) * 86400;
    await env.DB.prepare("INSERT INTO rollups (uid, step, ts, data) VALUES ('hc2', '5m', ?1, '{\"t\":[1,1,1,1]}')").bind(d + 60).run();
    const h = await (await get(`/api/history?uid=hc2&from=${d}&to=${d + 2 * 86400}`)).json();
    expect(h.points.length).toBe(1);
    expect(await caches.default.match(`https://surface.internal/history/hc2/5m/${d + 86400}`)).toBeUndefined();
    const today = await caches.default.match(`https://surface.internal/history/hc2/5m/${d}`);
    expect(today.headers.get("cache-control")).toBe("max-age=300");
  });
});
