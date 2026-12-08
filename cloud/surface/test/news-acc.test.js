// The newspaper's running sums (src/news.js addToNews): readings are added up as they arrive, so the
// paper reads a few rows for the week and never the readings themselves.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { dayStart, localDay, newsData } from "../src/news.js";
import { applySchema, edgeFetch } from "./helpers.js";

const send = (edge, rows, casting = "c-" + Math.random().toString(36).slice(2)) =>
  edgeFetch(edge, "/v1/edge/rollups", { method: "POST", body: JSON.stringify({ casting, rows }) });
const r5 = (uid, ts, v) => ({ uid, step: "5m", ts, data: { moist1_pct: [v, v, v, 1] } });
const count = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).first("n"));

describe("the newspaper's running sums", () => {
  beforeAll(applySchema);

  it("adds new readings as they arrive, once each, and the paper reads only the sums", async () => {
    const day = "2026-10-14", at = (h, m = 0) => dayStart(day) + h * 3600 + m * 60;
    expect(await count("SELECT COUNT(*) n FROM news_acc WHERE day = '#since'")).toBe(0);
    let r = await send("burrow1", [r5("ac1", at(9), 50), r5("ac1", at(10), 60), r5("ac2", at(10), 30), { uid: "ac1", step: "1h", ts: at(9), data: { moist1_pct: [1, 1, 1, 1] } }]);
    expect(r.status).toBe(200);
    // the first sums ever note when they began; pretend that was long ago, so this day counts as whole
    expect(await count("SELECT COUNT(*) n FROM news_acc WHERE day = '#since'")).toBe(1);
    await env.DB.prepare("UPDATE news_acc SET acc = '0' WHERE day = '#since'").run();

    // the same casting again (or by another Burrow): nothing counted twice, nothing rewritten
    await send("burrow1", [r5("ac1", at(9), 50), r5("ac1", at(10), 60)]);
    await send("burrow2", [r5("ac1", at(10), 60)]);
    // a reading already there sent with other numbers: the readings table takes it, the sums keep the first
    await send("burrow1", [r5("ac2", at(10), 99)]);
    expect(await env.DB.prepare("SELECT data FROM rollups WHERE uid = 'ac2'").first("data")).toContain("99");
    // another Burrow's new readings for the same day add to its own row
    await send("burrow2", [r5("ac1", at(14, 30), 70)]);
    expect(await count("SELECT COUNT(*) n FROM news_acc WHERE day = ?1", day)).toBe(2);

    // the readings gone: the paper still has the whole day, so it never read them
    await env.DB.prepare("DELETE FROM rollups WHERE uid IN ('ac1', 'ac2')").run();
    const j = await newsData(env, at(15));
    expect(j.today).toBe(day);
    expect(j.bins.ac1[day].moist).toMatchObject({ n: 3, min: 50, max: 70, avg: 60, tmin: at(9), tmax: at(14, 30) });
    expect(j.bins.ac2[day].moist).toMatchObject({ n: 1, min: 30, max: 30 });
    // and the days before, from their sums too (none here): nothing summed the old way, nothing kept
    expect(await count("SELECT COUNT(*) n FROM bin_days")).toBe(0);
  });

  it("splits a batch across midnight into its two days", async () => {
    const d1 = "2026-10-20", d2 = "2026-10-21", mid = dayStart(d2);
    await send("burrow3", [r5("ac3", mid - 300, 40), r5("ac3", mid, 80)]);
    expect(localDay(mid - 300)).toBe(d1);
    const j = await newsData(env, mid + 3600);
    expect(j.bins.ac3[d1].moist.avg).toBe(40);
    expect(j.bins.ac3[d2].moist.avg).toBe(80);
  });

  it("two batches from one Burrow at the same moment: neither's readings are lost", async () => {
    const day = "2026-10-27", t0 = dayStart(day) + 9 * 3600;
    const a = Array.from({ length: 20 }, (_, i) => r5("ac4", t0 + i * 300, 10));
    const b = Array.from({ length: 20 }, (_, i) => r5("ac5", t0 + i * 300, 20));
    await Promise.all([send("burrow1", a), send("burrow1", b)]);
    const j = await newsData(env, t0 + 7200);
    expect(j.bins.ac4[day].moist.n).toBe(20);
    expect(j.bins.ac5[day].moist.n).toBe(20);
  });
});
