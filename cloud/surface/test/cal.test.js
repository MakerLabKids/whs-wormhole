import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, createTeam, edgeFetch, get, loginTeam, postJson } from "./helpers.js";

const UID = "e66118604b7c2b2a", OTHER = "0000000000000bbb";

async function snapshot(extra = {}, edge = "burrow1") {
  const body = { edge, room: 1, ts: Math.floor(Date.now() / 1000), clk: "ntp", bins: {}, status: {}, ...extra };
  const r = await edgeFetch(edge, "/v1/edge/snapshot", { method: "POST", body: JSON.stringify(body) });
  expect(r.status).toBe(200);
  return r.json();
}

describe("calibrate mode (the teacher's Calibrate page)", () => {
  let admin, teacher, teamCookie;
  const cal = (body, cookie = teacher) => postJson("/api/admin/cal", body, { cookie });
  beforeAll(async () => {
    await applySchema();
    admin = await bootstrapAdmin();
    const t = await createTeam(admin.cookie, { name: "Mr Soil", role: "teacher", password: "teacher-pass-123" });
    teacher = (await loginTeam(t.team.id, "teacher-pass-123")).cookie;
    const made = await createTeam(admin.cookie, { name: "Dirt Vader", period: 3, bin: 37, room: 1 });
    teamCookie = (await loginTeam(made.team.id, made.passphrase)).cookie;
    await snapshot({ roster: [{ uid: UID, name: "Dirt Vader", team: "Dirt Vader", period: 3, bin: 37, room: 1 },
      { uid: OTHER, name: "Worm Riders", team: "Worm Riders", period: 2, bin: 38, room: 1 }] });
  });

  it("is for teachers and admins", async () => {
    expect((await get("/api/admin/cal")).status).toBe(401);
    expect((await get("/api/admin/cal", { cookie: teamCookie })).status).toBe(403);
    expect((await cal({ action: "start", uids: "all" }, teamCookie)).status).toBe(403);
    const j = await (await get("/api/admin/cal", { cookie: teacher })).json();
    expect(j.mode).toMatchObject({ mode: "off", session: 0 });
    expect(j.mode.cfg).toMatchObject({ dist_long_mm: 175, dist_short_mm: 50, ice_c: 0, minutes: 30 });
    expect(j.bins.map((b) => b.uid).sort()).toEqual([OTHER, UID].sort());
    expect(j.bins[0].cal).toBeNull();
  });

  it("the teacher changes the numbers; nonsense is refused", async () => {
    let r = await cal({ action: "config", cfg: { dist_long_mm: 182, dist_short_mm: 45, ice_c: 0.5, do: ["dist", "temp", "bogus"] } });
    expect(r.status).toBe(200);
    expect((await r.json()).mode.cfg).toMatchObject({ dist_long_mm: 182, dist_short_mm: 45, ice_c: 0.5, do: ["dist", "temp"], moist_dry_min_v: 1.8 });
    r = await cal({ action: "config", cfg: { dist_short_mm: 175 } });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/short distance/);
    expect((await cal({ action: "config", cfg: { dist_long_mm: "far" } })).status).toBe(400);
    expect((await cal({ action: "config", cfg: { moist_wet_max_v: 2.5 } })).status).toBe(400);
    expect((await (await get("/api/admin/cal", { cookie: teacher })).json()).mode.cfg.dist_long_mm).toBe(182);
  });

  it("nothing rides to the Burrows while the mode is off", async () => {
    expect((await snapshot()).cal).toBeUndefined();
    expect((await cal({ action: "short" })).status).toBe(409);
  });

  it("start needs the bins named; the mode then rides on every Burrow's snapshot reply", async () => {
    expect((await cal({ action: "start" })).status).toBe(400);
    expect((await cal({ action: "start", uids: [] })).status).toBe(400);
    expect((await cal({ action: "start", uids: ["../etc"] })).status).toBe(400);
    const j = await (await cal({ action: "start", uids: [UID] })).json();
    expect(j.mode).toMatchObject({ mode: "base", session: 1, uids: [UID] });
    expect(j.mode.until - j.now).toBeGreaterThan(29 * 60);
    for (const edge of ["burrow1", "burrow2"]) {
      const s = await snapshot({}, edge);
      expect(s.cal).toMatchObject({ session: 1, mode: "base", uids: [UID], cfg: { dist_long_mm: 182, dist_short_mm: 45, ice_c: 0.5, do: ["dist", "temp"] } });
      expect(s.cal.cfg.minutes).toBeUndefined();
      expect(s.cal.until).toBe(j.mode.until);
    }
    expect((await cal({ action: "config", cfg: { dist_long_mm: 170 } })).status).toBe(409);
  });

  it("the short step and back, the same session", async () => {
    expect((await (await cal({ action: "short" })).json()).mode).toMatchObject({ mode: "short", session: 1 });
    expect((await snapshot()).cal.mode).toBe("short");
    expect((await (await cal({ action: "base" })).json()).mode).toMatchObject({ mode: "base", session: 1 });
  });

  it("what the bins report shows on the page", async () => {
    await snapshot({ cal_state: {
      [UID]: { s: 1, mode: "base", data: { distance: { scale: 1, offset: -15.5 }, "28aa000000000001": { scale: 1, offset: -0.44 } },
        pts: { dist_long: 190.5 }, notes: {}, at: 1 },
      [OTHER]: { s: 1, mode: "base", data: {}, pts: {}, notes: { dist_long: "reads 420, the empty bin is 182" }, at: 2 },
      ["x".repeat(80)]: { s: 1 },
    } });
    const j = await (await get("/api/admin/cal", { cookie: teacher })).json();
    const mine = j.bins.find((b) => b.uid === UID), other = j.bins.find((b) => b.uid === OTHER);
    expect(mine).toMatchObject({ bin: 37, period: 3, cal: { session: 1, mode: "base", pts: { dist_long: 190.5 }, data: { distance: { offset: -15.5 } } } });
    expect(other.cal.notes.dist_long).toMatch(/420/);
    expect(j.bins.length).toBe(2);
    // a later report replaces the earlier one
    await snapshot({ cal_state: { [UID]: { s: 1, mode: "short", data: { distance: { scale: 0.93, offset: -2 } }, pts: { dist_long: 190.5, dist_short: 71 }, notes: {} } } });
    const again = (await (await get("/api/admin/cal", { cookie: teacher })).json()).bins.find((b) => b.uid === UID);
    expect(again.cal).toMatchObject({ mode: "short", pts: { dist_short: 71 }, data: { distance: { scale: 0.93 } } });
  });

  it("stop ends it; a new start is a new session, for every bin when asked", async () => {
    expect((await (await cal({ action: "stop" })).json()).mode).toMatchObject({ mode: "off", uids: null });
    expect((await snapshot()).cal).toBeUndefined();
    const j = await (await cal({ action: "start", uids: "all" }, admin.cookie)).json();
    expect(j.mode).toMatchObject({ mode: "base", session: 2, uids: null });
    expect((await snapshot()).cal.uids).toBeUndefined();
    await cal({ action: "stop" });
  });

  it("a rerun names what to calibrate, so a second pass (ice water) leaves the rest alone", async () => {
    expect((await cal({ action: "start", uids: "all", do: [] })).status).toBe(400);
    const j = await (await cal({ action: "start", uids: "all", do: ["temp"] })).json();
    expect(j.mode).toMatchObject({ mode: "base", session: 3 });
    expect(j.mode.cfg.do).toEqual(["temp"]);
    expect((await snapshot()).cal.cfg.do).toEqual(["temp"]);
    await cal({ action: "stop" });
  });

  it("ends by itself when the time is up", async () => {
    await cal({ action: "config", cfg: { minutes: 1 } });
    await cal({ action: "start", uids: "all" });
    const { env } = await import("cloudflare:test");
    await env.DB.prepare("UPDATE cal_mode SET until = ?1 WHERE id = 1").bind(Math.floor(Date.now() / 1000) - 5).run();
    expect((await snapshot()).cal).toBeUndefined();
    expect((await (await get("/api/admin/cal", { cookie: teacher })).json()).mode.mode).toBe("off");
  });
});
