import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { applySchema, bootstrapAdmin, edgeFetch, get, postJson } from "./helpers.js";
import { BUFFER_ALERT_ROWS, SILENT_S, sameOpal, watchEdges } from "../src/alerts.js";

const T = Math.floor(Date.now() / 1000);

// notifications now run after the reply (ctx.waitUntil): poll for their effect
async function until(cond, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("condition not met in " + ms + " ms");
}

describe("events from Burrows", () => {
  beforeAll(applySchema);

  it("stores a batch and rejects bad ones", async () => {
    let r = await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      { ts: T - 5, kind: "bin.quiet", level: "warn", text: "Dirt Vader (bin 7) silent for 10 min", data: { uid: "abc" } },
      { ts: T - 1, kind: "burrow.start", level: "info", text: "burrow1 v0.1.0 started" },
    ] }) });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, n: 2, new: 2, dup: 0 });
    const rows = (await env.DB.prepare("SELECT edge, kind, level, text, data FROM events ORDER BY id").all()).results;
    expect(rows.length).toBe(2);
    expect(rows[0]).toMatchObject({ edge: "burrow1", kind: "bin.quiet", level: "warn" });
    expect(JSON.parse(rows[0].data)).toEqual({ uid: "abc" });
    r = await edgeFetch("burrow2", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [] }) });
    expect(r.status).toBe(403);
    r = await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [{ kind: "x" }] }) });
    expect(r.status).toBe(400);
  });

  it("an alert-level event opens an alert row (unnotified without ALERT_URL) and a .back closes it", async () => {
    let r = await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      { ts: T, kind: "opal", level: "alert", text: "down 15 min: rebooted the Opal (#1)" }] }) });
    expect((await r.json()).ok).toBe(true);
    await until(async () => (await env.DB.prepare("SELECT COUNT(*) n FROM alerts WHERE closed_at IS NULL").first("n")) === 1);
    let open = (await env.DB.prepare("SELECT key, edge, text, closed_at, notify_error FROM alerts WHERE closed_at IS NULL").all()).results;
    expect(open.length).toBe(1);
    expect(open[0]).toMatchObject({ key: "event:burrow1:opal", edge: "burrow1", notify_error: "no ALERT_URL" });
    // same alert again within 15 min: no second row
    await edgeFetch("burrow1", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow1", events: [
      { ts: T + 60, kind: "opal", level: "alert", text: "down 16 min: rebooted the Opal (#2)" }] }) });
    await new Promise((res) => setTimeout(res, 200));     // let the background notification run
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM alerts").first("n"))).toBe(1);
  });

  it("admin can list events and alerts; teams cannot", async () => {
    const admin = (await bootstrapAdmin()).cookie;
    let r = await get("/api/admin/events?edge=burrow1", { cookie: admin });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.events.length).toBeGreaterThanOrEqual(3);
    expect(j.events[0].data === null || typeof j.events[0].data === "object").toBe(true);
    r = await get("/api/admin/alerts", { cookie: admin });
    const a = await r.json();
    expect(a.notifier).toBe("not configured");
    expect(a.open.length).toBe(1);
    r = await get("/api/admin/alerts");
    expect(r.status).toBe(401);
  });
});

