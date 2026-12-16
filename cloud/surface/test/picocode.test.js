import { env, SELF } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, createTeam, edgeFetch, get, loginTeam, postJson, sha256Hex } from "./helpers.js";
import { changedFiles, codePathOk } from "../src/picocode.js";

const COMMIT = "abc1234def5678";
const PKG = { urls: [["fs:main.py", "github:MakerLabKids/whs-wormhole/projects/worm-bin/main.py"],
  ["fs:lib/picolab.py", "github:MakerLabKids/whs-wormhole/lib/picolab.py"],
  ["fs:boot.py", "github:MakerLabKids/whs-wormhole/projects/worm-bin/boot.py"],
  ["fs:index.html", "github:MakerLabKids/whs-wormhole/projects/worm-bin/index.html"]] };
const SRC = { "projects/worm-bin/main.py": "# main v2\n", "lib/picolab.py": "VERSION = '2'\n",
  "projects/worm-bin/boot.py": "# boot\n", "projects/worm-bin/index.html": "<h1>v2</h1>" };

function withGitHub(fn) {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    const m = u.match(/^https:\/\/raw\.githubusercontent\.com\/MakerLabKids\/whs-wormhole\/([0-9a-f]+)\/(.+)$/);
    if (!m) return real(url, init);
    seen.push(m[2]);
    if (m[2] === "projects/worm-bin/package.json") return new Response(JSON.stringify(PKG));
    return SRC[m[2]] != null ? new Response(SRC[m[2]]) : new Response("nf", { status: 404 });
  };
  return fn(seen).finally(() => { globalThis.fetch = real; });
}

const snapshot = async (bins) => {
  const r = await edgeFetch("burrow1", "/v1/edge/snapshot", { method: "POST", body: JSON.stringify({ edge: "burrow1", room: 1, ts: Math.floor(Date.now() / 1000), clk: "ntp", bins, status: {} }) });
  expect(r.status).toBe(200);
  return r.json();
};

