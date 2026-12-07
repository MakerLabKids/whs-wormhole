// The database meter (src/meter.js): rows read and written, by kind of request, per day.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { routeName } from "../src/meter.js";
import { applySchema, bootstrapAdmin, edgeFetch, get } from "./helpers.js";

const T = () => Math.floor(Date.now() / 1000);

describe("what the database costs, by kind of request", () => {
  let admin;
  beforeAll(async () => { await applySchema(); admin = await bootstrapAdmin(); });

  it("names a request by its kind, not its ids", () => {
    expect(routeName("POST", "/v1/edge/snapshot")).toBe("POST /v1/edge/snapshot");
    expect(routeName("GET", "/api/admin/castings/20261207T101500-r1-burrow1-ab12cd34")).toBe("GET /api/admin/castings/*");
    expect(routeName("GET", "/v1/edge/shows/" + "a".repeat(64))).toBe("GET /v1/edge/shows/*");
    expect(routeName("POST", "/api/admin/teams/12/reset")).toBe("POST /api/admin/teams/*/reset");
    expect(routeName("GET", "/admin/classes")).toBe("GET page");
    expect(routeName("GET", "/")).toBe("GET page");
  });

  it("counts each kind of request, and work done after the reply", async () => {
    const snap = () => edgeFetch("burrow1", "/v1/edge/snapshot", { method: "POST", body: JSON.stringify({ edge: "burrow1", room: 1, ts: T(), clk: "ntp",
      bins: { meter1: { ts: T(), d: { moist1_pct: 40 } } }, status: {} }) });
    expect((await snap()).status).toBe(200);
    expect((await snap()).status).toBe(200);
    expect((await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      { ts: T(), kind: "note", level: "info", text: "meter test one" }, { ts: T(), kind: "note", level: "info", text: "meter test two" }] }) })).status).toBe(200);
    expect((await get("/api/now?meter=1")).status).toBe(200);
    const j = await (await get("/api/admin/dbcost", { cookie: admin.cookie })).json();
    expect(j.ok).toBe(true);
    const today = j.days[0], by = Object.fromEntries(today.routes.map((r) => [r.route, r]));
    expect(today.day).toBe(new Date().toISOString().slice(0, 10));
    expect(by["POST /v1/edge/snapshot"].n).toBe(2);
    expect(by["POST /v1/edge/snapshot"].rows_written).toBeGreaterThanOrEqual(2);       // the Burrow's own row, twice
    expect(by["POST /v1/edge/events"].rows_written).toBeGreaterThanOrEqual(2);         // two events (and their index entries)
    expect(by["GET /api/now"].n).toBeGreaterThanOrEqual(1);
    expect(by["GET /api/now"].rows_read).toBeGreaterThanOrEqual(1);
    expect(today.rows_written).toBe(today.routes.reduce((a, r) => a + r.rows_written, 0));
    // the dearest first
    const cost = today.routes.map((r) => r.rows_read + r.rows_written);
    expect(cost).toEqual([...cost].sort((a, b) => b - a));
    // asking twice adds nothing twice
    const again = await (await get("/api/admin/dbcost", { cookie: admin.cookie })).json();
    expect(Object.fromEntries(again.days[0].routes.map((r) => [r.route, r.n]))["POST /v1/edge/snapshot"]).toBe(2);
  });

  it("without its table (schema.sql not applied) nothing breaks, and the sums wait", async () => {
    await env.DB.prepare("DROP TABLE db_cost").run();
    expect((await get("/api/now?meter=2")).status).toBe(200);
    const j = await (await get("/api/admin/dbcost", { cookie: admin.cookie })).json();
    expect(j.days).toEqual([]);
    expect(j.note).toMatch(/schema\.sql/);
    await applySchema();
    const k = await (await get("/api/admin/dbcost", { cookie: admin.cookie })).json();
    expect(k.days[0].routes.some((r) => r.route === "GET /api/now")).toBe(true);
  });

  it("is for staff", async () => {
    expect((await get("/api/admin/dbcost")).status).toBe(401);
  });
});
