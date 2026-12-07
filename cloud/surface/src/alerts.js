// Alerts: the Surface notices trouble and tells a human at once.
//   - Burrows POST /v1/edge/events as things happen (edge.js -> storeEvents): level
//     "alert" events are relayed to the notifier immediately.
//   - A cron (every minute, index.js scheduled -> watchEdges) notices a Burrow that has
//     stopped sending snapshots: an alert opens after SILENT_S, and closes (with a
//     second notification) when it is back. One notification per transition.
// Notifier: ALERT_URL (secret) is POSTed the text, ntfy-style (Title/Priority/Tags
// headers), e.g. https://ntfy.sh/<private topic> read by the ntfy app on a phone.
// ALERT_BINS=1 also notifies bin.quiet events (off by default: unplugged bins are normal).

import { chunks, err, isInt, json, now, readJson, safeParse } from "./util.js";
import { forgetDropStats, hasIndex } from "./viewer.js";

export const BUFFER_ALERT_ROWS = 60;   // a Bin adds a flash row per push no Burrow took (every 15-60 s): ~15-60 min cut off
export const BUFFER_FRESH_S = 15 * 60;  // only judge a Bin by a reading this recent
export const SILENT_S = 120;           // a Burrow snapshots every 60 s; two misses is trouble (the
                                       // neighbours' peer.down alert normally arrives well before this)
const EVENT_CAP = 100;                 // per POST
const LEVELS = new Set(["info", "warn", "alert"]);
// An open alert notifies once, then a reminder once a day while it stays open, and once
// when it closes. It is retried sooner only while the notifier has never managed to deliver
// it. (Until 2026-10-30 it re-sent every 15 min, which with four unplugged Burrows was a
// buzz every few minutes around the clock.)
const REMIND_S = 24 * 3600;
// An alert open this long is not news any more: it is how things are (the school's network has
// kept every Cloudflare tunnel down since 2026-11-03, and four "tunnel down" alerts sat open for
// 34 days, each reminding the phone daily). It stays on record and is listed apart ("standing"),
// stops reminding, and closes like any other when the condition clears.
export const STANDING_S = 3 * 86400;

export function alertUrl(env) {
  const u = (env.ALERT_URL || "").trim();
  if (!u) return null;
  if (/^https?:\/\//i.test(u)) return u;
  if (!u.includes("/") && !u.includes(".")) return "https://ntfy.sh/" + u;   // just a topic name: ntfy.sh is the default server
  return "https://" + u;                                               // "ntfy.sh/topic" is what people type
}

// ALERT_TOKEN (secret, optional): an ntfy access token. ntfy.sh counts anonymous
// messages per source IP, and a Worker shares its IPs with everyone else's Workers, so
// the free anonymous quota is gone before we send a thing (seen 2026-10-29: "daily
// message quota reached"). A signed-in account has its own quota. "https://user:pass@host/topic"
// in ALERT_URL works too (Basic auth).
export function alertHeaders(env, title, priority, tags) {
  const h = { Title: title, Priority: priority, Tags: tags, "Content-Type": "text/plain" };
  const tok = (env.ALERT_TOKEN || "").trim();
  if (tok) h.Authorization = "Bearer " + tok;
  return h;
}
function stripUserinfo(url) {
  const m = url.match(/^(https?:\/\/)([^/@]+)@(.*)$/);
  return m ? { url: m[1] + m[3], basic: "Basic " + btoa(decodeURIComponent(m[2])) } : { url, basic: null };
}
// Three notifier shapes, told apart by the URL (ntfy.sh's free tier meters anonymous AND
// free-account posts per source IP, and a Worker's IPs are shared, so ntfy.sh only works
// from here with a paid tier; Discord and Telegram are free):
//   ntfy      https://ntfy.sh/<topic>                      text body + Title/Priority/Tags headers
//   Discord   https://discord.com/api/webhooks/<id>/<tok>   {"content": "**title**\ntext"}
//   Telegram  https://api.telegram.org/bot<tok>/sendMessage?chat_id=<id>   {"chat_id", "text"}
export function notifierKind(url) {
  if (/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(url)) return "discord";
  if (/^https:\/\/api\.telegram\.org\/bot/i.test(url)) return "telegram";
  return "ntfy";
}
export function buildRequest(url, headers, title, text) {
  const kind = notifierKind(url);
  if (kind === "discord") {
    return { url, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: `**${title}**\n${text}`.slice(0, 1900) }) };
  }
  if (kind === "telegram") {
    const u = new URL(url);
    const chat_id = u.searchParams.get("chat_id");
    u.search = "";
    return { url: u.toString(), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id, text: `${title}\n${text}`.slice(0, 4000) }) };
  }
  return { url, headers, body: text };
}
// Is this BSSID one of the Opal whose station MAC is `mac`? GL.iNet Opals derive their access
// points' BSSIDs from one vendor block: the middle four octets match and the last octet is within
// a couple (92:83:c4:84:d2:0b station -> 94:83:c4:84:d2:0b 2.4 GHz, 94:83:c4:84:d2:0c 5 GHz).
export function sameOpal(bssid, mac) {
  if (!bssid || !mac) return false;
  const a = String(bssid).toLowerCase().split(":"), b = String(mac).toLowerCase().split(":");
  if (a.length !== 6 || b.length !== 6) return false;
  if (a.slice(1, 5).join(":") !== b.slice(1, 5).join(":")) return false;
  return Math.abs(parseInt(a[5], 16) - parseInt(b[5], 16)) <= 2;
}

