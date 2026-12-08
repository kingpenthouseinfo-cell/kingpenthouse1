# King Penthouse — /kp flyer page (Claude Code handoff)

## Goal
Standalone landing page at https://kingpenthouse.com/kp for people scanning flyer QR codes. Not linked in the site menu, but shows the site menu. Form submissions notify KP privately by email (Resend) and WhatsApp (Cloud API), server-side only.

## Files in this package
- `kp.html` — the finished page (design is final; do not restyle). Netlify serves it at `/kp` via pretty URLs.
- `support.js` — runtime the page needs (already on the site; overwrite is fine).
- `loc-2-lounge.jpg` — lounge photo used on the page (already on the site).
- `netlify/functions/kp-rsvp.js` — ready-to-use serverless function. Review, then deploy.

## Before changing anything
1. Inspect the repo: framework (plain static HTML), existing `netlify.toml`, functions directory setting.
2. If `netlify.toml` has no functions dir, add:
   ```toml
   [functions]
     directory = "netlify/functions"
   ```
3. Confirm `/kp` resolves to `kp.html` (Netlify Pretty URLs). If not, add `[[redirects]] from="/kp" to="/kp.html" status=200`.
4. Do not modify unrelated pages. Do not add /kp to the nav.

## Form → function contract
The page POSTs JSON to `/.netlify/functions/kp-rsvp`:
```json
{
  "name": "John",
  "contactMethod": "Email" | "WhatsApp",
  "contact": "john@example.com or +1 416…",
  "attendingAs": "Single woman" | "Single man" | "Couple" | "Other",
  "foundUs": "Sugar Daddy's" | "Toronto Sex Show" | "Other: <free text>",
  "source": "sexshow" | "sugardaddys" | "flyer" | "",   // from ?source= on the QR URL
  "ageConfirmed": true,
  "company": ""   // honeypot, must be empty
}
```
Response is always generic: `{ "ok": true }` (200) or `{ "ok": false }` (400/405/429). The page shows "REQUEST RECEIVED" on 200 and a generic retry message otherwise.

## Function behaviour (already implemented)
- Server-side validation of every field against allow-lists; email/phone format; age confirmation must be `true`.
- Sanitises input (strips control chars and angle brackets, length caps); HTML-escapes in email.
- Honeypot → silent fake success.
- Best-effort rate limit: 5 requests / 10 min per IP per function instance.
- Email + WhatsApp sent with `Promise.allSettled`; one failing never blocks the other; both failing logs a SERIOUS error. Provider errors only go to Netlify logs.
- Timestamp in America/Toronto.

## QR codes to print
- Toronto Sex Show: `https://kingpenthouse.com/kp?source=sexshow`
- Sugar Daddy's: `https://kingpenthouse.com/kp?source=sugardaddys`
- General flyer: `https://kingpenthouse.com/kp?source=flyer`
Flyer copy: **SCAN TO GET VERIFIED** · RSVP • UPCOMING PARTIES • PRIVATE EVENT DETAILS · kingpenthouse.com/kp

## Netlify environment variables (Site settings → Environment variables). Server-side only; no public prefixes.
| Variable | Value |
|---|---|
| RESEND_API_KEY | Resend API key |
| KP_NOTIFICATION_EMAIL | private admin inbox that receives RSVPs |
| KP_FROM_EMAIL | verified Resend sender, e.g. `KP RSVP <rsvp@kingpenthouse.com>` |
| WHATSAPP_ACCESS_TOKEN | Meta permanent system-user token |
| WHATSAPP_PHONE_NUMBER_ID | WhatsApp Business phone number ID (sender) |
| KP_ADMIN_WHATSAPP_NUMBER | admin number that receives alerts, digits with country code |
| WHATSAPP_TEMPLATE_NAME | approved utility template name |
| WHATSAPP_TEMPLATE_LANGUAGE | template language code, e.g. `en` or `en_US` |

## WhatsApp template to submit in Meta (Utility category)
Body, 7 variables in this order:
```
👑 King Penthouse — new RSVP
Name: {{1}}
Type: {{2}}
{{3}}: {{4}}
Found us: {{5}}
QR source: {{6}}
Submitted: {{7}}
```
Without `WHATSAPP_TEMPLATE_NAME` the function falls back to a free-form text message, which Meta only delivers inside a 24-hour customer-service window.

## Privacy checks to run before go-live
- `grep` the deployed `kp.html`, `support.js` and any bundles for: the admin phone number, admin email, any token, "wa.me", the venue address. Must find none.
- No `console.log` of submission data in the browser.
- Resend domain verified (SPF/DKIM) for kingpenthouse.com.

## Tests
1. Valid submission → 200, email arrives, WhatsApp arrives.
2. Missing/invalid field, ageConfirmed false, unknown attendingAs → 400, no notifications.
3. Honeypot filled → 200, no notifications.
4. Break RESEND_API_KEY → WhatsApp still sent, 200, error logged.
5. Break WHATSAPP_ACCESS_TOKEN → email still sent, 200, error logged.
6. 6 quick submissions from same IP → 429 on the 6th.
7. `?source=sexshow` appears in both notifications; `?source=<script>` is dropped.
