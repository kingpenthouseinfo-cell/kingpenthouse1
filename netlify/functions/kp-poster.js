// GET  /.netlify/functions/kp-poster?key=xxx          -> serves an uploaded poster image (public)
// POST /.netlify/functions/kp-poster  (admin password)  body {filename, data:<base64>, type} -> {url}
const { getStore } = require("@netlify/blobs");
const crypto = require("crypto");
const TYPES = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

exports.handler = async (event) => {
  const store = getStore("kp-posters");
  if (event.httpMethod === "GET") {
    const key = event.queryStringParameters?.key || "";
    if (!/^[a-f0-9]{16}\.(webp|jpg|png)$/.test(key)) return { statusCode: 404, body: "" };
    const entry = await store.getWithMetadata(key, { type: "arrayBuffer" });
    if (!entry) return { statusCode: 404, body: "" };
    return { statusCode: 200, isBase64Encoded: true, headers: { "Content-Type": entry.metadata.type, "Cache-Control": "public, max-age=31536000, immutable" }, body: Buffer.from(entry.data).toString("base64") };
  }
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "" };
  const pw = process.env.KP_ADMIN_PASSWORD || "";
  const h = s => crypto.createHash("sha256").update(s).digest();
  if (!pw || !crypto.timingSafeEqual(h(event.headers["x-admin-password"] || ""), h(pw))) return { statusCode: 401, body: JSON.stringify({ ok: false, error: "Wrong password" }) };
  let b; try { b = JSON.parse(event.body || "{}"); } catch { return { statusCode: 400, body: "{}" }; }
  const ext = TYPES[b.type];
  if (!ext || typeof b.data !== "string") return { statusCode: 400, body: JSON.stringify({ ok: false, error: "Use a webp, jpg or png image" }) };
  const buf = Buffer.from(b.data, "base64");
  if (buf.length > 4.5 * 1024 * 1024) return { statusCode: 413, body: JSON.stringify({ ok: false, error: "Image over 4.5MB; compress it" }) };
  const key = crypto.randomBytes(8).toString("hex") + "." + ext;
  await store.set(key, buf, { metadata: { type: b.type } });
  return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, url: "/.netlify/functions/kp-poster?key=" + key }) };
};