export async function notify(env, title, text, priority = "high", tags = "warning", sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const raw = alertUrl(env);
  if (!raw) return { ok: false, error: "no ALERT_URL" };
  const { url, basic } = stripUserinfo(raw);
  const headers = alertHeaders(env, title, priority, tags);
  if (basic && !headers.Authorization) headers.Authorization = basic;
  const req = buildRequest(url, headers, title, text);
  let last = null;
  for (let attempt = 0; attempt < 2; attempt++) {          // one retry: ntfy.sh's front door gave a 522 once
    if (attempt) await sleep(2000);
    try {
      const r = await fetch(req.url, { method: "POST", body: req.body, headers: req.headers });
      if (r.ok) return { ok: true };
      const body = (await r.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 100);
      last = { ok: false, error: `HTTP ${r.status}${body ? " " + body : ""}` };
      if (r.status < 500) return last;
    } catch (e) {
      last = { ok: false, error: String(e?.message || e).slice(0, 120) };
    }
  }
  return last;
}
// Where alerts go, with the topic mostly hidden (anyone who knows it can subscribe):
// "https://ntfy.sh/w…ncy (15 chars)".
export function describeTarget(env) {
  const url = alertUrl(env);
  if (!url) return null;
  const kind = notifierKind(url);
  if (kind === "discord") return "Discord webhook (" + url.length + " chars)";
  if (kind === "telegram") return "Telegram bot, chat " + (new URL(url).searchParams.get("chat_id") || "?");
  const m = url.match(/^(https?:\/\/[^/]+\/)(.*)$/);
  if (!m) return url.slice(0, 12) + "…";
  const topic = m[2];
  const shown = topic.length > 6 ? topic[0] + "…" + topic.slice(-3) : "…";
  return `${m[1]}${shown} (${topic.length} chars)`;
}
// POST /api/admin/alerts/test: send one notification now and report exactly what the
// notifier answered, so a dead phone can be debugged from the Devices page.
// "tk_abc…xyz (32 chars)": enough to compare with the ntfy account page, not enough to use.
export function fingerprint(secret) {
  const v = (secret || "").trim();
  if (!v) return null;
  return (v.length > 10 ? v.slice(0, 4) + "…" + v.slice(-3) : "…") + ` (${v.length} chars)`;
}
// Ask the ntfy server who the stored token is (GET /v1/account): a wrong token is a 401,
// a right one returns the username, tier and the day's message count and remainder.
export async function ntfyAccount(env, fetcher = fetch) {
  const url = alertUrl(env);
  const tok = (env.ALERT_TOKEN || "").trim();
  if (!url || !tok || notifierKind(url) !== "ntfy") return null;
  try {
    const r = await fetcher(new URL(url).origin + "/v1/account", { headers: { Authorization: "Bearer " + tok } });
    if (!r.ok) return { status: r.status, error: (await r.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 100) };
    const a = await r.json();
    return { status: 200, username: a.username, role: a.role, tier: a.tier?.name || a.tier?.code || null,
             messages: a.stats?.messages, messages_remaining: a.stats?.messages_remaining, messages_limit: a.limits?.messages };
  } catch (e) {
    return { status: 0, error: String(e?.message || e).slice(0, 100) };
  }
}
export async function testNotify(env) {
  const t = now();
  const n = await notify(env, "Wormhole test", "Test alert from the Surface. If you read this on your phone, alerts work.", "default", "white_check_mark");
  const url = alertUrl(env) || "";
  const stored = { url, url_raw_length: (env.ALERT_URL || "").length, token: fingerprint(env.ALERT_TOKEN), account: await ntfyAccount(env) };
  return json({ ok: n.ok, target: describeTarget(env), stored, kind: notifierKind(alertUrl(env) || ""), auth: env.ALERT_TOKEN ? "token" : (/^https?:\/\/[^/]*@/.test(alertUrl(env) || "") ? "basic" : "none"), error: n.error || null, ts: t });
}

