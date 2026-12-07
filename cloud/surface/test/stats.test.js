import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, edgeFetch, get } from "./helpers.js";

const T = () => Math.floor(Date.now() / 1000);
const ev = (kind, uid, ago = 60) => ({ ts: T() - ago, kind, level: kind === "bin.quiet" ? "warn" : "info", text: kind + " " + uid, data: { uid } });

describe("the wall's 24-hour numbers (/api/now stats)", () => {
  beforeAll(applySchema);

  it("counts drops, bins that dropped, and bins that came back", async () => {
    let j = await (await get("/api/now?a=0")).json();
    expect(j.stats).toEqual({ hours: 24, drops: 0, dropped: 0, recovered: 0 });
    const r = await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      ev("bin.back", "ccc", 500),                                // back with no drop inside the day: not a recovery
      ev("bin.quiet", "aaa", 400), ev("bin.back", "aaa", 300),   // dropped and recovered
      ev("bin.quiet", "bbb", 200),                               // dropped, still gone
      ev("bin.quiet", "ddd", 190), ev("bin.back", "ddd", 180), ev("bin.quiet", "ddd", 100),   // came back, then dropped again
      { ts: T(), kind: "cloud.back", level: "info", text: "x", data: {} },
    ] }) });
    expect(r.status).toBe(200);
    j = await (await get("/api/now?a=1")).json();
    expect(j.stats).toEqual({ hours: 24, drops: 4, dropped: 3, recovered: 1 });
  });
});
