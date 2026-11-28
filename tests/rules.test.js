// Unit tests for the pure rules (pb_hooks/lib/rules.js). Run: npm run test:unit
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../pb_hooks/lib/rules.js");

const NOW = Date.parse("2026-11-28T15:00:00Z");
const DAY = R.DAY_MS;
const iso = (ms) => new Date(ms).toISOString();

test("normPhone: US formats to E.164, junk rejected", () => {
  assert.equal(R.normPhone("(313) 555-0110"), "+13135550110");
  assert.equal(R.normPhone("313.555.0110"), "+13135550110");
  assert.equal(R.normPhone("1 313 555 0110"), "+13135550110");
  assert.equal(R.normPhone("+44 20 7946 0958"), "+442079460958");
  for (const bad of ["12345", "", null, "313-555", "phone"]) assert.equal(R.normPhone(bad), "", String(bad));
});

test("normEmail: lowercased, invalid rejected", () => {
  assert.equal(R.normEmail("  Maria@Example.COM "), "maria@example.com");
  for (const bad of ["maria@", "@example.com", "maria example.com", "a@b.c", ""]) assert.equal(R.normEmail(bad), "", bad);
});

test("cleanLead: needs a name and a phone or email; cleans the rest (FR-03)", () => {
  assert.equal(R.cleanLead({ name: "", phone: "3135550110" }).error, "name is required");
  assert.equal(R.cleanLead({ name: "Ann", phone: "123" }).error, "a valid phone or email is required");
  const { lead } = R.cleanLead({ name: "  Ann Lee ", phone: "(313) 555-0110", zip: "48202abc", source: "evil", sms_consent: "on", service: "" });
  assert.deepEqual([lead.name, lead.phone, lead.zip, lead.source, lead.sms_consent, lead.service], ["Ann Lee", "+13135550110", "48202", "other", false, "General enquiry"]);
  assert.equal(R.cleanLead({ name: "A", email: "a@example.com", sms_consent: true }).lead.sms_consent, true);
  assert.equal(R.cleanLead({ name: "x".repeat(500), email: "a@example.com" }).lead.name.length, 120);
});

test("render fills known placeholders and leaves unknown ones visible", () => {
  assert.equal(R.render("Hi {first_name}, {window_1}?", { first_name: "Ann", window_1: "tomorrow" }), "Hi Ann, tomorrow?");
  assert.equal(R.render("Hi {nope}", {}), "Hi {nope}");
});

test("guardAiText: safe drafts pass, risky ones fall back to the template (BR-05)", () => {
  const ok = "Hi Maria, it's Peak Comfort HVAC. Sorry your AC is out. We have a tech free tomorrow 8 to 10 am or Thursday after 2. Which works?";
  assert.equal(R.guardAiText(ok, "Peak Comfort HVAC"), ok + " Reply STOP to opt out.");
  assert.equal(R.guardAiText(`"${ok} Reply STOP to opt out."`, "Peak Comfort HVAC"), ok + " Reply STOP to opt out.");
  const bad = [
    "Hi Maria, it's Peak Comfort HVAC. A repair is usually $150. Which day works?",           // price
    "Hi Maria, it's Peak Comfort HVAC. We guarantee same-day service. Which day works?",       // promise
    "Hi Maria, Peak Comfort HVAC here. Book at https://example.com/book please, thanks.",       // link
    "Hi Maria, it's Peak Comfort HVAC. Your compressor is probably dead, we can diagnose it.", // advice
    "Hi Maria, it's Peak Comfort HVAC. We offer a free estimate tomorrow. Which works?",        // free offer
    "Hi Maria, it's CoolAir Pros. Which time works for you this week?",                         // wrong business
    "Hi",                                                                                        // too short
    "Hi Maria, it's Peak Comfort HVAC. " + "x".repeat(300),                                     // too long
  ];
  for (const t of bad) assert.equal(R.guardAiText(t, "Peak Comfort HVAC"), "", t.slice(0, 60));
});