describe("a neighbour reports a dead Burrow", () => {
  beforeAll(applySchema);

  it("opens one alert per dead Burrow however many neighbours report it, and closes on peer.back", async () => {
    for (const who of ["burrow1", "burrow3"]) {
      const r = await edgeFetch(who, "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: who, events: [
        { ts: T, kind: "peer.down", level: "alert", text: "burrow2 unreachable for 30 s (timed out)", data: { peer: "burrow2" } }] }) });
      expect((await r.json()).ok).toBe(true);
    }
    const open = (await env.DB.prepare("SELECT key, edge FROM alerts WHERE closed_at IS NULL AND key LIKE 'edge:%'").all()).results;
    expect(open).toEqual([{ key: "edge:burrow2", edge: "burrow2" }]);
    await edgeFetch("burrow3", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow3", events: [
      { ts: T + 90, kind: "peer.back", level: "info", text: "burrow2 reachable again after 1 min", data: { peer: "burrow2" } }] }) });
    await until(async () => (await env.DB.prepare("SELECT COUNT(*) n FROM alerts WHERE closed_at IS NULL AND key = 'edge:burrow2'").first("n")) === 0);
  });

  it("a bare host in ALERT_URL gets https:// in front", async () => {
    const { alertUrl } = await import("../src/alerts.js");
    expect(alertUrl({ ALERT_URL: "ntfy.sh/wormhole-quincy" })).toBe("https://ntfy.sh/wormhole-quincy");
    expect(alertUrl({ ALERT_URL: " https://ntfy.sh/x " })).toBe("https://ntfy.sh/x");
    expect(alertUrl({ ALERT_URL: "wormhole-quincy" })).toBe("https://ntfy.sh/wormhole-quincy");   // a bare topic (what was in the secret tonight)
    expect(alertUrl({})).toBe(null);
  });
});

describe("silent Burrow watch (the cron)", () => {
  beforeAll(async () => { await applySchema(); await env.DB.prepare("UPDATE alerts SET closed_at = 1 WHERE closed_at IS NULL").run(); });

  it("opens an alert for a silent edge and closes it when it reports again", async () => {
    await env.DB.prepare("INSERT OR REPLACE INTO edges (edge_id, room, ts, clk, snapshot, status, updated_at) VALUES ('burrow2', 2, ?1, 'ntp', '{}', '{}', ?1)").bind(T - SILENT_S - 120).run();
    await env.DB.prepare("INSERT OR REPLACE INTO edges (edge_id, room, ts, clk, snapshot, status, updated_at) VALUES ('burrow3', 3, ?1, 'ntp', '{}', '{}', ?1)").bind(T - 30).run();
    const fine = async () => ({ ok: true, status: 200 });
    let out = await watchEdges(env, T, fine);
    expect(out.silent).toEqual(["burrow2"]);
    expect(out.opened).toEqual(["burrow2"]);
    out = await watchEdges(env, T + 60, fine);           // still silent: no second alert row
    expect(out.opened).toEqual([]);
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM alerts WHERE key = 'edge:burrow2' AND closed_at IS NULL").first("n"))).toBe(1);
    await env.DB.prepare("UPDATE edges SET updated_at = ?1 WHERE edge_id = 'burrow2'").bind(T + 600).run();
    out = await watchEdges(env, T + 610, fine);
    expect(out.closed[0].edge).toBe("burrow2");
    expect(out.closed[0].minutes).toBeGreaterThanOrEqual(9);
    const row = await env.DB.prepare("SELECT closed_at FROM alerts WHERE key = 'edge:burrow2' ORDER BY id DESC").first();
    expect(row.closed_at).toBeTruthy();
  });

  it("a live Burrow whose tunnel answers 530 gets its own alert, closed when the tunnel is back", async () => {
    await env.DB.prepare("UPDATE edges SET updated_at = ?1 WHERE edge_id = 'burrow3'").bind(T + 600).run();   // alive: worth a probe
    const dead = async (env, id) => (id === "burrow3" ? { ok: false, status: 530 } : { ok: true, status: 200 });
    let out = await watchEdges(env, T + 620, dead);
    expect(out.tunnel_down).toEqual(["burrow3"]);
    expect(out.opened).toContain("burrow3:tunnel");
    const open = await env.DB.prepare("SELECT text FROM alerts WHERE key = 'tunnel:burrow3' AND closed_at IS NULL").first();
    expect(open.text).toContain("530");
    out = await watchEdges(env, T + 700, async () => ({ ok: true, status: 200 }));
    expect(out.closed.map((c) => c.edge)).toContain("burrow3:tunnel");
  });
});

