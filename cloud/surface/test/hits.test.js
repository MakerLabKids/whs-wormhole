// Which pages are popular (src/hits.js): counted by day, page and key, never by person.
import { beforeAll, describe, expect, it } from "vitest";
import { cleanPath } from "../src/hits.js";
import { applySchema, bootstrapAdmin, get, postJson } from "./helpers.js";

describe("page views", () => {
  let admin;
  beforeAll(async () => { await applySchema(); admin = await bootstrapAdmin(); });

  it("names a page by its kind, not by which bin", () => {
    expect(cleanPath("/bin/85e0bf30dccbc16a")).toBe("/bin/*");
    expect(cleanPath("/news/bin/u31?x=1#y")).toBe("/news/bin/*");
    expect(cleanPath("/news")).toBe("/news");
    expect(cleanPath("http://evil/x")).toBeNull();
  });

  it("counts views by page and paper; an admin sees the most viewed first", async () => {
    for (let i = 0; i < 3; i++) expect((await postJson("/api/hit", { path: "/news", key: "Class A|2" })).status).toBe(200);
    await postJson("/api/hit", { path: "/news", key: "world" });
    await postJson("/api/hit", { path: "/bin/abc123" });
    await postJson("/api/hit", { path: "/bin/def456" });
    const j = await (await get("/api/admin/pages", { cookie: admin.cookie })).json();
    const by = Object.fromEntries(j.pages.map((p) => [p.path + "|" + p.key, p.n]));
    expect(by["/news|Class A|2"]).toBe(3);
    expect(by["/news|world"]).toBe(1);
    expect(by["/bin/*|"]).toBe(2);
    expect(j.pages[0].n).toBeGreaterThanOrEqual(j.pages[1].n);
    expect((await get("/api/admin/pages")).status).toBe(401);
  });

  it("refuses a page that is not one", async () => {
    expect((await postJson("/api/hit", { path: "javascript:alert(1)" })).status).toBe(400);
  });
});
