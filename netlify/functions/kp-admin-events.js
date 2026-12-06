// Admin: POST (create/update) and DELETE events. Requires header  x-admin-password == env KP_ADMIN_PASSWORD
const { getStore } = require("@netlify/blobs");
const crypto = require("crypto");

const json = (code, o) => ({ statusCode: code, headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) });
const clean = (v, max = 500) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const url = v => { v = clean(v, 300); return /^(https?:\/\/|\.\/|\/)/.test(v) ? v : ""; };
const same = (a, b) => { const A = crypto.createHash("sha256").update(a).digest(), B = crypto.createHash("sha256").update(b).digest(); return crypto.timingSafeEqual(A, B); };
const fails = new Map();

exports.handler = async (event) => {
  const pw = process.env.KP_ADMIN_PASSWORD;
  if (!pw) return json(500, { ok: false, error: "KP_ADMIN_PASSWORD not set in Netlify env vars" });
  const ip = event.headers["x-nf-client-connection-ip"] || "unknown";
  const f = (fails.get(ip) || []).filter(t => Date.now() - t < 600000);
  if (f.length >= 10) return json(429, { ok: false, error: "Too many attempts" });
  if (!same(event.headers["x-admin-password"] || "", pw)) { f.push(Date.now()); fails.set(ip, f); return json(401, { ok: false, error: "Wrong password" }); }

  const store = getStore("kp-events");
  let events = (await store.get("events", { type: "json" })) || [];

  if (event.httpMethod === "GET") return json(200, { ok: true, events });

  let b; try { b = JSON.parse(event.body || "{}"); } catch { return json(400, { ok: false, error: "Bad JSON" }); }

  if (event.httpMethod === "DELETE") {
    events = events.filter(e => e.slug !== b.slug);
    await store.setJSON("events", events);
    return json(200, { ok: true, events });
  }
  if (event.httpMethod !== "POST") return json(405, { ok: false });

  const name = clean(b.name, 120);
  const date = clean(b.date, 10);
  if (!name) return json(400, { ok: false, error: "Name required" });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) return json(400, { ok: false, error: "Date must be YYYY-MM-DD" });
  const slug = clean(b.slug, 80).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "")
    || (name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") + "-" + date.slice(5));
  const dateLabel = new Date(date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

  const ev = {
    slug, category: clean(b.category, 40), url: "event.html?slug=" + slug,
    name, tagline: clean(b.tagline, 200), intro: clean(b.intro, 1000),
    date, dateLabel, time: clean(b.time, 60),
    prices: (Array.isArray(b.prices) ? b.prices : String(b.prices || "").split("\n")).map(p => clean(p, 80)).filter(Boolean).slice(0, 10),
    location: clean(b.location, 120), city: clean(b.city, 80), note: clean(b.note, 300),
    fetlife: url(b.fetlife), doublelist: url(b.doublelist),
    ratio: clean(b.ratio, 20) || "4/5",
    details: (Array.isArray(b.details) ? b.details : []).slice(0, 20).map(d => ({ title: clean(d.title, 120), body: clean(d.body, 4000) })).filter(d => d.title || d.body),
    posterSrc: url(b.posterSrc), poster: "kp-poster-" + slug,
    status: b.status === "hidden" ? "hidden" : "active"
  };
  const i = events.findIndex(e => e.slug === slug);
  if (i >= 0) events[i] = ev; else events.push(ev);
  await store.setJSON("events", events);
  return json(200, { ok: true, event: ev, events });
};
