/// <reference path="../pb_data/types.d.ts" />
// Lead desk routes (superuser only) and the reactivation claim n8n calls (shared secret).

routerAdd("GET", "/api/desk/stats", (e) => {
  const n = Number(e.request.url.query().get("days"));
  const days = [7, 30, 90].includes(n) ? n : 7;
  return e.json(200, require(`${__hooks}/lib/leads.js`).deskStats(e.app, days));
}, $apis.requireSuperuserAuth());

routerAdd("POST", "/api/desk/lead/{id}/action", (e) => {
  const r = require(`${__hooks}/lib/leads.js`).deskAction(e.app, e.request.pathValue("id"), (e.requestInfo().body || {}).action);
  return e.json(r.code, r.body);
}, $apis.requireSuperuserAuth());

routerAdd("POST", "/api/desk/lead/{id}/simulate-reply", (e) => {
  const text = String((e.requestInfo().body || {}).text || "").trim().slice(0, 300);
  if (!text) return e.json(400, { message: "text is required" });
  const r = require(`${__hooks}/lib/leads.js`).simulateReply(e.app, e.request.pathValue("id"), text);
  return e.json(r.code, r.body);
}, $apis.requireSuperuserAuth());

routerAdd("GET", "/api/desk/mode", (e) => {
  return e.json(200, { mode: $os.getenv("MESSAGE_MODE") === "live" ? "live" : "demo" });
}, $apis.requireSuperuserAuth());

routerAdd("POST", "/api/n8n/reactivation/claim", (e) => {
  const L = require(`${__hooks}/lib/leads.js`);
  if (!L.secretOk(e.request.header.get("X-Webhook-Secret"))) return e.json(401, { message: "unauthorized" });
  const r = L.claimReactivation(e.app, e.requestInfo().body);
  return e.json(r.code, r.body);
});
