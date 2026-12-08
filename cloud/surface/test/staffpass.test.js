// An admin sets a new password for a teacher who forgot theirs (POST /api/admin/teams/<id>/reset).
import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, createTeam, get, postJson } from "./helpers.js";

const signIn = (name, passphrase) => postJson("/api/login", { name, passphrase });

describe("an admin resets a teacher's password", () => {
  let admin, teacher, teacherCookie;
  beforeAll(async () => {
    await applySchema();
    admin = await bootstrapAdmin();
    teacher = (await createTeam(admin.cookie, { name: "Ms Forgetful", role: "teacher", password: "the-old-one-123" })).team;
    const r = await signIn("Ms Forgetful", "the-old-one-123");
    expect(r.status).toBe(200);
    teacherCookie = r.headers.get("set-cookie").split(";")[0];
  });

  it("to one the admin types: it works at once, the old one does not, and the teacher is signed out everywhere", async () => {
    const r = await postJson(`/api/admin/teams/${teacher.id}/reset`, { password: "brand-new-456" }, { cookie: admin.cookie });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.passphrase).toBeNull();                         // the admin chose it: nothing made up to show
    expect((await signIn("Ms Forgetful", "the-old-one-123")).status).toBe(401);
    expect((await signIn("Ms Forgetful", "brand-new-456")).status).toBe(200);
    expect((await get("/api/me", { cookie: teacherCookie })).status).toBe(401);
  });

  it("or a made-up one when none is typed", async () => {
    const j = await (await postJson(`/api/admin/teams/${teacher.id}/reset`, {}, { cookie: admin.cookie })).json();
    expect(j.passphrase).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
    expect((await signIn("Ms Forgetful", j.passphrase)).status).toBe(200);
  });

  it("refuses one too short, and leaves the password as it was", async () => {
    await postJson(`/api/admin/teams/${teacher.id}/reset`, { password: "keep-this-789" }, { cookie: admin.cookie });
    const r = await postJson(`/api/admin/teams/${teacher.id}/reset`, { password: "short" }, { cookie: admin.cookie });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/at least 8/);
    expect((await signIn("Ms Forgetful", "keep-this-789")).status).toBe(200);
  });

  it("only an admin may", async () => {
    const t = await signIn("Ms Forgetful", "keep-this-789");
    const cookie = t.headers.get("set-cookie").split(";")[0];
    expect((await postJson(`/api/admin/teams/${teacher.id}/reset`, { password: "sneaky-pass-1" }, { cookie })).status).toBe(403);
    expect((await postJson(`/api/admin/teams/${teacher.id}/reset`, { password: "sneaky-pass-1" })).status).toBe(401);
    expect((await signIn("Ms Forgetful", "keep-this-789")).status).toBe(200);
  });
});
