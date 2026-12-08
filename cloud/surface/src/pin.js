// A bin's PIN, for a signed-in teacher or admin: GET /api/admin/pin?uid=<uid>.
// A board's PIN is not a secret it keeps: it is worked out from what is on its screen, its name and
// the address you browse to (lib/picolab.py pin_for, "a low wall that rewards effort"). So the
// website works it out the same way from the name and address the board last reported, and the
// answer changes when either changes. Each reveal is noted as an event (who, which bin).
import { err, json, now, safeParse } from "./util.js";

// The same rule as lib/picolab.py pin_for: the 2nd letter of the name as a number (a=1 ... z=26)
// plus the FIRST digit of the address's last octet, then the 2nd-to-last letter plus the LAST
// digit, glued together. Letters only; a one-letter name uses that letter twice.
export function pinFor(name, ip) {
  let letters = [...String(name || "").toLowerCase()].filter((c) => c >= "a" && c <= "z");
  if (!letters.length) letters = ["a"];
  const second = letters.length > 1 ? letters[1] : letters[0];
  const penult = letters.length > 1 ? letters[letters.length - 2] : letters[0];
  const octet = String(ip ?? "").split(".").pop();
  let digits = [...octet].filter((c) => c >= "0" && c <= "9").map(Number);
  if (!digits.length) digits = [0];
  const n = (c) => c.charCodeAt(0) - 96;
  return String(n(second) + digits[0]) + String(n(penult) + digits[digits.length - 1]);
}

export async function binPin(request, env, session, ctx) {
  const uid = new URL(request.url).searchParams.get("uid") || "";
  if (!/^[0-9a-zA-Z_-]{4,40}$/.test(uid)) return err(400, "uid required");
  // the newest reading of that bin, from any Burrow
  let best = null;
  for (const r of (await env.DB.prepare("SELECT edge_id, snapshot FROM edges").all()).results) {
    const e = (safeParse(r.snapshot, {}) || {})[uid];
    if (e && typeof e === "object" && (!best || (e.ts || 0) > (best.ts || 0))) best = e;
  }
  const d = best && best.d && typeof best.d === "object" ? best.d : null;
  if (!d || typeof d.name !== "string" || !d.name || typeof d.ip !== "string" || !d.ip) {
    return err(404, "this bin has not said its name and address lately, so its PIN cannot be worked out");
  }
  const pin = pinFor(d.name, d.ip), t = now();
  const who = session?.first_name || session?.team?.name || "someone";
  const note = env.DB.prepare("INSERT INTO events (ts, edge, kind, level, text, data, received_at) VALUES (?1, 'website', 'pin.shown', 'info', ?2, ?3, ?1)")
    .bind(t, `${who} looked up the PIN of ${d.name}`, JSON.stringify({ uid, by: who })).run().catch(() => {});
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(note); else await note;
  return json({ ok: true, uid, pin, name: d.name, ip: d.ip, ts: best.ts || null }, 200, { "cache-control": "private, no-store" });
}
