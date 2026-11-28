// Pure rules for leads and messages. No PocketBase or n8n globals, so the same file
// runs inside PocketBase (require), inside n8n Code nodes (pasted logic mirrors it) and in Node tests.

const DAY_MS = 86400000;
const DUPLICATE_WINDOW_MS = DAY_MS; // FR-04 / BR-06
const SOURCES = ["form", "meta", "google", "survey", "other"];

// US numbers to E.164. Accepts "(313) 555-0110", "313.555.0110", "+1 313 555 0110".
function normPhone(raw) {
  let d = String(raw || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = "+" + d.slice(1).replace(/\D/g, "");
  else if (d.length === 10) d = "+1" + d;
  else if (d.length === 11 && d.startsWith("1")) d = "+" + d;
  return /^\+[1-9]\d{9,14}$/.test(d) ? d : "";
}

function normEmail(raw) {
  const e = String(raw || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254 ? e : "";
}

const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

// FR-03: validates and cleans an incoming lead. Returns {lead} or {error}.
function cleanLead(input) {
  input = input || {};
  const name = clip(input.name, 120);
  const phone = normPhone(input.phone);
  const email = normEmail(input.email);
  if (!name) return { error: "name is required" };
  if (!phone && !email) return { error: "a valid phone or email is required" };
  const source = SOURCES.includes(input.source) ? input.source : "other";
  const received = Date.parse(input.received_at || "");
  return {
    lead: {
      name, phone, email,
      zip: clip(input.zip, 10).replace(/[^\d-]/g, ""),
      service: clip(input.service, 80) || "General enquiry",
      source,
      sms_consent: input.sms_consent === true || input.sms_consent === "true" || input.sms_consent === "1" || input.sms_consent === 1,
      received_at: new Date(isNaN(received) ? Date.now() : received).toISOString(),
      external_ref: clip(input.external_ref, 120),
    },
    // From project 02's survey: "nurture" = a Cold lead, follow-ups only and no instant booking text.
    route: input.route === "nurture" ? "nurture" : "instant",
    note: clip(input.note, 300),
  };
}

const firstName = (name) => clip(name, 120).split(/\s+/)[0] || "there";

function render(template, vars) {
  return String(template || "").replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

// BR-05: an AI-written first message must be short and safe, or we use the template.
// Returns the cleaned text, or "" to reject it.
function guardAiText(text, businessName) {
  let t = String(text || "").trim().replace(/^["'\s]+|["'\s]+$/g, "").replace(/\s+/g, " ");
  if (!t || t.length < 20 || t.length > 320) return "";
  if (/\$\s?\d|\d+\s?(dollars|bucks)\b/i.test(t)) return "";                     // no prices
  if (/\b(guarantee\w*|warrant(y|ies)|promise\w*|diagnos\w*|refund\w*)\b/i.test(t)) return ""; // no promises or advice
  if (/\bfree\s+(of charge|estimate|quote|inspection|diagnostic|service|visit)/i.test(t)) return ""; // no free offers ("a tech free tomorrow" is fine)
  if (/https?:\/\//i.test(t)) return "";                                          // no links
  if (businessName && !t.toLowerCase().includes(String(businessName).toLowerCase().split(" ")[0])) return ""; // must sign as the business
  if (!/stop/i.test(t)) t += " Reply STOP to opt out.";
  return t.length <= 320 ? t : "";
}

const median = (xs) => {
  const a = xs.filter((x) => typeof x === "number" && !isNaN(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

// ---------- M3: nurture, quiet hours, replies ----------

const NURTURE_STEPS = 4;                                   // FR-08: +2 h, day 1, day 3, day 7
const NURTURE_CHANNEL = { 1: "sms", 2: "sms", 3: "email", 4: "sms" };

// FR-10: the whole reply is a STOP keyword (carrier-standard list), any case, any spacing.
const STOP_WORDS = ["stop", "stopall", "unsubscribe", "cancel", "end", "quit", "optout", "opt out", "revoke"];
const isStop = (text) => STOP_WORDS.includes(String(text || "").trim().toLowerCase().replace(/[.!]+$/, "").replace(/\s+/g, " "));

// BR-02: quiet hours, e.g. start 20 end 8 = quiet from 20:00 to 07:59. start == end = never quiet.
function isQuiet(hour, start, end) {
  if (start === end) return false;
  return start > end ? (hour >= start || hour < end) : (hour >= start && hour < end);
}

// Which channel a nurture step uses for this lead, or "" if it can't be reached (BR-01).
function nurtureChannel(step, smsOk, emailOk) {
  const want = NURTURE_CHANNEL[step];
  if (want === "sms") return smsOk ? "sms" : emailOk ? "email" : "";
  return emailOk ? "email" : smsOk ? "sms" : "";
}

// When step n is due, counted from when the lead came in. offsets = minutes for steps 1..4.
function dueAt(receivedMs, offsets, step) {
  const m = offsets[step - 1];
  return typeof m === "number" ? receivedMs + m * 60000 : null;
}

// ---------- M4: lead desk numbers (FR-11) and reactivation (FR-14) ----------

// leads: [{received_at, speed_to_lead_s, stage, has_reply, next_touch_at}]. A lead counts in a
// period by when it came in. "Replied" = the lead texted back at least once (has a reply event).
function periodLeads(leads, fromMs, toMs) {
  return leads.filter((l) => { const t = Date.parse(String(l.received_at).replace(" ", "T")); return t > fromMs && t <= toMs; });
}
function deskStats(leads, nowMs, days) {
  const cur = periodLeads(leads, nowMs - days * DAY_MS, nowMs);
  const prev = periodLeads(leads, nowMs - 2 * days * DAY_MS, nowMs - days * DAY_MS);
  const speeds = cur.map((l) => l.speed_to_lead_s).filter((s) => typeof s === "number" && s >= 0);
  const replied = cur.filter((l) => l.has_reply).length;
  const booked = cur.filter((l) => l.stage === "booked").length;
  const nurturing = leads.filter((l) => (l.stage === "contacted" || l.stage === "nurture") && l.next_touch_at);
  const dueToday = nurturing.filter((l) => Date.parse(String(l.next_touch_at).replace(" ", "T")) <= nowMs + DAY_MS).length;
  return {
    days,
    new_leads: cur.length, prev_new_leads: prev.length,
    median_speed_s: median(speeds), under_60_pct: speeds.length ? speeds.filter((s) => s < 60).length / speeds.length : null,
    replied, replied_pct: cur.length ? replied / cur.length : null,
    booked, booked_pct: cur.length ? booked / cur.length : null,
    in_nurture: nurturing.length, next_touch_today: dueToday,
  };
}

// FR-14: cold leads that came in 37 to 97 days ago (cold since day 7, so cold 30 to 90 days),
// not reactivated in the last 90 days. Returns true if this lead should get the one reactivation text.
function reactivationDue(lead, nowMs) {
  if (lead.stage !== "cold") return false;
  const recv = Date.parse(String(lead.received_at).replace(" ", "T"));
  const age = nowMs - recv;
  if (!(age >= 37 * DAY_MS && age <= 97 * DAY_MS)) return false;
  const last = lead.last_reactivated_at ? Date.parse(String(lead.last_reactivated_at).replace(" ", "T")) : NaN;
  return isNaN(last) || nowMs - last >= 90 * DAY_MS;
}

module.exports = {
  DAY_MS, DUPLICATE_WINDOW_MS, SOURCES, normPhone, normEmail, cleanLead, firstName, render, guardAiText, median,
  NURTURE_STEPS, NURTURE_CHANNEL, STOP_WORDS, isStop, isQuiet, nurtureChannel, dueAt,
  deskStats, reactivationDue,
};