describe("Pico code over Wi-Fi: releases and targets", () => {
  let admin, team;
  beforeAll(async () => {
    await applySchema();
    admin = await bootstrapAdmin();
    const made = await createTeam(admin.cookie, { name: "Dirt Vader", period: 3, bin: 7, room: 1 });
    team = (await loginTeam(made.team.id, made.passphrase)).cookie;
  });

  it("the same path rule as the board", () => {
    for (const p of ["main.py", "index.html", "cal.js", "msg.js", "toc.txt", "lib/picolab.py"]) expect(codePathOk(p)).toBe(true);
    for (const p of ["boot.py", "bin.json", "wifi.json", "shows/x.pbm", "lib/../x.py", "/main.py", "lib/a/b.py"]) expect(codePathOk(p)).toBe(false);
  });

  it("a release keeps the commit's code files (never boot.py), admins only", async () => {
    expect((await postJson("/api/admin/pico/release", { commit: COMMIT }, { cookie: team })).status).toBe(403);
    const j = await withGitHub(async (seen) => {
      const r = await postJson("/api/admin/pico/release", { commit: COMMIT }, { cookie: admin.cookie });
      expect(r.status).toBe(200);
      expect(seen).not.toContain("projects/worm-bin/boot.py");
      return r.json();
    });
    expect(j.version).toBe("abc1234");
    expect(j.files.map((f) => f.path)).toEqual(["main.py", "lib/picolab.py", "index.html"]);
    expect(j.files[0].sha256).toBe(await sha256Hex(new TextEncoder().encode("# main v2\n")));
    const r = await edgeFetch("burrow1", `/v1/edge/code/${j.files[1].sha256}`);
    expect(await r.text()).toBe("VERSION = '2'\n");
    expect((await get(`/v1/edge/code/${j.files[1].sha256}`)).status).toBe(401);
  });

  it("nothing is offered until a target is set; one bin, then every bin", async () => {
    const bins = { aaaa0000aaaa0001: { ts: 1, name: "A", d: { code: "old1111" } }, bbbb0000bbbb0002: { ts: 1, name: "B", d: { code: "old1111" } } };
    expect((await snapshot(bins)).code).toEqual([]);
    expect((await postJson("/api/admin/pico/target", { uid: "aaaa0000aaaa0001", version: "nope000" }, { cookie: admin.cookie })).status).toBe(404);
    let r = await postJson("/api/admin/pico/target", { uid: "aaaa0000aaaa0001", version: "abc1234" }, { cookie: admin.cookie });
    expect(r.status).toBe(200);
    let snap = await snapshot(bins);
    expect(snap.code.map((c) => c.uid)).toEqual(["aaaa0000aaaa0001"]);
    expect(snap.code[0].version).toBe("abc1234");
    expect(snap.code[0].files.map((f) => f.path)).toEqual(["main.py", "lib/picolab.py", "index.html"]);
    await postJson("/api/admin/pico/target", { uid: "*", version: "abc1234" }, { cookie: admin.cookie });
    snap = await snapshot(bins);
    expect(snap.code.map((c) => c.uid).sort()).toEqual(["aaaa0000aaaa0001", "bbbb0000bbbb0002"]);
  });

  it("a bin running it, or one where it failed, is not offered it again; status shows each bin", async () => {
    const snap = await snapshot({ aaaa0000aaaa0001: { ts: 2, name: "A", d: { code: "abc1234" } },
      bbbb0000bbbb0002: { ts: 2, name: "B", d: { code: "old1111", code_error: "abc1234: did not confirm in 2 starts" } } });
    expect(snap.code).toEqual([]);
    const st = await (await get("/api/admin/pico", { cookie: admin.cookie })).json();
    expect(st.releases[0]).toMatchObject({ version: "abc1234", files: 3 });
    expect(st.targets.map((t) => t.uid).sort()).toEqual(["*", "aaaa0000aaaa0001"]);
    const b = Object.fromEntries(st.bins.map((x) => [x.uid, x]));
    expect(b.aaaa0000aaaa0001.code).toBe("abc1234");
    expect(b.bbbb0000bbbb0002.error).toMatch(/did not confirm/);
    const r = await postJson("/api/admin/pico/target", { uid: "*", version: null }, { cookie: admin.cookie });
    expect((await r.json()).targets.map((t) => t.uid)).toEqual(["aaaa0000aaaa0001"]);
  });

  it("each bin in the status carries its class: teacher, period, group number, team name", async () => {
    await snapshot({ cccc0000cccc0003: { ts: 3, name: "Bin 41", bin: 41, d: { code: "abc1234" } }, aaaa0000aaaa0001: { ts: 3, name: "A", d: { code: "abc1234" } } });
    const r = await postJson("/api/admin/classes", { action: "save", rows: [
      { teacher: "Mrs. Burkhalter", period: 1, grp: 4, team: "The Living Worm Stones", bin: 41, tbin: 4 }] }, { cookie: admin.cookie });
    expect(r.status).toBe(200);
    const st = await (await get("/api/admin/pico", { cookie: admin.cookie })).json();
    const b = Object.fromEntries(st.bins.map((x) => [x.uid, x]));
    expect(b.cccc0000cccc0003).toMatchObject({ bin: 41, teacher: "Mrs. Burkhalter", period: 1, group: 4, team: "The Living Worm Stones" });
    expect(b.aaaa0000aaaa0001).toMatchObject({ teacher: null, period: null, group: null, team: null });   // in no class
  });

  // ---- only the changed files travel ----
  // what the boards were flashed with (commit 0dd0000): the same main.py and page, an older picolab
  const OLD = { ...SRC, "lib/picolab.py": "VERSION = '1'\n" };
  function withBoth(fn) {
    const real = globalThis.fetch, seen = [];
    globalThis.fetch = async (url, init) => {
      const m = String(url).match(/^https:\/\/raw\.githubusercontent\.com\/MakerLabKids\/whs-wormhole\/([0-9a-f]+)\/(.+)$/);
      if (!m) return real(url, init);
      seen.push(m[1] + ":" + m[2]);
      const src = m[1].startsWith("0dd0000") ? OLD : m[1].startsWith("abc1234") ? SRC : null;
      if (!src) return new Response("nf", { status: 404 });
      if (m[2] === "projects/worm-bin/package.json") return new Response(JSON.stringify(PKG));
      return src[m[2]] != null ? new Response(src[m[2]]) : new Response("nf", { status: 404 });
    };
    return fn(seen).finally(() => { globalThis.fetch = real; });
  }

  it("a board is sent only the files that differ from the commit it reports running", async () => {
    const C = "cccc0000cccc0003", D = "dddd0000dddd0004";
    const bins = { [C]: { ts: 5, name: "C", d: { code: "0dd0000" } }, [D]: { ts: 5, name: "D", d: { code: "fff9999" } } };
    await snapshot(bins);
    await withBoth(async (seen) => {
      for (const uid of [C, D]) expect((await postJson("/api/admin/pico/target", { uid, version: "abc1234" }, { cookie: admin.cookie })).status).toBe(200);
      expect(seen).toContain("0dd0000:lib/picolab.py");          // what C runs was looked up
      expect(seen).toContain("fff9999:projects/worm-bin/package.json");   // D's commit is not on GitHub
    });
    const snap = await snapshot(bins);
    const by = Object.fromEntries(snap.code.map((c) => [c.uid, c]));
    expect(by[C].version).toBe("abc1234");
    expect(by[C].files.map((f) => f.path)).toEqual(["lib/picolab.py"]);
    expect(by[C].files[0].sha256).toBe(await sha256Hex(new TextEncoder().encode("VERSION = '2'\n")));
    expect(by[D].files.map((f) => f.path)).toEqual(["main.py", "lib/picolab.py", "index.html"]);   // unknown start: the whole list
    // the reply a Burrow hands a board stays far under what a board flashed 2026-12-01 can read
    expect(JSON.stringify({ ok: true, ts: 1796700000, edge: "burrow1", room: 1, cloud: true, code: { version: by[C].version, files: by[C].files } }).length).toBeLessThan(600);
    // the baseline is kept, but the page still offers the real release first
    const st = await (await get("/api/admin/pico", { cookie: admin.cookie })).json();
    expect(st.releases.map((r) => r.version)).toEqual(["abc1234", "0dd0000"]);
    expect(st.targets.some((t) => t.version === "0dd0000")).toBe(false);
  });

  it("changedFiles: new files count, a deleted one is left, nothing changed still sends main.py", () => {
    const f = (path, sha) => ({ path, sha256: sha, size: 1 });
    const target = [f("main.py", "a"), f("lib/x.py", "b"), f("lib/new.py", "c")];
    expect(changedFiles(target, [f("main.py", "a"), f("lib/x.py", "OLD"), f("lib/gone.py", "z")]).map((x) => x.path)).toEqual(["lib/x.py", "lib/new.py"]);
    expect(changedFiles(target, target).map((x) => x.path)).toEqual(["main.py"]);
    expect(changedFiles(target, undefined)).toBe(target);
    expect(changedFiles(target, [])).toBe(target);
  });
});
