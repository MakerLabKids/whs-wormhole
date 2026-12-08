// A bin's PIN for a teacher or admin (src/pin.js): the same answer as the board's own rule.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { pinFor } from "../src/pin.js";
import { applySchema, bootstrapAdmin, createTeam, edgeFetch, get, loginTeam } from "./helpers.js";
import cases from "./fixtures/pins-from-picolab.json";

const T = () => Math.floor(Date.now() / 1000);

describe("a bin's PIN", () => {
  let admin, teacher, team;
  beforeAll(async () => {
    await applySchema();
    admin = await bootstrapAdmin();
    await createTeam(admin.cookie, { name: "Ms PIN", role: "teacher", password: "teacher-pin-123" });
    teacher = (await (await import("./helpers.js")).postJson("/api/login", { name: "Ms PIN", passphrase: "teacher-pin-123" })).headers.get("set-cookie").split(";")[0];
    const made = await createTeam(admin.cookie, { name: "Pin Team", period: 1, bin: 67, room: 1 });
    team = (await loginTeam(made.team.id, made.passphrase)).cookie;
    await edgeFetch("burrow1", "/v1/edge/snapshot", { method: "POST", body: JSON.stringify({ edge: "burrow1", room: 1, ts: T(), clk: "ntp",
      bins: { pinbin1: { ts: T(), d: { name: "The Wrigglers", ip: "192.168.4.16", moist1_pct: 40 } }, pinbin2: { ts: T(), d: { moist1_pct: 40 } } }, status: {} }) });
  });

  it("is worked out exactly as the board does (lib/picolab.py pin_for, " + cases.length + " names and addresses)", () => {
    expect(pinFor("The Wrigglers", "192.168.4.16")).toBe("924");           // the example in picolab's own words
    const wrong = cases.filter(([n, ip, want]) => pinFor(n, ip) !== want);
    expect(wrong).toEqual([]);
  });

  it("a teacher and an admin may look it up; it says what it was worked out from; the look-up is noted", async () => {
    for (const cookie of [teacher, admin.cookie]) {
      const j = await (await get("/api/admin/pin?uid=pinbin1", { cookie })).json();
      expect(j).toMatchObject({ ok: true, uid: "pinbin1", pin: "924", name: "The Wrigglers", ip: "192.168.4.16" });
    }
    const ev = await env.DB.prepare("SELECT text FROM events WHERE kind = 'pin.shown' ORDER BY id").all();
    expect(ev.results.map((r) => r.text)).toEqual(["Ms PIN looked up the PIN of The Wrigglers", "ms-teacher looked up the PIN of The Wrigglers"]);
  });

  it("a team, or nobody signed in, may not", async () => {
    expect((await get("/api/admin/pin?uid=pinbin1", { cookie: team })).status).toBe(403);
    expect((await get("/api/admin/pin?uid=pinbin1")).status).toBe(401);
  });

  it("a bin that has not said its name and address: a plain answer, no guess", async () => {
    const r = await get("/api/admin/pin?uid=pinbin2", { cookie: admin.cookie });
    expect(r.status).toBe(404);
    expect((await r.json()).error).toMatch(/name and address/);
    expect((await get("/api/admin/pin?uid=nosuchbin", { cookie: admin.cookie })).status).toBe(404);
    expect((await get("/api/admin/pin?uid=", { cookie: admin.cookie })).status).toBe(400);
  });
});
