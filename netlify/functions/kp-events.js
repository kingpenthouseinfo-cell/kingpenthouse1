// Public: GET /.netlify/functions/kp-events -> { events: [...] } (admin-added events only)
const { getStore } = require("@netlify/blobs");
exports.handler = async () => {
  try {
    const store = getStore("kp-events");
    const raw = await store.get("events", { type: "json" });
    return { statusCode: 200, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=30" }, body: JSON.stringify({ events: raw || [] }) };
  } catch (e) {
    console.error("kp-events read failed:", e.message);
    return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: [] }) };
  }
};
