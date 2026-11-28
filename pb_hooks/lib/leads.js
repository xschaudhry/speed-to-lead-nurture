/// <reference path="../../pb_data/types.d.ts" />
// PocketBase-bound lead logic: intake + dedupe (FR-03/04), the single sending layer
// (FR-13, BR-01) and speed-to-lead tracking (FR-05). Called from routes in n8n.pb.js.

const R = require(`${__hooks}/lib/rules.js`);
const nowIso = (ms) => new Date(ms === undefined ? Date.now() : ms).toISOString();
const pbDate = (iso) => String(iso).replace("T", " ");

// Shared-secret check for n8n's calls, compared in constant time. Needs a 16+ char secret.
function secretOk(got) {
  const want = $os.getenv("WEBHOOK_SECRET") || "";
  got = String(got || "");
  if (want.length < 16 || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

function getSettings(app) {
  const list = app.findRecordsByFilter("settings", "", "created", 1, 0);
  if (!list.length) throw new Error("settings record missing");
  return list[0];
}

function messageMode() { return $os.getenv("MESSAGE_MODE") === "live" ? "live" : "demo"; }

function addEvent(app, leadId, type, detail, atIso) {
  const e = new Record(app.findCollectionByNameOrId("events"));
  e.set("lead", leadId); e.set("type", type); e.set("detail", String(detail || "").slice(0, 1000)); e.set("at", atIso || nowIso());
  app.save(e);
  return e;
}

function settingsView(s) {
  const keys = ["business_name", "business_phone", "booking_window_1", "booking_window_2", "time_zone", "tpl_instant_sms",
    "tpl_instant_email_subject", "tpl_instant_email", "tpl_alert"];
  const out = {};
  for (const k of keys) out[k] = s.getString(k);
  out.booking_link_on = require(`${__hooks}/lib/bookinglink.js`).enabled(); // project 03: the AI doesn't name times
  return out;
}

// FR-03 + FR-04: save a lead, or merge it into one from the last 24 hours with the same phone/email.
function intake(app, body) {
  const c = R.cleanLead(body);
  if (c.error) return { code: 400, body: { message: c.error } };
  const lead = c.lead;
  const since = pbDate(nowIso(Date.parse(lead.received_at) - R.DUPLICATE_WINDOW_MS));
  const conds = [];
  const params = { since };
  if (lead.phone) { conds.push("phone = {:phone}"); params.phone = lead.phone; }
  if (lead.email) { conds.push("email = {:email}"); params.email = lead.email; }
  const existing = app.findRecordsByFilter("leads", `(${conds.join(" || ")}) && received_at >= {:since}`, "-received_at", 1, 0, params);
  const settings = getSettings(app);

  if (existing.length) {
    const rec = existing[0];
    addEvent(app, rec.id, "duplicate", `Same ${lead.phone && rec.getString("phone") === lead.phone ? "phone" : "email"} again via ${lead.source}: ${lead.service}`, lead.received_at);
    return { code: 200, body: { duplicate: true, lead: { id: rec.id } } };
  }

  const rec = new Record(app.findCollectionByNameOrId("leads"));
  for (const k in lead) rec.set(k, lead[k]);
  const nurture = c.route === "nurture";
  if (nurture) {
    // A Cold survey lead: straight into the follow-up sequence (first touch at the +2 h step), no instant text.
    rec.set("stage", "nurture");
    rec.set("nurture_step", 0);
    rec.set("next_touch_at", nowIso(R.dueAt(Date.parse(lead.received_at), offsets(settings), 1)));
  } else {
    rec.set("stage", "new");
  }
  app.save(rec);
  addEvent(app, rec.id, "received", `${lead.source} lead: ${lead.service}${lead.zip ? " · ZIP " + lead.zip : ""}${lead.sms_consent ? "" : " · no SMS consent"}`
    + (c.note ? ` · ${c.note}` : "") + (nurture ? " · Cold: follow-ups only" : ""), lead.received_at);
  return {
    code: 200,
    body: {
      duplicate: false,
      instant: !nurture,
      lead: { id: rec.id, first_name: R.firstName(lead.name), name: lead.name, service: lead.service, zip: lead.zip, source: lead.source,
        phone: lead.phone, email: lead.email, sms_ok: !!(lead.phone && lead.sms_consent), email_ok: !!lead.email, received_at: lead.received_at },
      settings: settingsView(settings),
    },
  };
}

// ---------- sending layer (FR-13) ----------

function base64(str) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes = unescape(encodeURIComponent(str));
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes.charCodeAt(i), b = bytes.charCodeAt(i + 1), c = bytes.charCodeAt(i + 2);
    const n = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63] + (isNaN(b) ? "=" : chars[(n >> 6) & 63]) + (isNaN(c) ? "=" : chars[n & 63]);
  }
  return out;
}

