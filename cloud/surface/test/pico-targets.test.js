// Which release a bin should run: the NEWEST instruction wins. A bin's own target (Update this bin)
// counts only when it was set after the one for every bin. Before, a bin's own target always won,
// however old: 2026-12-07..09 eight bins updated one by one to aaaa330 kept that as their own target,
// so "Update every bin" to 694fc6b and then fdeb6a6 passed them by without a word, until each was
// clicked again by hand.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { pendingCode, targetFor } from "../src/picocode.js";
import { applySchema } from "./helpers.js";

const F = (n) => JSON.stringify([{ path: "lib/picolab.py", sha256: n.repeat(64), size: 1 }]);

describe("a bin's target", () => {
  beforeAll(applySchema);

  it("the newest of its own and every bin's", () => {
    const t = { "*": { version: "new", set_at: 200 }, a: { version: "old", set_at: 100 }, b: { version: "pin", set_at: 300 } };
    expect(targetFor(t, "a")).toBe("new");        // own target older than every bin's: every bin's
    expect(targetFor(t, "b")).toBe("pin");        // own target set after: its own (a stepping stone)
    expect(targetFor(t, "c")).toBe("new");        // none of its own
    expect(targetFor({ a: { version: "x", set_at: 5 } }, "a")).toBe("x");
    expect(targetFor({ a: { version: "x", set_at: null }, "*": { version: "y", set_at: 1 } }, "a")).toBe("y");
    expect(targetFor({}, "a")).toBe(null);
  });

  it("a bin updated on its own before is still offered what every bin is asked to run", async () => {
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO pico_releases (version, files, created_at) VALUES ('aaaa330', ?1, 1), ('fdeb6a6', ?2, 2), ('99e3c31', ?3, 3)").bind(F("a"), F("b"), F("c")),
      env.DB.prepare("INSERT OR REPLACE INTO pico_targets (uid, version, set_at) VALUES ('0000000000000001', 'aaaa330', 100), ('*', 'fdeb6a6', 200), ('0000000000000002', '99e3c31', 300)"),
    ]);
    const bins = { "0000000000000001": { d: { code: "aaaa330" } }, "0000000000000002": { d: { code: "aaaa330" } }, "0000000000000003": { d: { code: "aaaa330" } } };
    const got = Object.fromEntries((await pendingCode(env, bins)).map((c) => [c.uid, c.version]));
    expect(got).toEqual({ "0000000000000001": "fdeb6a6", "0000000000000002": "99e3c31", "0000000000000003": "fdeb6a6" });
  });
});
