// Which parts a bin has ever had (src/parts.js): a part a bin never had is not fitted and no warning;
// one that answered once and stopped is missing.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { forgetParts } from "../src/parts.js";
import { partsCount } from "../src/viewer.js";
import { applySchema, edgeFetch, get } from "./helpers.js";

const T = () => Math.floor(Date.now() / 1000);
const BME_IN = "BME280 in (0x76)", BME_OUT = "BME280 out (0x77)", DS = "DS18B20 bus (GP22)", VL = "VL53L0X compaction (0x29)", MO = "moisture probe (GP26)";
const parts = (ok) => [BME_IN, BME_OUT, MO, VL, DS].map((name) => ({ name, ok: ok.includes(name) }));
const snap = (bins) => edgeFetch("burrow1", "/v1/edge/snapshot", { method: "POST", body: JSON.stringify({ edge: "burrow1", room: 1, ts: T(), clk: "ntp",
  bins: Object.fromEntries(Object.entries(bins).map(([uid, ok]) => [uid, { ts: T(), d: { moist1_pct: 40, parts: parts(ok) } }])), status: {} }) });
const had = async () => (await (await get("/api/now?h=" + Math.random())).json()).parts_had;

describe("the parts a bin has ever had", () => {
  beforeAll(applySchema);

  it("counts: a part never had is not fitted; one had and gone is missing; the two BME280 places are one sensor", () => {
    // as the fleet is: no BME at all, the rest fine
    expect(partsCount(parts([MO, VL, DS]), [MO, VL, DS])).toEqual({ ok: 3, total: 3 });
    // its one BME (at 0x77) stopped
    expect(partsCount(parts([MO, VL, DS]), [BME_OUT, MO, VL, DS])).toEqual({ ok: 3, total: 4 });
    // a BME at 0x77 answering: one air sensor, all good
    expect(partsCount(parts([BME_OUT, MO, VL, DS]), [BME_OUT, MO, VL, DS])).toEqual({ ok: 4, total: 4 });
    // both BMEs: two parts
    expect(partsCount(parts([BME_IN, BME_OUT, MO, VL, DS]), [BME_IN, BME_OUT, MO, VL, DS])).toEqual({ ok: 5, total: 5 });
    // the distance sensor it had stopped
    expect(partsCount(parts([MO, DS]), [MO, VL, DS])).toEqual({ ok: 2, total: 3 });
    // nothing known (the table not there yet): as before, every part counts
    expect(partsCount(parts([MO, VL, DS]), null)).toEqual({ ok: 3, total: 4 });
  });

  it("a snapshot records each part the first time it answers, and /api/now sends what each bin had", async () => {
    forgetParts();
    expect((await snap({ p1: [MO, VL, DS], p2: [BME_OUT, MO, VL, DS] })).status).toBe(200);
    let h = await had();
    expect(h.p1).toEqual([DS, VL, MO].sort());
    expect(h.p2).toEqual([BME_OUT, DS, VL, MO].sort());
    // p2's BME stops: still listed as had (so it is missing, not "not fitted")
    expect((await snap({ p2: [MO, VL, DS] })).status).toBe(200);
    h = await had();
    expect(h.p2).toContain(BME_OUT);
    expect(await env.DB.prepare("SELECT COUNT(*) n FROM bin_parts WHERE uid = 'p2'").first("n")).toBe(4);
  });

  it("a part already known is not written again", async () => {
    const before = await env.DB.prepare("SELECT COUNT(*) n FROM bin_parts").first("n");
    for (let i = 0; i < 3; i++) await snap({ p1: [MO, VL, DS], p2: [BME_OUT, MO, VL, DS] });
    expect(await env.DB.prepare("SELECT COUNT(*) n FROM bin_parts").first("n")).toBe(before);
  });

  it("schema.sql fills it once from the chart history, while it is empty", async () => {
    await env.DB.prepare("DELETE FROM bin_parts").run();
    forgetParts();
    const t = T() - 86400 * 10;
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('old1', '5m', ?1, ?2)").bind(t, JSON.stringify({ out_temp_c: [20, 21, 22, 5], moist1_pct: [40, 40, 40, 5] })),
      env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('old1', '5m', ?1, ?2)").bind(t + 300, JSON.stringify({ moist1_pct: [40, 40, 40, 5], surface_mm: [100, 101, 102, 5] })),
      env.DB.prepare("INSERT OR REPLACE INTO rollups (uid, step, ts, data) VALUES ('old2', '5m', ?1, ?2)").bind(t, JSON.stringify({ moist1_pct: [40, 40, 40, 5], probe_temps_c_0: [20, 20, 20, 5] })),
    ]);
    await applySchema();
    const rows = (await env.DB.prepare("SELECT uid, part, first_ok FROM bin_parts WHERE uid IN ('old1', 'old2') ORDER BY uid, part").all()).results;
    expect(rows.map((r) => r.uid + ":" + r.part)).toEqual(["old1:" + BME_OUT, "old1:" + VL, "old1:" + MO, "old2:" + DS, "old2:" + MO].sort());
    expect(rows.find((r) => r.uid === "old1" && r.part === VL).first_ok).toBe(t + 300);
    // not again once it has rows: a second run reads nothing more in and changes nothing
    await env.DB.prepare("DELETE FROM bin_parts WHERE uid = 'old2'").run();
    await applySchema();
    expect(await env.DB.prepare("SELECT COUNT(*) n FROM bin_parts WHERE uid = 'old2'").first("n")).toBe(0);
  });
});
