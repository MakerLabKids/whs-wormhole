// The wall's published quick filters (src/filters.js).
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, createTeam, get, loginTeam } from "./helpers.js";

const send = (method, path, body, cookie) => fetchSelf(method, path, body, cookie);
import { SELF } from "cloudflare:test";
function fetchSelf(method, path, body, cookie) {
  return SELF.fetch("https://example.com" + path, { method, body: body ? JSON.stringify(body) : undefined,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) } });
}
const BMP = { root: { type: "group", op: "all", items: [{ f: "air", op: "has" }, { f: "press", op: "none" }] } };
const NESTED = { root: { type: "group", op: "any", items: [{ f: "moist", op: "eq", a: "100" },
  { type: "group", op: "all", not: true, items: [{ f: "burrow", op: "is", a: "burrow1", not: true }, { f: "since", op: "gt", a: 5 }] }] } };

describe("the wall's published quick filters", () => {
  let admin;
  beforeAll(async () => { await applySchema(); admin = await bootstrapAdmin(); });

  it("there are none to start with, and anyone may ask", async () => {
    const j = await (await get("/api/filters")).json();
    expect(j).toEqual({ ok: true, filters: [] });
  });

  it("an admin publishes one; everyone gets it at once; publishing the same name replaces it", async () => {
    let r = await send("POST", "/api/admin/filters", { name: "  Moisture Sensor   NOT Connected ", def: NESTED }, admin.cookie);
    expect(r.status).toBe(200);
    r = await send("POST", "/api/admin/filters", { name: "BMP280", def: BMP }, admin.cookie);
    expect((await r.json()).filters.map((f) => f.name)).toEqual(["BMP280", "Moisture Sensor NOT Connected"]);
    let j = await (await get("/api/filters")).json();
    expect(j.filters.map((f) => f.name)).toEqual(["BMP280", "Moisture Sensor NOT Connected"]);
    // the tree comes back as it went in: nesting, NOT on a group and on a condition
    const m = j.filters[1].def.root;
    expect(m.op).toBe("any");
    expect(m.items[1]).toMatchObject({ type: "group", op: "all", not: true });
    expect(m.items[1].items[0]).toEqual({ f: "burrow", op: "is", a: "burrow1", b: "", not: true });
    expect(m.items[1].items[1]).toEqual({ f: "since", op: "gt", a: "5", b: "", not: false });
    r = await send("POST", "/api/admin/filters", { name: "BMP280", def: { root: { type: "group", op: "all", items: [{ f: "air", op: "has" }] } } }, admin.cookie);
    j = await (await get("/api/filters")).json();
    expect(j.filters.length).toBe(2);
    expect(j.filters[0].def.root.items.length).toBe(1);
  });

  it("an admin removes one", async () => {
    const r = await send("DELETE", "/api/admin/filters?name=" + encodeURIComponent("BMP280"), null, admin.cookie);
    expect((await r.json()).filters.map((f) => f.name)).toEqual(["Moisture Sensor NOT Connected"]);
    expect((await (await get("/api/filters")).json()).filters.length).toBe(1);
  });

  it("refuses what is not a filter, and anyone who is not an admin", async () => {
    const bad = async (body) => (await send("POST", "/api/admin/filters", body, admin.cookie)).status;
    expect(await bad({ name: "", def: BMP })).toBe(400);
    expect(await bad({ name: "x".repeat(61), def: BMP })).toBe(400);
    expect(await bad({ name: "no tree" })).toBe(400);
    expect(await bad({ name: "a condition at the top", def: { root: { f: "air", op: "has" } } })).toBe(400);
    expect(await bad({ name: "odd group", def: { root: { type: "group", op: "xor", items: [] } } })).toBe(400);
    expect(await bad({ name: "odd field", def: { root: { type: "group", op: "all", items: [{ f: "air; DROP", op: "has" }] } } })).toBe(400);
    let deep = { f: "air", op: "has" };
    for (let i = 0; i < 9; i++) deep = { type: "group", op: "all", items: [deep] };
    expect(await bad({ name: "too deep", def: { root: deep } })).toBe(400);
    expect((await send("POST", "/api/admin/filters", { name: "x", def: BMP })).status).toBe(401);
    const made = await createTeam(admin.cookie, { name: "Filter Team", period: 1, bin: 31, room: 1 });
    const team = await loginTeam(made.team.id, made.passphrase);
    expect((await send("POST", "/api/admin/filters", { name: "x", def: BMP }, team.cookie)).status).toBe(403);
    expect((await (await get("/api/filters")).json()).filters.length).toBe(1);
  });

  it("without its table (schema.sql not applied): none, and nothing breaks", async () => {
    await send("DELETE", "/api/admin/filters?name=" + encodeURIComponent("Moisture Sensor NOT Connected"), null, admin.cookie);
    await env.DB.prepare("DROP TABLE wall_filters").run();
    await caches.default.delete("https://surface.internal/wall-filters");
    expect(await (await get("/api/filters")).json()).toEqual({ ok: true, filters: [] });
    await applySchema();
  });
});
