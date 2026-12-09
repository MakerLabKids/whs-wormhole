// A board's team card holds the teacher's PIN (bin.json "teacher_pin"): never on the wall.
import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, edgeFetch, get } from "./helpers.js";

describe("the teacher's PIN stays off the wall", () => {
  let admin;
  beforeAll(async () => { await applySchema(); admin = await bootstrapAdmin(); });

  it("a push that carries it: /api/now leaves it out, signed in or not", async () => {
    const bins = { pin00000pin00001: { ts: Math.floor(Date.now() / 1000), name: "Bin 44", d: { moist1_pct: 50, bin: { team: "Bin 44", bin: 44, teacher_pin: "2718" } } } };
    const r = await edgeFetch("burrow1", "/v1/edge/snapshot", { method: "POST", body: JSON.stringify({ edge: "burrow1", room: 1, ts: Math.floor(Date.now() / 1000), clk: "ntp", bins, status: {} }) });
    expect(r.status).toBe(200);
    for (const headers of [{}, { cookie: admin.cookie }]) {
      const text = await (await get("/api/now?x=" + Math.random(), headers)).text();
      expect(text).toContain("pin00000pin00001");
      expect(text).not.toContain("2718");
      expect(text).not.toContain("teacher_pin");
      const j = JSON.parse(text);
      expect(j.bins.pin00000pin00001.d.bin).toEqual({ team: "Bin 44", bin: 44 });
    }
  });
});