describe("a Bin that buffered a lot (the cron)", () => {
  beforeAll(async () => { await applySchema(); await env.DB.prepare("UPDATE alerts SET closed_at = 1 WHERE closed_at IS NULL").run(); });
  const fine = async () => ({ ok: true, status: 200 });
  const snap = (entries) => JSON.stringify(Object.fromEntries(entries.map(([uid, ts, buffered, edge]) =>
    [uid, { name: "Dirt Vader", bin: 37, ts, edge, d: { buffered, bin: { bin: 37 } } }])));
  const put = (edge, room, s) => env.DB.prepare("INSERT OR REPLACE INTO edges (edge_id, room, ts, clk, snapshot, status, updated_at) VALUES (?1, ?2, ?3, 'ntp', ?4, '{}', ?3)")
    .bind(edge, room, T, s).run();

  it("opens one alert from the freshest reading across Burrows, and closes it when the buffer is empty", async () => {
    await put("burrow1", 1, snap([["u37", T - 30, BUFFER_ALERT_ROWS + 20, "burrow1"]]));
    await put("burrow2", 2, snap([["u37", T - 600, 0, "burrow2"]]));          // older news from a peer: ignored
    let out = await watchEdges(env, T, fine);
    expect(out.buffered).toEqual(["u37"]);
    expect(out.opened).toContain("buffer:u37");
    const row = await env.DB.prepare("SELECT edge, text FROM alerts WHERE key = 'buffer:u37' AND closed_at IS NULL").first();
    expect(row.edge).toBe("burrow1");
    expect(row.text).toContain("Dirt Vader (bin 37) kept 80 readings");
    out = await watchEdges(env, T + 60, fine);                                   // still draining: no second row
    expect(out.opened).not.toContain("buffer:u37");
    await put("burrow1", 1, snap([["u37", T + 100, 12, "burrow1"]]));          // part-drained: stays open
    out = await watchEdges(env, T + 110, fine);
    expect(out.closed.map((c) => c.edge)).not.toContain("buffer:u37");
    await put("burrow1", 1, snap([["u37", T + 160, 0, "burrow1"]]));
    out = await watchEdges(env, T + 170, fine);
    expect(out.closed.map((c) => c.edge)).toContain("buffer:u37");
  });

  it("ignores small buffers, stale readings and firmware that does not report a buffer", async () => {
    await put("burrow1", 1, snap([["a", T - 30, 5, "burrow1"], ["b", T - 3600, 500, "burrow1"], ["c", T - 30, null, "burrow1"]]));
    await put("burrow2", 2, "{}");
    const out = await watchEdges(env, T + 200, fine);
    expect(out.buffered).toEqual([]);
  });
});

