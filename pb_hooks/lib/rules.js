// Pure rules for leads and messages. No PocketBase or n8n globals, so the same file
// runs inside PocketBase (require), inside n8n Code nodes (pasted logic mirrors it) and in Node tests.

const DAY_MS = 86400000;
const DUPLICATE_WINDOW_MS = DAY_MS; // FR-04 / BR-06
const SOURCES = ["form", "meta", "google", "other"];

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

module.exports = { DAY_MS, DUPLICATE_WINDOW_MS, SOURCES, normPhone, normEmail, cleanLead, firstName, render, guardAiText, median };
