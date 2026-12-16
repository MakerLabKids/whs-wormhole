import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, createTeam, edgeFetch, get, loginTeam, postJson } from "./helpers.js";
import { checkDay } from "../src/care.js";

const today = () => new Date().toISOString().slice(0, 10);

describe("Feeding and weighing (/api/care)", () => {
  let admin, teacher, team40, team41;
  const post = (body, cookie) => postJson("/api/care", body, { cookie });
  beforeAll(async () => {
    await applySchema();
    admin = (await bootstrapAdmin()).cookie;
    const t = await createTeam(admin, { name: "Mrs. B", role: "teacher", password: "teacher-pass-123" });
    teacher = (await loginTeam(t.team.id, "teacher-pass-123")).cookie;
    const a = await createTeam(admin, { name: "Soil Keepers", period: 1, bin: 40, room: 0 });
    team40 = (await loginTeam(a.team.id, a.passphrase)).cookie;
    const b = await createTeam(admin, { name: "Los Worms", period: 1, bin: 31, room: 0 });
    team41 = (await loginTeam(b.team.id, b.passphrase)).cookie;
    await postJson("/api/admin/classes", { action: "save", rows: [
      { teacher: "Mrs. Burkhalter", period: 1, grp: 1, team: "Soil Keepers", bin: 40, tbin: 1 }] }, { cookie: admin });
  });

  it("a day must be a real date, not in the future", () => {
    expect(checkDay("2026-12-16", Date.UTC(2026, 11, 16) / 1000)).toBe("2026-12-16");
    expect(checkDay("2026-02-30", Date.UTC(2026, 11, 16) / 1000)).toBeNull();
    expect(checkDay("2026-12-25", Date.UTC(2026, 11, 16) / 1000)).toBeNull();
    expect(checkDay("16/12/2026")).toBeNull();
  });

  it("a teacher logs a feeding; it carries the bin's class; anyone can read it", async () => {
    const r = await post({ bin: 40, kind: "feed", day: today(), food: "  banana   peel ", grams: 52.34, note: "chopped small" }, teacher);
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.log[0]).toMatchObject({ bin: 40, kind: "feed", food: "banana peel", grams: 52.3, note: "chopped small",
      teacher: "Mrs. Burkhalter", period: 1, grp: 1, team: "Soil Keepers" });
    const pub = await (await get("/api/care?bin=40")).json();
    expect(pub.log.map((x) => x.food)).toEqual(["banana peel"]);
  });

  it("a team logs for its own bin, not another's", async () => {
    expect((await post({ bin: 40, kind: "weigh", day: today(), grams: 1830 }, team40)).status).toBe(200);
    const no = await post({ bin: 40, kind: "feed", day: today(), food: "apple", grams: 10 }, team41);
    expect(no.status).toBe(403);
    expect((await post({ bin: 40, kind: "feed", day: today(), food: "apple", grams: 10 })).status).toBe(401);
  });

  it("refuses what makes no sense, in words", async () => {
    for (const [b, say] of [[{ bin: 10, kind: "feed", day: today(), food: "x", grams: 5 }, /Pico number/],
      [{ bin: 40, kind: "water", day: today(), grams: 5 }, /feed, weigh or condition/],
      [{ bin: 40, kind: "feed", day: "yesterday", food: "x", grams: 5 }, /date/],
      [{ bin: 40, kind: "feed", day: today(), food: "x", grams: 0 }, /grams/],
      [{ bin: 40, kind: "feed", day: today(), food: "", grams: 5 }, /what was fed/]]) {
      const r = await post(b, teacher);
      expect(r.status).toBe(400);
      expect((await r.json()).error).toMatch(say);
    }
  });

  it("the latest feeding and weighing of every bin, for the Classes page", async () => {
    await post({ bin: 40, kind: "feed", day: "2026-01-02", food: "old lettuce", grams: 20 }, teacher);     // an older day: not the latest
    const j = await (await get("/api/care")).json();
    expect(j.latest[40].feed).toMatchObject({ food: "banana peel", grams: 52.3 });
    expect(j.latest[40].weigh).toMatchObject({ grams: 1830, by_name: expect.stringContaining("Soil Keepers") });
    expect(j.latest[31]).toBeUndefined();
  });

  it("worm condition: kids and teacher rate separately; a team never sees the teacher's", async () => {
    expect((await post({ bin: 40, kind: "condition", day: today(), stars: 4, note: "lively, some mites" }, team40)).status).toBe(200);
    const t = await post({ bin: 40, kind: "condition", day: today(), stars: 2, note: "too wet: add paper" }, teacher);
    expect(t.status).toBe(200);
    expect((await t.json()).log.filter((x) => x.kind === "condition").map((x) => [x.rater, x.stars])).toEqual([["teacher", 2], ["kids", 4]]);
    for (const [bad, say] of [[{ stars: 0 }, /1 to 5/], [{ stars: 6 }, /1 to 5/], [{ stars: 3.5 }, /1 to 5/]]) {
      const r = await post({ bin: 40, kind: "condition", day: today(), ...bad }, teacher);
      expect(r.status).toBe(400); expect((await r.json()).error).toMatch(say);
    }
    // the team: its own rating, never the teacher's (its log and the latest)
    const mine = await (await get("/api/care?bin=40", { cookie: team40 })).json();
    expect(mine.log.filter((x) => x.kind === "condition").map((x) => x.rater)).toEqual(["kids"]);
    const tl = (await (await get("/api/care", { cookie: team40 })).json()).latest[40];
    expect(tl.kids).toMatchObject({ stars: 4, note: "lively, some mites" });
    expect(tl.teacher).toBeUndefined();
    expect((await (await get("/api/care?bin=40")).json()).log.some((x) => x.rater === "teacher")).toBe(false);   // signed out: neither
    // the teacher: both
    const all = (await (await get("/api/care", { cookie: teacher })).json()).latest[40];
    expect(all.teacher).toMatchObject({ stars: 2, note: "too wet: add paper", rater: "teacher" });
    expect(all.kids).toMatchObject({ stars: 4 });
  });

  it("the lid coming off, from the bin's own pushes: logged once, its length filled in when it is back on", async () => {
    const t0 = Math.floor(Date.now() / 1000) - 120;
    const snap = (d) => edgeFetch("burrow1", "/v1/edge/snapshot", { method: "POST", body: JSON.stringify({ edge: "burrow1", room: 1, ts: t0 + 120, clk: "ntp",
      bins: { "1ae80a1c8ef28818": { ts: t0 + 120, name: "Bin 40", bin: 40, d: { code: "x", ...d } } }, status: {} }) });
    expect((await snap({ lid_open: 1, lid_n: 1, lid_last: t0 })).status).toBe(200);
    expect((await snap({ lid_open: 1, lid_n: 1, lid_last: t0 })).status).toBe(200);           // the same opening again: one row
    let lids = (await (await get("/api/care?bin=40")).json()).log.filter((x) => x.kind === "lid");
    expect(lids.length).toBe(1);
    expect(lids[0]).toMatchObject({ at: t0, secs: null, by_name: "the bin", team: "Soil Keepers" });
    await snap({ lid_open: 0, lid_n: 1, lid_last: t0, lid_secs: 34 });                       // back on: how long
    lids = (await (await get("/api/care?bin=40")).json()).log.filter((x) => x.kind === "lid");
    expect(lids.map((x) => [x.at, x.secs])).toEqual([[t0, 34]]);
    await snap({ lid_open: 1, lid_n: 2, lid_last: t0 + 60 });                                 // a second time
    const latest = (await (await get("/api/care")).json()).latest[40];
    expect(latest.lid).toMatchObject({ at: t0 + 60 });
    await snap({ lid_open: 1, lid_n: 1, lid_last: t0 - 5 * 86400 });                          // days old (a bin that was off): not logged
    expect((await (await get("/api/care?bin=40")).json()).log.filter((x) => x.kind === "lid").length).toBe(2);
    expect((await postJson("/api/care", { bin: 40, kind: "lid", day: today(), grams: 1 }, { cookie: teacher })).status).toBe(400);   // only the bin says so
  });

  it("deleting: a team only what it logged; a teacher anything", async () => {
    const log = (await (await get("/api/care?bin=40", { cookie: teacher })).json()).log;
    const teams = log.find((x) => x.kind === "weigh"), teachers = log.find((x) => x.food === "banana peel");
    expect((await post({ action: "delete", id: teachers.id }, team40)).status).toBe(403);
    expect((await post({ action: "delete", id: teams.id }, team40)).status).toBe(200);
    expect((await post({ action: "delete", id: teachers.id }, teacher)).status).toBe(200);
    const left = (await (await get("/api/care?bin=40")).json()).log.filter((x) => x.kind === "feed" || x.kind === "weigh").map((x) => x.food);
    expect(left).toEqual(["old lettuce"]);
  });
});