// Live delivery; returns "" on success or an error string. Retries once (NFR reliability).
function deliverLive(app, channel, to, subject, body) {
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (channel === "sms") {
        const sid = $os.getenv("TWILIO_ACCOUNT_SID"), tok = $os.getenv("TWILIO_AUTH_TOKEN"), from = $os.getenv("TWILIO_FROM_NUMBER");
        const res = $http.send({
          url: `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, method: "POST", timeout: 15,
          headers: { "Authorization": "Basic " + base64(`${sid}:${tok}`), "Content-Type": "application/x-www-form-urlencoded" },
          body: `To=${encodeURIComponent(to)}&From=${encodeURIComponent(from)}&Body=${encodeURIComponent(body)}`,
        });
        if (res.statusCode >= 200 && res.statusCode < 300) return "";
        lastErr = `Twilio HTTP ${res.statusCode}`;
      } else if (channel === "slack") {
        const url = $os.getenv("SLACK_WEBHOOK_URL");
        if (!url) return "SLACK_WEBHOOK_URL not set";
        const res = $http.send({ url, method: "POST", timeout: 10, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: body }) });
        if (res.statusCode >= 200 && res.statusCode < 300) return "";
        lastErr = `Slack HTTP ${res.statusCode}`;
      } else {
        const msg = new MailerMessage({
          from: { address: app.settings().meta.senderAddress, name: app.settings().meta.senderName },
          to: [{ address: to }], subject: subject || "", text: body,
        });
        app.newMailClient().send(msg);
        return "";
      }
    } catch (err) { lastErr = String(err).slice(0, 300); }
  }
  return lastErr || "send failed";
}

// One entry point for every outgoing message. Enforces consent and STOP (BR-01, BR-04),
// logs everything, and records speed-to-lead on the first instant message (FR-05).
function send(app, body) {
  body = body || {};
  const channel = ["sms", "email", "slack"].includes(body.channel) ? body.channel : "";
  const purpose = String(body.purpose || "").slice(0, 40);
  const text = String(body.body || "").slice(0, 2000);
  if (!channel || !purpose || !text) return { code: 400, body: { message: "channel, purpose and body are required" } };

  let lead = null;
  if (body.lead_id) { try { lead = app.findRecordById("leads", body.lead_id); } catch (_) { return { code: 404, body: { message: "lead not found" } }; } }
  if (!lead && channel !== "slack") return { code: 400, body: { message: "lead_id is required" } };

  const mode = messageMode();
  let to = "", skip = "";
  if (channel === "sms") {
    to = lead.getString("phone");
    if (!to) skip = "no phone";
    else if (!lead.getBool("sms_consent")) skip = "no consent";
  } else if (channel === "email") {
    to = lead.getString("email");
    if (!to) skip = "no email";
  } else {
    to = $os.getenv("SLACK_WEBHOOK_URL") ? "slack" : "owner log";
  }
  if (lead && lead.getString("stage") === "stopped" && purpose !== "stop_confirm" && channel !== "slack") skip = "opted out (STOP)";
  // Safety net: never text a number that replied STOP on any enquiry, even a newer one.
  if (!skip && channel === "sms" && purpose !== "stop_confirm" && to) {
    const stoppedElsewhere = app.findRecordsByFilter("leads", "phone = {:p} && stage = 'stopped'", "", 1, 0, { p: to });
    if (stoppedElsewhere.length) skip = "number opted out (STOP) on another enquiry";
  }

  let status = "logged", error = "";
  if (skip) { status = "skipped"; error = skip; }
  else if (mode === "live" && !(channel === "slack" && !$os.getenv("SLACK_WEBHOOK_URL"))) {
    error = deliverLive(app, channel, to, body.subject, text);
    status = error ? "failed" : "sent";
  }

  const sentAt = nowIso();
  const m = new Record(app.findCollectionByNameOrId("messages"));
  if (lead) m.set("lead", lead.id);
  m.set("channel", channel); m.set("purpose", purpose); m.set("to", to); m.set("subject", String(body.subject || "").slice(0, 200));
  m.set("body", text); m.set("written_by", ["ai", "template", "system"].includes(body.written_by) ? body.written_by : "system");
  m.set("mode", mode); m.set("status", status); m.set("error", error); m.set("sent_at", sentAt);
  app.save(m);

  let speed = null;
  if (lead) {
    addEvent(app, lead.id, channel === "slack" ? "alert" : "message",
      `${status === "skipped" ? "Skipped" : status === "failed" ? "Failed" : "Sent"} ${channel} (${purpose}${body.written_by === "ai" ? ", AI" : ""})${error ? ": " + error : ""}`, sentAt);
    // FR-05: speed-to-lead = first instant message that actually went out (logged in demo, sent in live)
    if (purpose === "instant" && status !== "skipped" && status !== "failed" && !lead.getString("first_reply_at")) {
      speed = Math.max(0, Math.round((Date.parse(sentAt) - Date.parse(lead.getString("received_at").replace(" ", "T"))) / 1000));
      lead.set("first_reply_at", sentAt);
      lead.set("speed_to_lead_s", speed);
      if (lead.getString("stage") === "new") {
        lead.set("stage", "contacted");
        // FR-08: schedule nurture step 1, counted from when the lead came in
        const recv = Date.parse(lead.getString("received_at").replace(" ", "T"));
        lead.set("nurture_step", 0);
        lead.set("next_touch_at", nowIso(R.dueAt(recv, offsets(getSettings(app)), 1)));
      }
      app.save(lead);
      addEvent(app, lead.id, "stage_change", `Contacted · first reply in ${speed} s`, sentAt);
    }
  }
  return { code: 200, body: { status, error, speed_to_lead_s: speed, message_id: m.id } };
}

// FR-06 + BR-05: turn the AI draft (if any) into the final messages. The AI text is used
// only if it passes the safety rules; otherwise the template goes out. One tested place
// for this logic instead of copying it into n8n.
function compose(app, body) {
  body = body || {};
  let lead;
  try { lead = app.findRecordById("leads", String(body.lead_id || "")); } catch (_) { return { code: 404, body: { message: "lead not found" } }; }
  const s = getSettings(app);
  const biz = s.getString("business_name");
  const zip = lead.getString("zip");
  const vars = {
    first_name: R.firstName(lead.getString("name")), name: lead.getString("name"), business_name: biz,
    business_phone: s.getString("business_phone"), service: lead.getString("service"),
    window_1: s.getString("booking_window_1"), window_2: s.getString("booking_window_2"),
    source: lead.getString("source"), zip_part: zip ? ", ZIP " + zip : "", speed: "{speed}",
    link: ($os.getenv("PB_URL") || "http://127.0.0.1:8095").replace(/\/+$/, "") + "/desk.html#" + lead.id,
  };
  const ai = R.guardAiText(body.ai_raw, biz);
  const note = String(body.ai_note || (body.ai_raw && !ai ? "AI draft failed the safety rules: template used" : ""));
  if (note) addEvent(app, lead.id, "note", note);
  // Project 03: a booking link to real free windows; without it, the two fixed times as before.
  const BL = require(`${__hooks}/lib/bookinglink.js`);
  const link = BL.forLead(lead);
  vars.booking_link = link;
  if (BL.enabled() && !link) addEvent(app, lead.id, "note", "Booking link unavailable: first text offers the two set times");
  const smsTpl = link ? s.getString("tpl_instant_sms_link") : s.getString("tpl_instant_sms");
  const emailTpl = link ? s.getString("tpl_instant_email_link") : s.getString("tpl_instant_email");
  return {
    code: 200,
    body: {
      lead_id: lead.id,
      sms: ai ? (link ? BL.withLink(ai, link) : ai) : R.render(smsTpl, vars),
      written_by: ai ? "ai" : "template",
      booking_link: link,
      email_subject: R.render(s.getString("tpl_instant_email_subject"), vars),
      email_body: R.render(emailTpl, vars),
      alert: R.render(s.getString("tpl_alert"), vars),
    },
  };
}

// ---------- M3: nurture schedule (FR-08), replies (FR-09) and STOP (FR-10) ----------

function offsets(s) {
  return [1, 2, 3, 4].map((n) => s.getInt(`nurture_${n}_minutes`));
}

function leadVars(lead, s) {
  return {
    first_name: R.firstName(lead.getString("name")), name: lead.getString("name"), business_name: s.getString("business_name"),
    business_phone: s.getString("business_phone"), service: lead.getString("service"),
  };
}

// Returns the follow-ups that are due now, and claims each one in a transaction (step and
// next time move forward first) so two scheduler runs can never send the same touch twice.
// local_hour comes from n8n (which knows the business time zone); quiet hours = send nothing.
function claimDue(app, body) {
  body = body || {};
  const s = getSettings(app);
  const hour = Number(body.local_hour);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return { code: 400, body: { message: "local_hour (0-23) is required" } };
  if (R.isQuiet(hour, s.getInt("quiet_start_hour"), s.getInt("quiet_end_hour"))) return { code: 200, body: { quiet: true, items: [] } };

  const offs = offsets(s);
  const due = app.findRecordsByFilter("leads", "(stage = 'contacted' || stage = 'nurture') && next_touch_at != '' && next_touch_at <= @now", "next_touch_at", 50, 0);
  const items = [];
  for (const d of due) {
    let item = null;
    app.runInTransaction((tx) => {
      const lead = tx.findRecordById("leads", d.id);
      const stage = lead.getString("stage");
      const next = lead.getString("next_touch_at");
      if (!(stage === "contacted" || stage === "nurture") || !next || Date.parse(next.replace(" ", "T")) > Date.now()) return; // claimed or changed meanwhile
      const step = lead.getInt("nurture_step") + 1;
      if (step > R.NURTURE_STEPS) { lead.set("stage", "cold"); lead.set("next_touch_at", ""); tx.save(lead); return; }
      const recv = Date.parse(lead.getString("received_at").replace(" ", "T"));
      const last = step >= R.NURTURE_STEPS;
      lead.set("nurture_step", step);
      lead.set("stage", last ? "cold" : "nurture");
      lead.set("next_touch_at", last ? "" : nowIso(R.dueAt(recv, offs, step + 1)));
      tx.save(lead);
      const channel = R.nurtureChannel(step, !!(lead.getString("phone") && lead.getBool("sms_consent")), !!lead.getString("email"));
      const vars = leadVars(lead, s);
      if (!channel) { addEvent(tx, lead.id, "note", `Nurture step ${step} skipped: no way to reach this lead`); }
      else item = {
        lead_id: lead.id, channel, purpose: "nurture_" + step,
        subject: channel === "email" ? R.render("Following up on your {service} request", vars) : "",
        body: R.render(s.getString("tpl_nurture_" + step), vars),
      };
      if (last) addEvent(tx, lead.id, "stage_change", "No reply after day 7: cold");
    });
    if (item) items.push(item);
  }
  return { code: 200, body: { quiet: false, items } };
}

// An inbound text. STOP opts out for good; anything else pauses the sequence and alerts the owner.
// Returns the messages n8n should send, so every send still goes through the one sending layer.
function reply(app, body) {
  body = body || {};
  const from = R.normPhone(body.from);
  const text = String(body.text || "").trim().slice(0, 1000);
  if (!from || !text) return { code: 400, body: { message: "from and text are required" } };
  const s = getSettings(app);
  const found = app.findRecordsByFilter("leads", "phone = {:p}", "-received_at", 1, 0, { p: from });
  if (!found.length) {
    return { code: 200, body: { action: "unknown", items: [{ channel: "slack", purpose: "alert", body: `Text from an unknown number ${from}: "${text}"` }] } };
  }
  const lead = found[0];
  const vars = leadVars(lead, s);
  const now = nowIso();

  // A number can belong to several lead records (enquiries more than 24 h apart).
  const sameNumber = app.findRecordsByFilter("leads", "phone = {:p} && id != {:id}", "", 100, 0, { p: from, id: lead.id });

  if (R.isStop(text)) {
    const already = lead.getString("stage") === "stopped";
    lead.set("stage", "stopped"); lead.set("next_touch_at", ""); app.save(lead);
    addEvent(app, lead.id, "stop", `Replied "${text}": opted out of all texts`, now);
    // STOP covers the number, not one record: opt out every other lead with it too.
    for (const other of sameNumber) {
      if (other.getString("stage") === "stopped") continue;
      other.set("stage", "stopped"); other.set("next_touch_at", ""); app.save(other);
      addEvent(app, other.id, "stop", `Same number replied "${text}" on another enquiry: opted out`, now);
    }
    const items = [{ lead_id: lead.id, channel: "slack", purpose: "alert", body: `${lead.getString("name")} opted out (replied ${text}).` }];
    if (!already) items.unshift({ lead_id: lead.id, channel: "sms", purpose: "stop_confirm", body: R.render(s.getString("tpl_stop"), vars) });
    return { code: 200, body: { action: "stop", lead_id: lead.id, items } };
  }

  const prev = lead.getString("stage");
  addEvent(app, lead.id, "reply", text, now);
  const items = [{ lead_id: lead.id, channel: "slack", purpose: "alert", body: `${lead.getString("name")} replied: "${text}" (${lead.getString("service")}). Call or confirm: ${lead.getString("phone")}` }];
  if (prev === "stopped") {
    return { code: 200, body: { action: "reply_after_stop", lead_id: lead.id, items } }; // owner sees it; we text nothing back
  }
  // Any reply pauses every open sequence for this number, not just the newest enquiry.
  for (const other of sameNumber) {
    if (!["new", "contacted", "nurture"].includes(other.getString("stage"))) continue;
    other.set("stage", "replied"); other.set("next_touch_at", ""); app.save(other);
    addEvent(app, other.id, "stage_change", "Same number replied on another enquiry: follow-ups paused", now);
  }
  if (!["booked", "lost", "replied"].includes(prev)) {
    lead.set("stage", "replied"); lead.set("next_touch_at", ""); app.save(lead);
    addEvent(app, lead.id, "stage_change", "Replied: follow-ups paused", now);
    items.unshift({ lead_id: lead.id, channel: "sms", purpose: "ack", body: R.render(s.getString("tpl_ack"), vars) });
  }
  return { code: 200, body: { action: "reply", lead_id: lead.id, items } };
}

// ---------- M4: lead desk + reactivation ----------

function deskStats(app, days) {
  const nowMs = Date.now();
  const from = nowIso(nowMs - 2 * days * R.DAY_MS).replace("T", " ");
  const repliedIds = new Set(app.findRecordsByFilter("events", "type = 'reply'", "", 100000, 0).map((e) => e.getString("lead")));
  const leads = app.findRecordsByFilter("leads", "received_at >= {:from} || ((stage = 'contacted' || stage = 'nurture') && next_touch_at != '')", "", 100000, 0, { from })
    .map((l) => ({
      received_at: l.getString("received_at"), stage: l.getString("stage"), next_touch_at: l.getString("next_touch_at"),
      speed_to_lead_s: l.getString("first_reply_at") ? l.getInt("speed_to_lead_s") : null, has_reply: repliedIds.has(l.id),
    }));
  return R.deskStats(leads, nowMs, days);
}

// FR-12: owner actions from the lead desk. Every one ends the follow-up sequence (BR-03).
function deskAction(app, id, action) {
  const map = { booked: ["booked", "Marked booked"], lost: ["lost", "Marked lost"], stop: ["stopped", "Owner stopped all messages"] };
  if (!map[action]) return { code: 400, body: { message: "action must be booked, lost or stop" } };
  let lead;
  try { lead = app.findRecordById("leads", id); } catch (_) { return { code: 404, body: { message: "lead not found" } }; }
  lead.set("stage", map[action][0]); lead.set("next_touch_at", "");
  app.save(lead);
  addEvent(app, lead.id, action === "stop" ? "stop" : "stage_change", map[action][1]);
  return { code: 200, body: { stage: map[action][0] } };
}

// Demo only: lets the owner try the reply/STOP flow from the desk without a phone or Twilio.
// Runs the same reply logic, then sends what it returns through the same sending layer.
function simulateReply(app, id, text) {
  let lead;
  try { lead = app.findRecordById("leads", id); } catch (_) { return { code: 404, body: { message: "lead not found" } }; }
  if (!lead.getString("phone")) return { code: 400, body: { message: "this lead has no phone number" } };
  const r = reply(app, { from: lead.getString("phone"), text });
  if (r.code !== 200) return r;
  for (const item of r.body.items) send(app, item);
  return { code: 200, body: { action: r.body.action, sent: r.body.items.length } };
}

// FR-14: weekly, one "still need help?" text (or email) to cold leads from 30 to 90 days ago.
function claimReactivation(app, body) {
  body = body || {};
  const s = getSettings(app);
  const hour = Number(body.local_hour);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return { code: 400, body: { message: "local_hour (0-23) is required" } };
  if (R.isQuiet(hour, s.getInt("quiet_start_hour"), s.getInt("quiet_end_hour"))) return { code: 200, body: { quiet: true, items: [] } };
  const nowMs = Date.now();
  const lo = nowIso(nowMs - 97 * R.DAY_MS).replace("T", " "), hi = nowIso(nowMs - 37 * R.DAY_MS).replace("T", " ");
  const cands = app.findRecordsByFilter("leads", "stage = 'cold' && received_at >= {:lo} && received_at <= {:hi}", "received_at", 200, 0, { lo, hi });
  const items = [];
  for (const c of cands) {
    let item = null;
    app.runInTransaction((tx) => {
      const lead = tx.findRecordById("leads", c.id);
      const view = { stage: lead.getString("stage"), received_at: lead.getString("received_at"), last_reactivated_at: lead.getString("last_reactivated_at") };
      if (!R.reactivationDue(view, nowMs)) return;
      const smsOk = !!(lead.getString("phone") && lead.getBool("sms_consent")), emailOk = !!lead.getString("email");
      const channel = smsOk ? "sms" : emailOk ? "email" : "";
      lead.set("last_reactivated_at", nowIso(nowMs)); tx.save(lead);
      if (!channel) { addEvent(tx, lead.id, "note", "Reactivation skipped: no way to reach this lead"); return; }
      const vars = leadVars(lead, s);
      addEvent(tx, lead.id, "note", "Reactivation message queued");
      item = { lead_id: lead.id, channel, purpose: "reactivation", subject: channel === "email" ? R.render("Still need help with {service}?", vars) : "", body: R.render(s.getString("tpl_reactivation"), vars) };
    });
    if (item) items.push(item);
  }
  return { code: 200, body: { quiet: false, items } };
}

module.exports = { secretOk, intake, send, compose, claimDue, reply, deskStats, deskAction, simulateReply, claimReactivation, getSettings, settingsView, addEvent, messageMode };
