import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, edgeFetch, get } from "./helpers.js";

const T = () => Math.floor(Date.now() / 1000);
const ev = (kind, uid, ago = 60) => ({ ts: T() - ago, kind, level: kind === "bin.quiet" ? "warn" : "info", text: kind + " " + uid, data: { uid } });

describe("the wall's 24-hour numbers (/api/now stats)", () => {
  beforeAll(applySchema);

  it("counts drops, bins that dropped, and bins that came back", async () => {
    let j = await (await get("/api/now?a=0")).json();
    expect(j.stats).toEqual({ hours: 24, drops: 0, dropped: 0, recovered: 0, dropped_uids: [], recovered_uids: [] });
    const r = await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      ev("bin.back", "ccc", 500),                                // back with no drop inside the day: not a recovery
      ev("bin.quiet", "aaa", 400), ev("bin.back", "aaa", 300),   // dropped and recovered
      ev("bin.quiet", "bbb", 200),                               // dropped, still gone
      ev("bin.quiet", "ddd", 190), ev("bin.back", "ddd", 180), ev("bin.quiet", "ddd", 100),   // came back, then dropped again
      { ts: T(), kind: "cloud.back", level: "info", text: "x", data: {} },
    ] }) });
    expect(r.status).toBe(200);
    j = await (await get("/api/now?a=1")).json();
    expect(j.stats).toMatchObject({ hours: 24, drops: 4, dropped: 3, recovered: 1, recovered_uids: ["aaa"] });
    expect([...j.stats.dropped_uids].sort()).toEqual(["aaa", "bbb", "ddd"]);
  });

  it("the boards' own log lines (kind bin.log) can be listed alone, or left out", async () => {
    const admin = await bootstrapAdmin();
    const r = await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      { ts: T() - 5, kind: "bin.log", level: "info", text: "Bin 67 [  12s] code: update b3362fa offered", data: { uid: "aaa", bin: 67 } },
      { ts: T() - 4, kind: "bin.log", level: "info", text: "Bin 67 [  15s] code: fetched lib/picolab.py", data: { uid: "aaa", bin: 67 } },
    ] }) });
    expect(r.status).toBe(200);
    const only = await (await get("/api/admin/events?kind=bin.log", { cookie: admin.cookie })).json();
    expect(only.events.map((e) => e.text)).toEqual(["Bin 67 [  15s] code: fetched lib/picolab.py", "Bin 67 [  12s] code: update b3362fa offered"]);
    const rest = await (await get("/api/admin/events?not=bin.log", { cookie: admin.cookie })).json();
    expect(rest.events.length).toBeGreaterThan(0);
    expect(rest.events.some((e) => e.kind === "bin.log")).toBe(false);
    // and they do not count as drops
    expect((await (await get("/api/now?a=2")).json()).stats.drops).toBe(4);
  });
});