describe("test alert from the Devices page", () => {
  beforeAll(applySchema);

  it("notify() reports the notifier's answer, and the target is shown masked", async () => {
    const { notify, describeTarget } = await import("../src/alerts.js");
    const real = globalThis.fetch;
    globalThis.fetch = async () => new Response('{"code":40301,"http":403,"error":"forbidden"}', { status: 403 });
    try {
      expect(await notify({ ALERT_URL: "https://ntfy.sh/wormhole-quincy" }, "t", "x"))
        .toEqual({ ok: false, error: 'HTTP 403 {"code":40301,"http":403,"error":"forbidden"}' });
    } finally {
      globalThis.fetch = real;
    }
    // ALERT_TOKEN rides along as a Bearer header; a 5xx is retried once, a 4xx is not
    const calls = [];
    let status = 503;
    globalThis.fetch = async (url, init) => { calls.push({ url, auth: init.headers.Authorization }); return new Response("bad gateway", { status: status++ }); };
    try {
      expect(await notify({ ALERT_URL: "ntfy.sh/t", ALERT_TOKEN: "tk_abc" }, "t", "x", "high", "warning", async () => {}))
        .toEqual({ ok: false, error: "HTTP 504 bad gateway" });
      expect(calls).toEqual([{ url: "https://ntfy.sh/t", auth: "Bearer tk_abc" }, { url: "https://ntfy.sh/t", auth: "Bearer tk_abc" }]);
      calls.length = 0; status = 429;
      await notify({ ALERT_URL: "https://me:pw@ntfy.sh/t" }, "t", "x", "high", "warning", async () => {});
      expect(calls).toEqual([{ url: "https://ntfy.sh/t", auth: "Basic " + btoa("me:pw") }]);
    } finally {
      globalThis.fetch = real;
    }
    // Discord webhooks and Telegram bots get JSON bodies
    const { buildRequest, notifierKind } = await import("../src/alerts.js");
    const d = buildRequest("https://discord.com/api/webhooks/1/abc", {}, "burrow2 down", "burrow2 is not answering");
    expect(d.url).toBe("https://discord.com/api/webhooks/1/abc");
    expect(JSON.parse(d.body)).toEqual({ content: "**burrow2 down**\nburrow2 is not answering" });
    const tg = buildRequest("https://api.telegram.org/botTOK/sendMessage?chat_id=42", {}, "t", "x");
    expect(tg.url).toBe("https://api.telegram.org/botTOK/sendMessage");
    expect(JSON.parse(tg.body)).toEqual({ chat_id: "42", text: "t\nx" });
    expect(notifierKind("https://ntfy.sh/x")).toBe("ntfy");
    expect(describeTarget({ ALERT_URL: "https://discord.com/api/webhooks/1/abc" })).toBe("Discord webhook (38 chars)");
    expect(describeTarget({ ALERT_URL: "https://api.telegram.org/botTOK/sendMessage?chat_id=42" })).toBe("Telegram bot, chat 42");
    const { fingerprint, ntfyAccount } = await import("../src/alerts.js");
    expect(fingerprint("tk_abcdefghijklmnopqrstuvwxyz")).toBe("tk_a…xyz (29 chars)");
    expect(fingerprint(" short ")).toBe("… (5 chars)");
    expect(fingerprint("")).toBe(null);
    const seen = [];
    const fake = async (u, init) => { seen.push([u, init.headers.Authorization]); return new Response(JSON.stringify({ username: "quincy", role: "user", tier: { code: "free", name: "Free" }, stats: { messages: 3, messages_remaining: 247 }, limits: { messages: 250 } }), { status: 200 }); };
    expect(await ntfyAccount({ ALERT_URL: "ntfy.sh/wormhole-quincy", ALERT_TOKEN: "tk_1" }, fake))
      .toEqual({ status: 200, username: "quincy", role: "user", tier: "Free", messages: 3, messages_remaining: 247, messages_limit: 250 });
    expect(seen).toEqual([["https://ntfy.sh/v1/account", "Bearer tk_1"]]);
    expect(await ntfyAccount({ ALERT_URL: "ntfy.sh/x", ALERT_TOKEN: "bad" }, async () => new Response("unauthorized", { status: 401 }))).toEqual({ status: 401, error: "unauthorized" });
    expect(await ntfyAccount({ ALERT_URL: "https://discord.com/api/webhooks/1/a", ALERT_TOKEN: "x" }, fake)).toBe(null);
    expect(describeTarget({ ALERT_URL: "ntfy.sh/wormhole-quincy" })).toBe("https://ntfy.sh/w…ncy (15 chars)");
    expect(describeTarget({ ALERT_URL: "https://ntfy.sh/abc" })).toBe("https://ntfy.sh/… (3 chars)");
    expect(describeTarget({})).toBe(null);
  });

  it("POST /api/admin/alerts/test needs an admin and says what happened", async () => {
    const { cookie } = await bootstrapAdmin();
    let r = await postJson("/api/admin/alerts/test", {});
    expect([401, 403]).toContain(r.status);
    r = await postJson("/api/admin/alerts/test", {}, { cookie });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: false, error: "no ALERT_URL", target: null, auth: "none", stored: { url: "", token: null, account: null } });
  });
});