// Open (or refresh) an alert under `key`; notifies on open, again if that failed, else daily.
export async function openAlert(env, key, edge, title, text, priority = "high", tags = "warning", t = now()) {
  const open = await env.DB.prepare("SELECT id, last_notified, opened_at FROM alerts WHERE key = ?1 AND closed_at IS NULL").bind(key).first();
  if (open && open.last_notified && t - open.last_notified < REMIND_S) return { id: open.id, notified: false };
  if (open && t - open.opened_at > STANDING_S) return { id: open.id, notified: false, standing: true };
  const n = await notify(env, open?.last_notified ? `still: ${title}` : title,
                         open?.last_notified ? `${text} Open since ${new Date(open.opened_at * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC.` : text, priority, tags);
  if (open) {
    await env.DB.prepare("UPDATE alerts SET text = ?1, last_notified = ?2, notify_error = ?3 WHERE id = ?4")
      .bind(text, n.ok ? t : open.last_notified, n.ok ? null : n.error, open.id).run();
    return { id: open.id, notified: n.ok };
  }
  const r = await env.DB.prepare("INSERT INTO alerts (key, edge, text, opened_at, last_notified, notify_error) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(key, edge, text, t, n.ok ? t : null, n.ok ? null : n.error).run();
  return { id: r.meta?.last_row_id, notified: n.ok, opened: true };
}

export async function closeAlert(env, key, title, text, t = now()) {
  const open = await env.DB.prepare("SELECT id, opened_at FROM alerts WHERE key = ?1 AND closed_at IS NULL").bind(key).first();
  if (!open) return null;
  const n = await notify(env, title, text, "default", "white_check_mark");
  await env.DB.prepare("UPDATE alerts SET closed_at = ?1, notify_error = ?2 WHERE id = ?3").bind(t, n.ok ? null : n.error, open.id).run();
  return { id: open.id, minutes: Math.round((t - open.opened_at) / 60), notified: n.ok };
}

// POST /v1/edge/events {edge, events: [{ts, kind, level, text, data?}]}
// Replies as soon as the events are stored; the notifications run after the reply
// (ctx.waitUntil). And a batch the Burrow sends again is recognised (same edge, ts, kind,
// text) and neither stored nor notified twice.
// 2026-11-01: this used to notify every alert in the batch, one ntfy call after another,
// BEFORE replying. With a slow notifier a 48-event batch took longer than the Burrow's 20 s
// timeout, so burrow1 saw a failure and re-sent the same batch every 20-30 s: 8 events
// stored ~50 times each in 20 minutes, each copy opening/closing alerts and calling ntfy,
// hundreds of sends an hour, until ntfy refused them all.
export async function postEvents(request, env, edge, ctx = null) {
  const body = await readJson(request, 512 << 10);
  if (body.edge !== edge) return err(403, "edge does not match token");
  if (!Array.isArray(body.events)) return err(400, "events[] required");
  if (body.events.length > EVENT_CAP) return err(400, `at most ${EVENT_CAP} events per post`);
  const t = now();
  const rows = [];
  let noise = 0;
  for (const e of body.events) {
    if (!e || typeof e !== "object" || typeof e.text !== "string" || !e.text) return err(400, "each event needs text");
    if (e.kind === "bin.log" && BIN_LOG_NOISE.test(e.text)) { noise++; continue; }
    rows.push({
      ts: isInt(e.ts) ? e.ts : t, kind: String(e.kind || "note").slice(0, 40),
      level: LEVELS.has(e.level) ? e.level : "info", text: e.text.slice(0, 300),
      data: e.data && typeof e.data === "object" ? JSON.stringify(e.data).slice(0, 2000) : null,
    });
  }
  const fresh = await newEventsOnly(env, edge, rows);
  if (fresh.some((r) => r.kind === "bin.quiet" || r.kind === "bin.back")) await forgetDropStats().catch(() => {});
  const stmts = [];
  for (const part of chunks(fresh, 12)) {
    const sql = "INSERT INTO events (ts, edge, kind, level, text, data, received_at) VALUES " + part.map(() => "(?, ?, ?, ?, ?, ?, ?)").join(", ");
    const params = [];
    for (const r of part) params.push(r.ts, edge, r.kind, r.level, r.text, r.data, t);
    stmts.push(env.DB.prepare(sql).bind(...params));
  }
  if (stmts.length) await env.DB.batch(stmts);
  const work = notifyEvents(env, edge, fresh).catch((e) => console.error("notifyEvents", e?.stack || e));
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work);
  else await work;
  const out = { ok: true, n: rows.length, new: fresh.length, dup: rows.length - fresh.length };
  if (noise) out.noise = noise;
  return json(out);
}

