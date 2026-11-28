/// <reference path="../pb_data/types.d.ts" />
// Routes n8n calls. Protected by a shared secret in the X-Webhook-Secret header
// (WEBHOOK_SECRET in .env). Each handler runs in its own JS context, so helpers come
// from lib/ via require() inside the handler.

// Public, read-only: what the quote form needs (business name, phone, where to post).
routerAdd("GET", "/api/public/config", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  const s = L.getSettings(e.app);
  return e.json(200, {
    business_name: s.getString("business_name"),
    business_phone: s.getString("business_phone"),
    webhook: ($os.getenv("N8N_PUBLIC_URL") || "http://localhost:5678").replace(/\/+$/, "") + "/webhook/lead/form",
  });
});

routerAdd("POST", "/api/n8n/intake", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  if (!L.secretOk(e.request.header.get("X-Webhook-Secret"))) return e.json(401, { message: "unauthorized" });
  const r = L.intake(e.app, e.requestInfo().body);
  return e.json(r.code, r.body);
});

routerAdd("POST", "/api/n8n/compose", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  if (!L.secretOk(e.request.header.get("X-Webhook-Secret"))) return e.json(401, { message: "unauthorized" });
  const r = L.compose(e.app, e.requestInfo().body);
  return e.json(r.code, r.body);
});

routerAdd("POST", "/api/n8n/nurture/claim", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  if (!L.secretOk(e.request.header.get("X-Webhook-Secret"))) return e.json(401, { message: "unauthorized" });
  const r = L.claimDue(e.app, e.requestInfo().body);
  return e.json(r.code, r.body);
});

routerAdd("POST", "/api/n8n/reply", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  if (!L.secretOk(e.request.header.get("X-Webhook-Secret"))) return e.json(401, { message: "unauthorized" });
  const r = L.reply(e.app, e.requestInfo().body);
  return e.json(r.code, r.body);
});

routerAdd("POST", "/api/n8n/send", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  if (!L.secretOk(e.request.header.get("X-Webhook-Secret"))) return e.json(401, { message: "unauthorized" });
  const r = L.send(e.app, e.requestInfo().body);
  return e.json(r.code, r.body);
});
