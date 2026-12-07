import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, createTeam, edgeFetch, get, loginTeam, postJson } from "./helpers.js";

const A = "aaaaaaaaaaaa0042", B = "bbbbbbbbbbbb0043";
const T = () => Math.floor(Date.now() / 1000);
// a bin as a Burrow reports it: the board's own card rides in d.bin
const entry = (bin, card = {}, ts = T()) => ({ ts, clk: "ntp", room: 1, edge: "burrow1", name: "Bin " + bin,
  team: card.team ?? "Bin " + bin, period: card.period ?? null, bin, d: { in_temp_c: 21, bin: { team: "Bin " + bin, bin, ...card } } });

async function snapshot(extra = {}, edge = "burrow1") {
  const body = { edge, room: 1, ts: T(), clk: "ntp", bins: {}, status: {}, ...extra };
  const r = await edgeFetch(edge, "/v1/edge/snapshot", { method: "POST", body: JSON.stringify(body) });
  expect(r.status).toBe(200);
  return r.json();
}

describe("the class lists (which team has which Pico)", () => {
  let teacher, teamCookie;
  const post = (body, cookie = teacher) => postJson("/api/admin/classes", body, { cookie });
  const row = (teacher_, period, grp, team, bin = null, tbin = null) => ({ teacher: teacher_, period, grp, team, bin, tbin });
  beforeAll(async () => {
    await applySchema();
    const admin = await bootstrapAdmin();
    const t = await createTeam(admin.cookie, { name: "Mr Soil", role: "teacher", password: "teacher-pass-123" });
    teacher = (await loginTeam(t.team.id, "teacher-pass-123")).cookie;
    const made = await createTeam(admin.cookie, { name: "Dirt Vader", period: 3, bin: 37, room: 1 });
    teamCookie = (await loginTeam(made.team.id, made.passphrase)).cookie;
  });

  it("is for teachers and admins", async () => {
    expect((await get("/api/admin/classes")).status).toBe(401);
    expect((await get("/api/admin/classes", { cookie: teamCookie })).status).toBe(403);
    expect((await post({ action: "save", rows: [row("Sliger", 2, 1, "Worm Guys")] }, teamCookie)).status).toBe(403);
  });

  it("nothing assigned: a snapshot reply carries no cards and /api/now no classes", async () => {
    const s = await snapshot({ bins: { [A]: entry(42) } });
    expect(s.ident).toBeUndefined();
    expect((await (await get("/api/now?x=0")).json()).classes).toEqual({});
  });

  it("saves rows (an import is the same call), with or without a Pico", async () => {
    const r = await post({ action: "save", rows: [
      row("Sliger", 2, 1, "Cucumber Bush"), row("Sliger", 2, 2, "  Wigglers &   Gigglers "), row("Hall", 2, 1, "Soil Keepers", null, 40) ] });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.rows.map((x) => [x.teacher, x.period, x.grp, x.tbin, x.team, x.bin])).toEqual([
      ["Hall", 2, 1, 40, "Soil Keepers", null], ["Sliger", 2, 1, null, "Cucumber Bush", null], ["Sliger", 2, 2, null, "Wigglers & Gigglers", null]]);
    expect(j.picos[42]).toMatchObject({ uid: A, team: "Bin 42" });
  });

  it("refuses rows that make no sense, in words", async () => {
    for (const [bad, say] of [[row("", 2, 1, "x"), /teacher/], [row("Hall", 99, 1, "x"), /period/], [row("Hall", 2, 0, "x"), /group/],
      [row("Hall", 2, 1, "x", 10), /not a Pico number/], [row("Hall", 2, 1, "x", 17), /not a Pico number/], [row("Hall", 2, 1, "x", 120), /not a Pico number/]]) {
      const r = await post({ action: "save", rows: [bad] });
      expect(r.status).toBe(400);
      expect((await r.json()).error).toMatch(say);
    }
  });

  it("a Pico goes to one group only; the refusal names the row that has it", async () => {
    expect((await post({ action: "save", rows: [row("Sliger", 2, 1, "Cucumber Bush", 42)] })).status).toBe(200);
    const r = await post({ action: "save", rows: [row("Hall", 2, 1, "Soil Keepers", 42, 40)] });
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/Pico 42 is in two rows: .*Sliger period 2 group 1/);
    // two rows swap their Picos in one save
    expect((await post({ action: "save", rows: [row("Sliger", 2, 2, "Wigglers & Gigglers", 43)] })).status).toBe(200);
    const sw = await post({ action: "save", rows: [row("Sliger", 2, 1, "Cucumber Bush", 43), row("Sliger", 2, 2, "Wigglers & Gigglers", 42)] });
    expect(sw.status).toBe(200);
    expect((await sw.json()).rows.filter((x) => x.teacher === "Sliger").map((x) => x.bin)).toEqual([43, 42]);
    await post({ action: "save", rows: [row("Sliger", 2, 1, "Cucumber Bush", 42), row("Sliger", 2, 2, "Wigglers & Gigglers", 43)] });
  });

  it("a bin whose own card differs gets its card in its Burrow's snapshot reply, until it agrees", async () => {
    let s = await snapshot({ bins: { [A]: entry(42), [B]: entry(43), cccccccccccc0044: entry(44) } });
    expect(s.ident).toEqual({ [A]: { team: "Cucumber Bush", period: 2, teacher: "Sliger", group: 1 },
      [B]: { team: "Wigglers & Gigglers", period: 2, teacher: "Sliger", group: 2 } });
    // the first board took it
    s = await snapshot({ bins: { [A]: entry(42, { team: "Cucumber Bush", period: 2, teacher: "Sliger", group: 1 }), [B]: entry(43) } });
    expect(Object.keys(s.ident)).toEqual([B]);
    // a bin not heard for a while is left alone
    s = await snapshot({ bins: { [A]: entry(42, { team: "Cucumber Bush", period: 2, teacher: "Sliger", group: 1 }), [B]: entry(43, {}, T() - 3600) } });
    expect(s.ident).toBeUndefined();
    // the team renames itself on the page: the card goes out again
    await post({ action: "save", rows: [row("Sliger", 2, 1, "Banana Bush", 42)] });
    s = await snapshot({ bins: { [A]: entry(42, { team: "Cucumber Bush", period: 2, teacher: "Sliger", group: 1 }) } });
    expect(s.ident[A].team).toBe("Banana Bush");
    // the teacher's own bin number rides on the card; the Pico's number is never part of it
    await post({ action: "save", rows: [row("Sliger", 2, 2, "Wigglers & Gigglers", 43, 7)] });
    s = await snapshot({ bins: { [B]: entry(43) } });
    expect(s.ident[B]).toEqual({ team: "Wigglers & Gigglers", period: 2, teacher: "Sliger", group: 2, tbin: 7 });
    s = await snapshot({ bins: { [A]: entry(42), [B]: entry(43, { team: "Wigglers & Gigglers", period: 2, teacher: "Sliger", group: 2, tbin: 7 }) } });
    expect(Object.keys(s.ident)).toEqual([A]);
    await post({ action: "save", rows: [row("Sliger", 2, 2, "Wigglers & Gigglers", 43)] });
  });

  it("the wall gets the lists by Pico number: the teacher's name signed in, a class letter for everyone else", async () => {
    await post({ action: "save", rows: [row("Hall", 2, 1, "Soil Keepers", 44, 40)] });
    const inn = (await (await get("/api/now?x=1", { cookie: teacher })).json()).classes;
    expect(inn[42]).toEqual({ team: "Banana Bush", period: 2, group: 1, tbin: null, cls: "Sliger" });
    expect(inn[44]).toEqual({ team: "Soil Keepers", period: 2, group: 1, tbin: 40, cls: "Hall" });
    const anon = (await (await get("/api/now?x=2")).json()).classes;
    expect(anon[42].cls).toBe("Class B");
    expect(anon[44].cls).toBe("Class A");
    expect(JSON.stringify(anon)).not.toMatch(/Sliger|Hall/);
    const pub = await (await get("/api/public/now")).json();
    expect(pub.bins[A].team).toBe("Banana Bush");
    expect(pub.bins[A].period).toBe(2);
  });

  it("renames a teacher and deletes a row", async () => {
    expect((await post({ action: "rename_teacher", from: "Hall", to: "Sliger" })).status).toBe(409);
    let j = await (await post({ action: "rename_teacher", from: "Hall", to: "Ms Hall" })).json();
    expect(j.rows.filter((x) => x.teacher === "Ms Hall").length).toBe(1);
    j = await (await post({ action: "delete", teacher: "Ms Hall", period: 2, grp: 1 })).json();
    expect(j.rows.some((x) => x.teacher === "Ms Hall")).toBe(false);
    expect((await post({ action: "nope" })).status).toBe(400);
  });
});