// Board log lines that are never stored: the ones a board prints all day. With picolab 0.2.7
// everything a board logged began to ride on its pushes, and the worm bin's heartbeat (its parts,
// "all parts OK" / "TROUBLE: ...", and what is on its screen, every few seconds) filled bin 67's
// every push with 12 lines, each a row here (seen 2026-12-07, the day D1's daily rows ran out).
// A finished show is the same kind of line. The boards stopped in 0.2.8 and the Burrows drop
// them too; this is for a board or a Burrow still on the old code.
export const BIN_LOG_NOISE = /(?:: \d+ of \d+ frames in \d+ ms$|\] (?:all parts OK$|TROUBLE: |screen \d+\/\d+:))/;

const OPAL_GOOD = /^(recovered after |cable healthy again|back to the backhaul|backhaul offered)/;
const eventKey = (r) => `${r.ts}|${r.kind}|${r.text}`;

// The rows of this batch not already stored (a re-sent batch, or a repeat inside one).
export async function newEventsOnly(env, edge, rows) {
  const seen = new Set();
  const tss = [...new Set(rows.map((r) => r.ts))];
  for (const part of chunks(tss, 90)) {
    const q = `SELECT ts, kind, text FROM events WHERE edge = ? AND ts IN (${part.map(() => "?").join(", ")})`;
    const { results } = await env.DB.prepare(q).bind(edge, ...part).all();
    for (const r of results) seen.add(eventKey(r));
  }
  const out = [];
  for (const r of rows) {
    const k = eventKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

async function notifyEvents(env, edge, rows) {
  let notified = 0;
  for (const r of rows) {
    const data = r.data ? safeParse(r.data, {}) : {};
    // a dead Burrow is reported by every neighbour: one alert per dead Burrow, whoever saw it first
    if (r.kind === "peer.down" && data?.peer) {
      const res = await openAlert(env, `edge:${data.peer}`, data.peer, `${data.peer} down`, `${data.peer} is not answering ${edge} (${r.text}).`, "high", "rotating_light");
      if (res.notified) notified++;
      continue;
    }
    if (r.kind === "peer.back" && data?.peer) {
      await closeAlert(env, `edge:${data.peer}`, `${data.peer} back`, `${data.peer} answers ${edge} again.`);
      continue;
    }
    // The router watchdog's good news ends its alert. Nothing did: every Burrow's "opal" alert
    // from 2026-10-31 was still open five weeks later. (And "cable healthy again: Wi-Fi fallback
    // dropped" arrives marked alert, for the word "fallback": it must not open one either.)
    if (r.kind === "opal" && OPAL_GOOD.test(r.text)) {
      await closeAlert(env, `event:${edge}:opal`, `${edge}: router link good again`, r.text);
      continue;
    }
    const wantsHuman = r.level === "alert" || (r.kind === "bin.quiet" && env.ALERT_BINS === "1");
    if (!wantsHuman) continue;
    const res = await openAlert(env, `event:${edge}:${r.kind}`, edge, `${edge}: ${r.kind}`, r.text,
      r.level === "alert" ? "high" : "default", r.level === "alert" ? "rotating_light" : "warning");
    if (res.notified) notified++;
    if (r.kind === "bin.back" || r.kind === "cloud.back") {
      await closeAlert(env, `event:${edge}:${r.kind.replace(".back", r.kind === "bin.back" ? ".quiet" : ".down")}`, `${edge}: back`, r.text);
    }
  }
  return notified;
}

// Is this Burrow's Cloudflare tunnel answering? (The Live page, the signal meter and the
// 1 Hz view all ride on it; snapshots do not, so a dead tunnel is otherwise invisible.)
export async function probeTunnel(env, edgeId) {
  const room = (edgeId.match(/^burrow(\d)$/) || [])[1];      // a standby (burrow1-sb-ab12) has no tunnel
  if (room === undefined || !env.TUNNEL_DOMAIN || env.TUNNEL_PROBE === "0") return null;
  try {
    const r = await fetch(`https://burrow${room}.${env.TUNNEL_DOMAIN}/health`,
      { headers: { "x-burrow-key": env.LIVE_KEY || "" }, signal: AbortSignal.timeout(8000) });
    return { ok: r.ok, status: r.status };
  } catch (e) {
    return { ok: false, status: 0, error: String(e?.message || e).slice(0, 80) };
  }
}

// The cron: a Burrow that stopped reporting, and one that came back; a tunnel that died.
export async function watchEdges(env, t = now(), probe = probeTunnel) {
  const { results } = await env.DB.prepare("SELECT edge_id, room, updated_at, status, snapshot FROM edges").all();
  const out = { opened: [], closed: [], silent: [], tunnel_down: [], on_wifi: [], disagree: [], buffered: [] };
  await watchBuffers(env, results, t, out);
  // peer verification of the election: a Burrow offering the backhaul claims clean internet; a
  // follower joined to that offer measures the internet through it. If they disagree, say so.
  const sts = results.map((r) => ({ edge: r.edge_id, room: r.room, st: safeParse(r.status, {}) || {} }));
  for (const p of sts) {
    const t = p.st.tunnel || {};
    if (t.backhaul !== "on") continue;
    const mine = new Set((t.own_bssids || []).map((b) => String(b).toLowerCase()));
    const unhappy = sts.filter((f) => f.edge !== p.edge && f.st.tunnel && f.st.cloud_ok === false
      && (mine.has(String(f.st.tunnel.provider_bssid || "").toLowerCase()) || sameOpal(f.st.tunnel.provider_bssid, t.own_mac)));
    if (!unhappy.length) continue;
    out.disagree.push({ provider: p.edge, followers: unhappy.map((f) => f.edge) });
    const key = `elect:${p.edge}`;
    const res = await openAlert(env, key, p.edge, `${p.edge} offers the backhaul but ${unhappy.map((f) => f.edge).join(", ")} see no internet through it`,
      `${p.edge} (room ${p.room}) passed its own probation and offers WormHole-Core; ${unhappy.map((f) => f.edge).join(" and ")} joined it and report no internet. Logged; the follower moves on by itself, the provider withdraws after two minutes without internet.`, "default", "warning", now());
    if (res.opened) out.opened.push(p.edge + ":elect");
  }
  for (const r of results) {
    // a Burrow on its own Wi-Fi: its Opal path is dead, and someone should go look
    const st = safeParse(r.status, {}) || {};
    const wifi = st.tunnel && st.tunnel.wifi_fallback;
    const key = `wifi:${r.edge_id}`;
    if (wifi === "up") {
      out.on_wifi.push(r.edge_id);
      const res = await openAlert(env, key, r.edge_id, `${r.edge_id} on its own Wi-Fi`,
        `${r.edge_id} (room ${r.room}) lost its cable path (its Opal, or the Opal's way out) and is running on the Pi's own Wi-Fi. Data and SSH still work; the Opal needs a look.`, "high", "warning", now());
      if (res.opened) out.opened.push(r.edge_id + ":wifi");
    } else if (wifi === "off" || wifi === "unavailable") {
      const res = await closeAlert(env, key, `${r.edge_id} back on its cable`, `${r.edge_id} (room ${r.room}) is back on its Opal.`, now());
      if (res) out.closed.push({ edge: r.edge_id + ":wifi", minutes: res.minutes });
    }
    // and an alert an "opal" event opened is over once the Burrow itself reports its router link good
    // (a recovery event can be lost, or never sent: an alert must not outlive what it was about)
    if (st.tunnel && st.tunnel.state === "ok" && wifi !== "up" && t - (r.updated_at || 0) <= SILENT_S) {
      const res = await closeAlert(env, `event:${r.edge_id}:opal`, `${r.edge_id}: router link good`, `${r.edge_id} (room ${r.room}) reports its router link good (upstream ${st.tunnel.upstream || "?"}).`, now());
      if (res) out.closed.push({ edge: r.edge_id + ":opal", minutes: res.minutes });
    }
  }
  for (const r of results) {
    const age = t - (r.updated_at || 0);
    const key = `edge:${r.edge_id}`;
    if (age <= SILENT_S) {                       // only a live Burrow can have a dead tunnel worth a call
      const p = await probe(env, r.edge_id);
      if (p && !p.ok) {
        out.tunnel_down.push(r.edge_id);
        const res = await openAlert(env, `tunnel:${r.edge_id}`, r.edge_id, `${r.edge_id} tunnel down`,
          `${r.edge_id} (room ${r.room}) reports fine but its Cloudflare tunnel answers ${p.status || p.error}: no Live page, signal meter or 1/s view for that room.`,
          "default", "warning", t);
        if (res.opened) out.opened.push(r.edge_id + ":tunnel");
      } else if (p && p.ok) {
        const res = await closeAlert(env, `tunnel:${r.edge_id}`, `${r.edge_id} tunnel back`, `${r.edge_id} (room ${r.room}) tunnel answers again.`, t);
        if (res) out.closed.push({ edge: r.edge_id + ":tunnel", minutes: res.minutes });
      }
    }
    if (age > SILENT_S) {
      out.silent.push(r.edge_id);
      const last = r.updated_at ? new Date(r.updated_at * 1000).toISOString().slice(11, 16) + " UTC" : "never";
      const res = await openAlert(env, key, r.edge_id,
        `${r.edge_id} silent`, `${r.edge_id} (room ${r.room}) has not reported for ${Math.round(age / 60)} min; last snapshot ${last}.`,
        "high", "rotating_light", t);
      if (res.opened) out.opened.push(r.edge_id);
    } else {
      const res = await closeAlert(env, key, `${r.edge_id} back`, `${r.edge_id} (room ${r.room}) is reporting again.`, t);
      if (res) out.closed.push({ edge: r.edge_id, minutes: res.minutes });
    }
  }
  return out;
}

// A Bin that kept many readings on its flash: no Burrow answered it for a while, though the
// Burrows themselves may have reported fine all along (the Bin's Wi-Fi, or a Tunnel's 2.4 GHz
// WormHole refusing clients, as Tunnel 2's did on 2026-11-01). Judged by the freshest reading of
// each Bin across all Burrows' snapshots; closes when that Bin reports an empty buffer again.
export async function watchBuffers(env, edgeRows, t, out) {
  const latest = {};
  for (const r of edgeRows) {
    const snap = safeParse(r.snapshot, {}) || {};
    for (const [uid, e] of Object.entries(snap)) {
      if (!e || typeof e !== "object") continue;
      const ts = e.ts || 0;
      if (!latest[uid] || ts > latest[uid].ts) latest[uid] = { ts, e, edge: e.edge || r.edge_id, room: r.room };
    }
  }
  for (const [uid, x] of Object.entries(latest)) {
    if (t - x.ts > BUFFER_FRESH_S) continue;
    const d = x.e.d || {}, b = d.bin || {};
    const n = d.buffered;
    if (typeof n !== "number") continue;            // older firmware does not say
    const name = x.e.name || d.name || uid;
    const bin = x.e.bin ?? b.bin;
    const who = bin != null ? `${name} (bin ${bin})` : name;
    const key = `buffer:${uid}`;
    if (n >= BUFFER_ALERT_ROWS) {
      out.buffered.push(uid);
      const res = await openAlert(env, key, x.edge, `${who}: ${n} readings were stuck on the Bin`,
        `${who} kept ${n} readings on its flash because no Burrow answered it (roughly ${Math.round(n / 4)}-${n} min). ` +
        `It reaches ${x.edge} now and is sending them. If its Burrow reported fine meanwhile, suspect the Bin's Wi-Fi ` +
        `or that room's Tunnel 2.4 GHz WormHole (a reboot of the Opal fixed one on 2026-11-01).`, "default", "floppy_disk", t);
      if (res.opened) out.opened.push(key);
    } else if (n === 0) {
      const res = await closeAlert(env, key, `${who}: buffer drained`, `${who} has sent every stuck reading.`, t);
      if (res) out.closed.push({ edge: key, minutes: res.minutes });
    }
  }
}

// GET /api/admin/alerts  -> open alerts first, then the last 50 closed
export async function listAlerts(env) {
  const all = (await env.DB.prepare("SELECT * FROM alerts WHERE closed_at IS NULL ORDER BY opened_at DESC").all()).results;
  const t0 = now() - STANDING_S;
  const open = all.filter((x) => (x.opened_at || 0) >= t0), standing = all.filter((x) => (x.opened_at || 0) < t0);
  const closed = (await env.DB.prepare("SELECT * FROM alerts WHERE closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT 50").all()).results;
  return json({ ok: true, ts: now(), notifier: env.ALERT_URL ? "configured" : "not configured", open, standing, closed });
}

// GET /api/admin/events?since=&edge=&level=&kind=&not=&limit=   (kind bin.log: what the boards themselves logged)
export async function listEvents(request, env) {
  const u = new URL(request.url);
  const since = Number(u.searchParams.get("since")) || now() - 7 * 86400;
  const edge = u.searchParams.get("edge") || null;
  const level = u.searchParams.get("level") || null;
  const limit = Math.min(500, Number(u.searchParams.get("limit")) || 200);
  const where = ["received_at >= ?1"]; const params = [since];
  if (edge) { where.push(`+edge = ?${params.length + 1}`); params.push(edge); }      // "+": walk by time, not by the (edge, ts) index and a sort
  if (level) { where.push(`level = ?${params.length + 1}`); params.push(level); }
  const kind = u.searchParams.get("kind") || null, not = u.searchParams.get("not") || null;     // one kind only, or all but one
  if (kind) { where.push(`kind = ?${params.length + 1}`); params.push(kind); }
  if (not === "bin.log") {
    // Everything but the boards' log lines (the Devices page, every minute): along the index
    // that leaves them out (events_notlog; the condition must be spelled as in the index), or
    // the walk passes every log line newer than the 60th other event: tens of thousands after
    // 2026-12-07. Without the index (schema.sql not applied yet): nothing, and a note.
    if (!(await hasIndex(env, "events_notlog"))) return json({ ok: true, ts: now(), events: [], note: "apply schema.sql (index events_notlog)" });
    where.push("kind != 'bin.log'");
  } else if (not) { where.push(`kind != ?${params.length + 1}`); params.push(not); }
  // The newest `limit` to ARRIVE, walked backwards along an index on received_at,
  // so the query reads about `limit` rows; then put in the order they happened. It used to sort by
  // the Burrow's clock, which no index gives: every row of the week was read, twice a minute, by
  // the Devices page.
  const { results } = await env.DB.prepare(`SELECT * FROM events WHERE ${where.join(" AND ")} ORDER BY received_at DESC, id DESC LIMIT ${limit}`).bind(...params).all();
  results.sort((a, b) => (b.ts - a.ts) || (b.id - a.id));
  return json({ ok: true, ts: now(), events: results.map((r) => ({ ...r, data: safeParse(r.data, null) })) });
}