describe("an open alert nags once a day", () => {
  beforeAll(applySchema);

  it("notifies on open, then once a day while it stays open, and once on close", async () => {
    const { openAlert, closeAlert } = await import("../src/alerts.js");
    const sent = [];
    const real = globalThis.fetch;
    globalThis.fetch = async (u, init) => { sent.push(init.headers.Title); return new Response("ok", { status: 200 }); };
    const env2 = Object.assign(Object.create(env), { ALERT_URL: "https://ntfy.sh/t" });
    try {
      const t0 = 1_800_000_000;
      expect((await openAlert(env2, "edge:nag", "nag", "nag down", "x", "high", "warning", t0)).notified).toBe(true);
      for (const dt of [60, 15 * 60 + 1, 3600, 86399]) {
        expect((await openAlert(env2, "edge:nag", "nag", "nag down", "x", "high", "warning", t0 + dt)).notified).toBe(false);
      }
      expect((await openAlert(env2, "edge:nag", "nag", "nag down", "x", "high", "warning", t0 + 86400)).notified).toBe(true);   // the daily reminder
      expect((await openAlert(env2, "edge:nag", "nag", "nag down", "x", "high", "warning", t0 + 90000)).notified).toBe(false);
      expect((await closeAlert(env2, "edge:nag", "nag back", "y", t0 + 100000)).notified).toBe(true);
      expect(sent).toEqual(["nag down", "still: nag down", "nag back"]);
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe("sameOpal: a follower's provider BSSID against an Opal's station MAC", () => {
  it("matches the Portal's 2.4 and 5 GHz access points, not another Opal", () => {
    expect(sameOpal("94:83:c4:84:d2:0b", "92:83:c4:84:d2:0b")).toBe(true);
    expect(sameOpal("94:83:C4:84:D2:0C", "92:83:c4:84:d2:0b")).toBe(true);
    expect(sameOpal("94:83:c4:85:33:a4", "92:83:c4:84:d2:0b")).toBe(false);
    expect(sameOpal(null, "92:83:c4:84:d2:0b")).toBe(false);
  });
});

describe("re-sent batches and slow notifiers (2026-11-01)", () => {
  beforeAll(async () => { await applySchema(); await env.DB.prepare("UPDATE alerts SET closed_at = 1 WHERE closed_at IS NULL").run(); });

  it("a re-sent batch is stored and alerted once (burrow1 re-sent one ~50 times on 2026-11-01)", async () => {
    const batch = { edge: "burrow3", events: [
      { ts: T - 50, kind: "peer.down", level: "alert", text: "burrow9 unreachable for 30 s (timed out)", data: { peer: "burrow9" } },
      { ts: T - 40, kind: "peer.back", level: "info", text: "burrow9 reachable again after 1 min", data: { peer: "burrow9" } },
      { ts: T - 30, kind: "opal", level: "alert", text: "down 12 min: rebooted the Opal (#1)" }] };
    const count = async () => [await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE edge = 'burrow3'").first("n"),
                               await env.DB.prepare("SELECT COUNT(*) n FROM alerts WHERE edge IN ('burrow3', 'burrow9')").first("n")];
    const had = (await count())[1];                           // alerts the tests above left for burrow3
    let r = await edgeFetch("burrow3", "/v1/edge/events", { method: "POST", body: JSON.stringify(batch) });
    expect(await r.json()).toEqual({ ok: true, n: 3, new: 3, dup: 0 });
    await until(async () => (await count())[1] === had + 2);       // edge:burrow9 (opened, closed) + event:burrow3:opal
    const after = await count();
    for (let i = 0; i < 3; i++) {
      r = await edgeFetch("burrow3", "/v1/edge/events", { method: "POST", body: JSON.stringify(batch) });
      expect(await r.json()).toEqual({ ok: true, n: 3, new: 0, dup: 3 });
    }
    await new Promise((res) => setTimeout(res, 200));
    expect(await count()).toEqual(after);
    // a repeat inside one batch counts once too
    r = await edgeFetch("burrow3", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow3", events: [
      { ts: T - 20, kind: "note", text: "x" }, { ts: T - 20, kind: "note", text: "x" }] }) });
    expect(await r.json()).toEqual({ ok: true, n: 2, new: 1, dup: 1 });
  });

  it("an alert open for over 3 days is listed apart, as how things are", async () => {
    const admin = await bootstrapAdmin();
    const t = Math.floor(Date.now() / 1000);
    await env.DB.prepare("INSERT INTO alerts (key, edge, text, opened_at, last_notified) VALUES ('tunnel:burrow7', 'burrow7', 'tunnel answers 530', ?1, ?1)").bind(t - 34 * 86400).run();
    await env.DB.prepare("INSERT INTO alerts (key, edge, text, opened_at, last_notified) VALUES ('tunnel:burrow8', 'burrow8', 'tunnel answers 530', ?1, ?1)").bind(t - 3600).run();
    const j = await (await get("/api/admin/alerts", { cookie: admin.cookie })).json();
    expect(j.standing.map((x) => x.key)).toContain("tunnel:burrow7");
    expect(j.open.map((x) => x.key)).toContain("tunnel:burrow8");
    expect(j.open.map((x) => x.key)).not.toContain("tunnel:burrow7");
    expect(j.standing.map((x) => x.key)).not.toContain("tunnel:burrow8");
    await env.DB.prepare("UPDATE alerts SET closed_at = ?1 WHERE key IN ('tunnel:burrow7', 'tunnel:burrow8')").bind(t).run();
  });

  it("the router watchdog's good news closes its alert, and opens none (they stayed open for weeks)", async () => {
    const open = async () => env.DB.prepare("SELECT COUNT(*) n FROM alerts WHERE key = 'event:burrow3:opal' AND closed_at IS NULL").first("n");
    await until(async () => (await open()) === 1);           // from the reboot above
    // marked alert by the Burrow (the word "fallback"), but it is the recovery
    let r = await edgeFetch("burrow3", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow3", events: [
      { ts: T - 10, kind: "opal", level: "alert", text: "cable healthy again: Wi-Fi fallback dropped" }] }) });
    expect((await r.json()).new).toBe(1);
    await until(async () => (await open()) === 0);
    await new Promise((res) => setTimeout(res, 150));
    expect(await open()).toBe(0);
    // an alert whose recovery event never came is closed by the minute check once the Burrow reports its link good
    r = await edgeFetch("burrow3", "/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow3", events: [
      { ts: T - 5, kind: "opal", level: "alert", text: "Wi-Fi fallback up via Loki" }] }) });
    await until(async () => (await open()) === 1);
    const t = Math.floor(Date.now() / 1000);
    await env.DB.prepare("INSERT INTO edges (edge_id, room, ts, status, snapshot, updated_at) VALUES ('burrow3', 3, ?1, ?2, '{}', ?1) ON CONFLICT(edge_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at")
      .bind(t, JSON.stringify({ tunnel: { state: "down", wifi_fallback: "up" } })).run();
    await watchEdges(env, t, async () => null);
    expect(await open()).toBe(1);                              // still on its fallback: stays open
    await env.DB.prepare("UPDATE edges SET status = ?1 WHERE edge_id = 'burrow3'").bind(JSON.stringify({ tunnel: { state: "ok", wifi_fallback: "off", upstream: "BYLD" } })).run();
    await watchEdges(env, t, async () => null);
    expect(await open()).toBe(0);
  });

  it("replies before the notifier answers (a slow notifier made the Burrow time out)", async () => {
    const { postEvents } = await import("../src/alerts.js");
    const real = globalThis.fetch;
    let release, calls = 0;
    const gate = new Promise((res) => { release = res; });
    globalThis.fetch = async () => { calls++; await gate; return new Response("ok"); };
    const pending = [];
    const ctx = { waitUntil: (p) => pending.push(p) };
    try {
      const req = new Request("https://x/v1/edge/events", { method: "POST", body: JSON.stringify({ edge: "burrow2", events: [
        { ts: T - 7, kind: "opal", level: "alert", text: "slow notifier test" }] }) });
      const r = await postEvents(req, { ...env, ALERT_URL: "https://ntfy.example/t" }, "burrow2", ctx);
      expect(await r.json()).toEqual({ ok: true, n: 1, new: 1, dup: 0 });   // answered while the notifier still hangs
      expect(pending.length).toBe(1);
      await until(async () => calls === 1);
      release();
      await Promise.all(pending);
    } finally {
      globalThis.fetch = real;
    }
    const row = await env.DB.prepare("SELECT last_notified FROM alerts WHERE key = 'event:burrow2:opal'").first();
    expect(row.last_notified).toBeTruthy();
  });
});
