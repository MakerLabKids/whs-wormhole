// Wormhole Surface: the Cloudflare Worker.
//   /v1/edge/*   Burrows (bearer token)          -> edge.js
//   /api/*       viewers + admin (cookie)         -> auth.js, viewer.js, admin.js, messages.js
//   /live/<room> SSE proxied from a Burrow tunnel (open, like the readings)
//   /bluetooth.html needs a login (it changes boards); /admin is the SPA's, its API checks the role
//   everything else: the dashboard SPA from static assets (+ one visits row per HTML page view)

import { handleAdmin } from "./admin.js";
import { watchEdges } from "./alerts.js";
import { changePassword, getSession, listTeams, login, logout, meBody } from "./auth.js";
import { handleEdge } from "./edge.js";
import { apiShows, publicShows } from "./shows.js";
import { apiCare } from "./care.js";
import { apiMessages } from "./messages.js";
import { flushMeter, metered, routeName } from "./meter.js";
import { listFilters } from "./filters.js";
import { apiNews, newsArt } from "./news.js";
import { hit } from "./hits.js";
import { HttpError, err, ipHash, json, now } from "./util.js";
import { apiBins, apiHistory, apiNow, apiPublicNow, publicCors } from "./viewer.js";

export default {
  // cron (wrangler.jsonc triggers): a Burrow that went silent, or came back -> alert
  async scheduled(event, env, ctx) {
    const menv = metered(env, "cron");          // every query is counted by kind of request (meter.js)
    ctx.waitUntil(watchEdges(menv).catch((e) => console.error("watchEdges", e?.stack || e)).then(() => flushMeter(env)).catch(() => {}));
  },
  async fetch(request, env, ctx) {
    try {
      const menv = metered(env, routeName(request.method, new URL(request.url).pathname));
      ctx.waitUntil(flushMeter(env).catch(() => {}));
      return await route(request, menv, ctx);
    } catch (e) {
      if (e instanceof HttpError) return err(e.status, e.message, e.extra);
      console.error("unhandled", e?.stack || e);
      return err(500, "internal error");
    }
  },
};

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith("/v1/edge/")) return handleEdge(request, env, ctx, path);
  if (path.startsWith("/v1/")) return err(404, "not found");
  if (path.startsWith("/api/edge/")) return handleEdgeProxy(request, env, ctx, path);
  if (path.startsWith("/api/")) return handleApi(request, env, ctx, path);
  if (path.startsWith("/live/")) return handleLive(request, env, ctx, path);
  if (path === "/live") return err(404, "not found");
  return handlePage(request, env, ctx, path);
}

async function handleApi(request, env, ctx, path) {
  const m = request.method;
  // Public: the login form needs these before there is a cookie.
  if (path === "/api/teams" && m === "GET") return listTeams(env);
  if (path === "/api/login" && m === "POST") return login(request, env);
  if (path === "/api/admin/bootstrap") return handleAdmin(request, env, ctx, path, null);
  // Public: the wall's published quick filters (the wall itself is open).
  if (path === "/api/filters" && m === "GET") return listFilters(env, ctx);
  // Public: the newspaper's data, each bin's day summed up (cached).
  if (path === "/api/news" && m === "GET") return apiNews(request, env, ctx);
  if (path === "/api/news/art" && m === "GET") return newsArt(request, env);
  // Public: a page was opened (counted by page, never by person).
  if (path === "/api/hit" && m === "POST") return hit(request, env, ctx);
  // Public, anonymous, trimmed and cached: the wall skins on GitHub Pages.
  if (path === "/api/public/now") return apiPublicNow(request, env, ctx);
  // Public: every team's show, for the lab guide to preview and edit a copy of (cached).
  if (path === "/api/public/shows" || path.startsWith("/api/public/shows/")) return publicShows(request, env, ctx, publicCors);

  const session = await getSession(request, env, ctx);
  if (path === "/api/me") return session ? json(meBody(session)) : json({ ok: false }, 401);
  if (path === "/api/logout" && m === "POST") return logout(request, env, session);
  if (path === "/api/me/password" && m === "POST") return changePassword(request, env, session);
  if (path.startsWith("/api/admin")) return handleAdmin(request, env, ctx, path, session);
  if (path === "/api/messages") return apiMessages(request, env, session);
  if (path === "/api/shows") return apiShows(request, env, session);
  if (path === "/api/care") return apiCare(request, env, session);     // feeding and weighing: reading is open, logging needs a login

  // Viewing is open to anyone; changing things (messages, shows, admin) needs a login above.
  if (path === "/api/now" || path === "/api/bins" || path === "/api/history") {
    if (m !== "GET") return err(405, "method not allowed");
    if (path === "/api/now") return apiNow(request, env, ctx, session);
    if (path === "/api/bins") return apiBins(env);
    return apiHistory(request, env);
  }
  if (!session) return err(401, "login required");
  return err(404, "not found");
}

