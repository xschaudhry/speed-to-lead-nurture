/// <reference path="../pb_data/types.d.ts" />
// Demo data for "Peak Comfort HVAC" (fictional, FR-18). Phone numbers use the reserved
// 555-01xx range; emails use example.com. Times are relative to the first run.

migrate((app) => {
  const MIN = 60000, DAY = 86400000, now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const make = (name, data) => {
    const r = new Record(app.findCollectionByNameOrId(name));
    for (const k in data) r.set(k, data[k]);
    app.save(r);
    return r;
  };

  make("settings", {
    business_name: "Peak Comfort HVAC",
    business_phone: "+13135550100",
    booking_window_1: "tomorrow 8 to 10 am",
    booking_window_2: "Thursday after 2 pm",
    time_zone: "America/Detroit",
    quiet_start_hour: 20, quiet_end_hour: 8,
    nurture_1_minutes: 120, nurture_2_minutes: 1440, nurture_3_minutes: 4320, nurture_4_minutes: 10080,
    owner_alert: "log",
    tpl_instant_sms: "Hi {first_name}, it's {business_name}. Thanks for reaching out about {service}. We can come by {window_1} or {window_2}. Which works for you? Reply STOP to opt out.",
    tpl_instant_email_subject: "Your {service} request with {business_name}",
    tpl_instant_email: "Hi {first_name},\n\nThanks for contacting {business_name} about {service}. We can come by {window_1} or {window_2}. Just reply to this email or call {business_phone} to book.\n\n{business_name}",
    tpl_alert: "New {source} lead: {name}, {service}{zip_part}. First reply sent in {speed}s. {link}",
    tpl_nurture_1: "Hi {first_name}, just checking you got our text about {service}. Happy to find a time that suits you.",
    tpl_nurture_2: "Hi {first_name}, {business_name} here. Still need help with {service}? We have openings this week.",
    tpl_nurture_3: "Hi {first_name},\n\nJust following up on your {service} request. Reply to this email or call {business_phone} and we'll get you booked.\n\n{business_name}",
    tpl_nurture_4: "Hi {first_name}, we'll stop texting about your {service} request. If you still need help, just reply here anytime.",
    tpl_ack: "Thanks {first_name}! Our office will confirm with you in a few minutes.",
    tpl_stop: "You're unsubscribed from {business_name} texts. No more messages will be sent.",
    tpl_reactivation: "Hi {first_name}, it's {business_name}. A while back you asked about {service}. Still need a hand? Reply and we'll find a time.",
  });

  const people = ["Maria Rodriguez", "James Turner", "Aisha Khan", "Ben Walker", "Priya Shah", "Tom Hughes", "Grace Lee", "Omar Haddad", "Lucy Bennett",
    "Daniel Kim", "Nora Fischer", "Sam Ortiz", "Hannah Price", "Victor Mensah", "Ella Novak", "Ravi Patel", "Chloe Martin", "Marcus Reed", "Ivy Chen",
    "Leo Brooks", "Zara Ali", "Owen Clarke", "Mia Santos", "Ethan Gray", "Layla Hassan", "Noah Fisher", "Sofia Rossi", "Liam Murphy", "Ava Thompson", "Kofi Asante"];
  const services = ["AC not cooling", "Furnace repair", "New system quote", "Duct cleaning", "Heat pump service", "Thermostat install", "AC tune-up", "No heat"];
  const sources = ["form", "meta", "google", "form", "meta", "form"];
  // [stage, nurture_step, replied?] cycling through realistic outcomes
  const outcomes = [["booked", 0, true], ["contacted", 0, false], ["replied", 0, true], ["nurture", 2, false], ["booked", 1, true], ["nurture", 3, false],
    ["stopped", 1, false], ["cold", 4, false], ["booked", 0, true], ["nurture", 1, false], ["lost", 2, true], ["replied", 1, true]];
  const speeds = [38, 22, 41, 35, 29, 44, 19, 52, 31, 27, 46, 33, 24, 40, 36];

  people.forEach((name, i) => {
    const received = now - Math.floor((i * 11.3) % 14 * DAY) - (i % 9) * 47 * MIN - 3 * 3600000;
    const [stage, step, replied] = outcomes[i % outcomes.length];
    const speed = speeds[i % speeds.length];
    const source = sources[i % sources.length];
    const consent = !(source === "google" && i % 4 === 1);
    const first = name.split(" ")[0];
    const svc = services[i % services.length];
    const lead = make("leads", {
      name, phone: "+1313555" + String(200 + i).padStart(4, "0"), email: name.toLowerCase().replace(" ", ".") + "@example.com",
      zip: String(48201 + (i % 9)), service: svc, source, sms_consent: consent,
      received_at: iso(received), first_reply_at: iso(received + speed * 1000), speed_to_lead_s: speed,
      stage, nurture_step: step,
      next_touch_at: stage === "nurture" || stage === "contacted" ? iso(now + (i % 3 + 1) * 5 * 3600000) : "",
    });
    const ev = (type, detail, at) => make("events", { lead: lead.id, type, detail, at: iso(at) });
    const msg = (channel, purpose, body, at, extra) => make("messages", Object.assign({ lead: lead.id, channel, purpose, body, to: channel === "sms" ? lead.getString("phone") : channel === "email" ? lead.getString("email") : "owner log",
      written_by: "template", mode: "demo", status: "logged", sent_at: iso(at) }, extra || {}));

    ev("received", `${source} lead: ${svc}`, received);
    const t = received + speed * 1000;
    if (consent) msg("sms", "instant", `Hi ${first}, it's Peak Comfort HVAC. Thanks for reaching out about ${svc.toLowerCase()}. We can come by tomorrow 8 to 10 am or Thursday after 2 pm. Which works for you? Reply STOP to opt out.`, t, { written_by: i % 3 ? "ai" : "template" });
    else msg("sms", "instant", "(not sent)", t, { status: "skipped", error: "no consent" });
    msg("email", "instant", `Hi ${first},\n\nThanks for contacting Peak Comfort HVAC about ${svc.toLowerCase()}...`, t + 900, { subject: `Your ${svc.toLowerCase()} request with Peak Comfort HVAC` });
    msg("slack", "alert", `New ${source} lead: ${name}, ${svc}. First reply sent in ${speed}s.`, t + 2000);
    ev("message", `Sent sms (instant${i % 3 ? ", AI" : ""})`, t);
    ev("stage_change", `Contacted · first reply in ${speed} s`, t);
    for (let s = 1; s <= step; s++) {
      const at = received + [0, 2 * 3600000, DAY, 3 * DAY, 7 * DAY][s];
      const tpl = [, `Hi ${first}, just checking you got our text about ${svc}. Happy to find a time that suits you.`, `Hi ${first}, Peak Comfort HVAC here. Still need help with ${svc}? We have openings this week.`,
        `Hi ${first},

Just following up on your ${svc} request. Reply to this email or call +13135550100 and we'll get you booked.

Peak Comfort HVAC`, `Hi ${first}, we'll stop texting about your ${svc} request. If you still need help, just reply here anytime.`][s];
      if (at < now) { msg(s === 3 ? "email" : "sms", "nurture_" + s, tpl, at, s === 3 ? { subject: `Following up on your ${svc} request` } : {}); ev("message", `Sent ${s === 3 ? "email" : "sms"} (nurture_${s})`, at); }
    }
    if (replied) {
      const at = t + (4 + i % 30) * MIN;
      ev("reply", stage === "lost" ? "went with another company, thanks" : "tomorrow morning works", at);
      msg("sms", "ack", `Thanks ${first}! Our office will confirm with you in a few minutes.`, at + 3000);
      msg("slack", "alert", `${name} replied: "tomorrow morning works"`, at + 3500);
    }
    if (stage === "booked") ev("stage_change", "Booked by office", t + 45 * MIN);
    if (stage === "stopped") { ev("stop", "Replied STOP", t + 20 * MIN); msg("sms", "stop_confirm", "You're unsubscribed from Peak Comfort HVAC texts. No more messages will be sent.", t + 20 * MIN + 2000); }
    if (stage === "cold") ev("stage_change", "No reply after day 7: cold", received + 7 * DAY + 60000);
  });

  // Older cold leads for the weekly reactivation (FR-14): 45 and 60 days old qualify, 120 days is too old.
  [["Grace Ward", 45], ["Felix Moreau", 60], ["Iris Blake", 120]].forEach(([name, age], i) => {
    const received = now - age * DAY;
    const l = make("leads", {
      name, phone: "+1313555" + String(260 + i).padStart(4, "0"), email: name.toLowerCase().replace(" ", ".") + "@example.com",
      zip: "48203", service: services[(i + 2) % services.length], source: "form", sms_consent: true,
      received_at: iso(received), first_reply_at: iso(received + 30000), speed_to_lead_s: 30, stage: "cold", nurture_step: 4, next_touch_at: "",
    });
    make("events", { lead: l.id, type: "received", detail: "form lead", at: iso(received) });
    make("events", { lead: l.id, type: "stage_change", detail: "No reply after day 7: cold", at: iso(received + 7 * DAY + 60000) });
  });
}, (app) => {
  for (const n of ["messages", "events", "leads", "settings"]) app.db().newQuery(`DELETE FROM ${n}`).execute();
});