test("isStop: carrier STOP words only, as the whole message (FR-10)", () => {
  for (const s of ["STOP", " stop ", "Stop.", "UNSUBSCRIBE", "cancel", "End", "quit", "STOPALL", "opt out"]) assert.equal(R.isStop(s), true, s);
  for (const s of ["don't stop", "stop by tomorrow", "please cancel my appointment", "", "stopp"]) assert.equal(R.isStop(s), false, s);
});

test("isQuiet: overnight and same-day windows (BR-02)", () => {
  assert.deepEqual([22, 23, 0, 7, 8, 12, 19].map((h) => R.isQuiet(h, 20, 8)), [true, true, true, true, false, false, false]);
  assert.deepEqual([12, 13, 14].map((h) => R.isQuiet(h, 12, 14)), [true, true, false]);
  assert.equal(R.isQuiet(3, 0, 0), false);
});

test("nurtureChannel: falls back to email without SMS consent (BR-01)", () => {
  assert.deepEqual([1, 2, 3, 4].map((s) => R.nurtureChannel(s, true, true)), ["sms", "sms", "email", "sms"]);
  assert.deepEqual([1, 2, 3, 4].map((s) => R.nurtureChannel(s, false, true)), ["email", "email", "email", "email"]);
  assert.deepEqual([1, 3].map((s) => R.nurtureChannel(s, true, false)), ["sms", "sms"]);
  assert.equal(R.nurtureChannel(1, false, false), "");
});

test("dueAt counts from when the lead came in (FR-08)", () => {
  const offs = [120, 1440, 4320, 10080];
  assert.equal(R.dueAt(NOW, offs, 1), NOW + 2 * 3600000);
  assert.equal(R.dueAt(NOW, offs, 4), NOW + 7 * DAY);
  assert.equal(R.dueAt(NOW, offs, 5), null);
});

test("median handles odd, even and empty lists", () => {
  assert.equal(R.median([30, 10, 20]), 20);
  assert.equal(R.median([10, 20, 30, 40]), 25);
  assert.equal(R.median([]), null);
});

test("deskStats: counts by arrival, replies, booked, nurture (FR-11)", () => {
  const L = (daysAgo, extra) => Object.assign({ received_at: iso(NOW - daysAgo * DAY), speed_to_lead_s: 30, stage: "contacted", has_reply: false, next_touch_at: "" }, extra);
  const leads = [
    L(1, { speed_to_lead_s: 20, has_reply: true, stage: "booked" }), L(2, { speed_to_lead_s: 40, stage: "nurture", next_touch_at: iso(NOW + 3600000) }),
    L(3, { speed_to_lead_s: 70, has_reply: true, stage: "replied" }), L(5, { speed_to_lead_s: null, stage: "new" }),
    L(9, { stage: "nurture", next_touch_at: iso(NOW + 3 * DAY) }), L(40, { stage: "cold" }),
  ];
  const s = R.deskStats(leads, NOW, 7);
  assert.deepEqual([s.new_leads, s.prev_new_leads, s.median_speed_s, s.replied, s.booked, s.in_nurture, s.next_touch_today], [4, 1, 40, 2, 1, 2, 1]);
  assert.equal(s.under_60_pct, 2 / 3);
  assert.equal(R.deskStats([], NOW, 7).median_speed_s, null);
});

test("reactivationDue: cold 30 to 90 days, once per 90 days (FR-14)", () => {
  const lead = (age, extra) => Object.assign({ stage: "cold", received_at: iso(NOW - age * DAY), last_reactivated_at: "" }, extra);
  assert.deepEqual([20, 37, 60, 97, 120].map((a) => R.reactivationDue(lead(a), NOW)), [false, true, true, true, false]);
  assert.equal(R.reactivationDue(lead(60, { stage: "nurture" }), NOW), false);
  assert.equal(R.reactivationDue(lead(60, { last_reactivated_at: iso(NOW - 30 * DAY) }), NOW), false);
  assert.equal(R.reactivationDue(lead(60, { last_reactivated_at: iso(NOW - 91 * DAY) }), NOW), true);
});