// GET /api/edge/<room>/(signal|status|events): read-only passthrough to a Burrow
// through its tunnel, for logged-in viewers: the walk-around signal meter polls
// /signal twice a second; the Devices page may read status/events live.
async function handleEdgeProxy(request, env, ctx, path) {
  if (request.method !== "GET") return err(405, "method not allowed");
  const m = path.match(/^\/api\/edge\/([0-3])\/(signal|status|events|undated)$/);
  if (!m) return err(404, "not found");
  const session = await getSession(request, env, ctx);
  if (!session) return err(401, "login required");
  // undated readings (rows a Burrow kept but could not date), in buffer order: ?uid=&csv=1
  let qs = "";
  if (m[2] === "undated") {
    const q = new URL(request.url).searchParams, uid = q.get("uid") || "";
    if (!/^[0-9a-f]{6,32}$/.test(uid)) return err(400, "uid required");
    qs = "?uid=" + uid + (q.get("csv") ? "&csv=1" : "");
  }
  const upstream = (env.LIVE_BASE
    ? `${env.LIVE_BASE.replace(/\/$/, "")}/burrow${m[1]}/api/${m[2]}`
    : `https://burrow${m[1]}.${env.TUNNEL_DOMAIN}/api/${m[2]}`) + qs;
  let up;
  try {
    up = await fetch(upstream, { headers: { "x-burrow-key": env.LIVE_KEY || "", accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  } catch (e) {
    return err(503, "edge offline");
  }
  if (!up.ok) return err(503, "edge offline", { status: up.status });
  const ctype = up.headers.get("content-type") || "application/json; charset=utf-8";
  const h = { "content-type": ctype, "cache-control": "no-store" };
  if (ctype.startsWith("text/csv")) h["content-disposition"] = up.headers.get("content-disposition") || "attachment; filename=undated.csv";
  return new Response(up.body, { status: 200, headers: h });
}

// GET /live/<room>[?watch=<uid,...>]: the Burrow's SSE stream, through its
// cloudflared tunnel, with the shared header the Burrow insists on. Bytes pass
// straight through; D1 is never touched. `watch` (uids, at most 8) is passed on:
// the Burrow then polls those Bins once a second for this client (the 1 Hz live
// view). LIVE_BASE (optional var) replaces the tunnel host for local
// development: "<LIVE_BASE>/burrow<room>/live".
async function handleLive(request, env, ctx, path) {
  if (request.method !== "GET") return err(405, "method not allowed");
  const m = path.match(/^\/live\/([0-3])$/);
  if (!m) return err(404, "not found");
  // Open to anyone, like the wall it feeds. The 1 Hz watch is bounded on the Burrow (one poller
  // per Bin whatever the number of viewers, at most 8 Bins).
  const room = m[1];
  const watch = (new URL(request.url).searchParams.get("watch") || "")
    .split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f]{8,32}$/i.test(s)).slice(0, 8);
  const qs = watch.length ? "?watch=" + watch.join(",") : "";
  const upstream = (env.LIVE_BASE
    ? `${env.LIVE_BASE.replace(/\/$/, "")}/burrow${room}/live`
    : `https://burrow${room}.${env.TUNNEL_DOMAIN}/live`) + qs;
  let up;
  try {
    up = await fetch(upstream, {
      headers: { "x-burrow-key": env.LIVE_KEY || "", accept: "text/event-stream" },
      signal: request.signal,
    });
  } catch (e) {
    return err(503, "edge offline");
  }
  if (!up.ok || !up.body) return err(503, "edge offline");
  return new Response(up.body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

// Static dashboard. Any HTML GET by a logged-in viewer writes one visits row
// (polls under /api do not). No redirects: the SPA shows its own login form
// and asks /api/me, so anonymous requests still get index.html.
const LOGIN_PAGES = ["/bluetooth", "/bluetooth.html", "/bluetooth/"];
async function handlePage(request, env, ctx, path) {
  if (request.method !== "GET" && request.method !== "HEAD") return err(405, "method not allowed");
  // D1 down (2026-12-07: the day's read limit used up) must not take the pages with it: the
  // session lookup is for the visit row and the login-only pages, and a page is a file.
  const sessionOrNull = () => getSession(request, env, ctx).catch((e) => { console.error("session lookup failed", e?.message || e); return null; });
  if (LOGIN_PAGES.includes(path) && !(await sessionOrNull())) {
    return new Response(null, { status: 302, headers: { location: "/login?next=" + encodeURIComponent("/bluetooth.html"), "cache-control": "no-store" } });
  }
  const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
  if (request.method === "GET" && wantsHtml) {
    const session = await sessionOrNull();
    if (session) {
      ctx.waitUntil(recordVisit(request, env, session, path));
    }
  }
  return env.ASSETS.fetch(request);
}

async function recordVisit(request, env, session, path) {
  try {
    await env.DB.prepare(
      "INSERT INTO visits (ts, team_id, first_name, path, ip_hash) VALUES (?1, ?2, ?3, ?4, ?5)",
    ).bind(now(), session.team.id, session.first_name, path.slice(0, 200), await ipHash(request, env)).run();
  } catch (e) {
    console.error("visit insert failed", e?.message || e);
  }
}
