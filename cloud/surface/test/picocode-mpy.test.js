// The Pico library compiled (tools/build-mpy.py): <name>.mpy travels with its source, and a release
// whose .mpy was not compiled from that commit's source is refused (a board runs the .mpy).
import { beforeAll, describe, expect, it } from "vitest";
import { changedFiles, codePathOk } from "../src/picocode.js";
import { sha256Hex } from "../src/util.js";
import { applySchema, bootstrapAdmin, postJson } from "./helpers.js";

const enc = (s) => new TextEncoder().encode(s);
const PKG = { urls: [["fs:main.py", "github:MakerLabKids/whs-wormhole/projects/worm-bin/main.py"],
  ["fs:lib/picolab.py", "github:MakerLabKids/whs-wormhole/lib/picolab.py"],
  ["fs:picolab.mpy", "github:MakerLabKids/whs-wormhole/build/mpy/picolab.mpy"]] };

async function repo(source, compiledFrom) {
  return {
    "projects/worm-bin/package.json": JSON.stringify(PKG),
    "projects/worm-bin/main.py": "# main\n",
    "lib/picolab.py": source,
    "build/mpy/picolab.mpy": "MPY:" + compiledFrom,
    "build/mpy/manifest.json": JSON.stringify({ files: { "picolab.mpy": { source: "lib/picolab.py",
      source_sha256: await sha256Hex(enc(compiledFrom)), sha256: await sha256Hex(enc("MPY:" + compiledFrom)) } } }),
  };
}
async function withRepo(files, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const m = String(url).match(/^https:\/\/raw\.githubusercontent\.com\/MakerLabKids\/whs-wormhole\/([0-9a-f]+)\/(.+)$/);
    if (!m) return real(url, init);
    return files[m[2]] != null ? new Response(files[m[2]]) : new Response("nf", { status: 404 });
  };
  try { return await fn(); } finally { globalThis.fetch = real; }
}

describe("the Pico library compiled", () => {
  let admin;
  beforeAll(async () => { await applySchema(); admin = await bootstrapAdmin(); });

  it("<name>.mpy in the top folder is code; nothing else ending so", () => {
    for (const p of ["picolab.mpy", "ota.mpy"]) expect(codePathOk(p)).toBe(true);
    for (const p of ["lib/picolab.mpy", ".mpy", "a-b.mpy", "../x.mpy", "shows/x.mpy"]) expect(codePathOk(p)).toBe(false);
  });

  it("a release whose .mpy was compiled from its own source is made", async () => {
    const r = await withRepo(await repo("VERSION = '3'\n", "VERSION = '3'\n"), () => postJson("/api/admin/pico/release", { commit: "aaaa111" }, { cookie: admin.cookie }));
    expect(r.status).toBe(200);
    expect((await r.json()).files.map((f) => f.path)).toEqual(["main.py", "lib/picolab.py", "picolab.mpy"]);
  });

  it("a release whose .mpy is from older source is refused, and says what to do", async () => {
    const r = await withRepo(await repo("VERSION = '4'\n", "VERSION = '3'\n"), () => postJson("/api/admin/pico/release", { commit: "bbbb222" }, { cookie: admin.cookie }));
    expect(r.status).toBe(409);
    expect((await r.json()).error).toMatch(/picolab\.mpy.*build-mpy/);
    const files = await repo("VERSION = '4'\n", "VERSION = '4'\n");
    delete files["build/mpy/manifest.json"];
    const r2 = await withRepo(files, () => postJson("/api/admin/pico/release", { commit: "cccc333" }, { cookie: admin.cookie }));
    expect(r2.status).toBe(409);
  });

  it("a source that changes takes its compiled one along, even when that came out the same", () => {
    const f = (path, sha) => ({ path, sha256: sha, size: 1 });
    const target = [f("main.py", "m"), f("lib/picolab.py", "P2"), f("picolab.mpy", "C"), f("lib/ota.py", "O")];
    const base = [f("main.py", "m"), f("lib/picolab.py", "P1"), f("picolab.mpy", "C"), f("lib/ota.py", "O")];
    expect(changedFiles(target, base).map((x) => x.path)).toEqual(["lib/picolab.py", "picolab.mpy"]);
    // from a release before compiling: the .mpy is new, so it comes anyway
    expect(changedFiles(target, [f("main.py", "m"), f("lib/picolab.py", "P2"), f("lib/ota.py", "O")]).map((x) => x.path)).toEqual(["picolab.mpy"]);
  });
});
