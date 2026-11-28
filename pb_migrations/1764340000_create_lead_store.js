/// <reference path="../pb_data/types.d.ts" />
// Lead store schema (FRD section 8). API rules null = superuser only.
// n8n talks to custom routes in pb_hooks protected by a shared secret.

const created = () => ({ name: "created", type: "autodate", onCreate: true, onUpdate: false });
const updated = () => ({ name: "updated", type: "autodate", onCreate: true, onUpdate: true });
const txt = (name, max, extra) => Object.assign({ name, type: "text", max: max || 500 }, extra || {});
const num = (name, min, max) => ({ name, type: "number", min, max, onlyInt: true });

migrate((app) => {
  const leads = new Collection({
    type: "base",
    name: "leads",
    fields: [
      txt("name", 120, { required: true }),
      txt("phone", 20), { name: "email", type: "email" }, txt("zip", 10), txt("service", 80),
      { name: "source", type: "select", required: true, maxSelect: 1, values: ["form", "meta", "google", "other"] },
      { name: "sms_consent", type: "bool" },
      { name: "received_at", type: "date", required: true },
      { name: "first_reply_at", type: "date" },
      num("speed_to_lead_s", 0, 864000),
      { name: "stage", type: "select", required: true, maxSelect: 1, values: ["new", "contacted", "replied", "booked", "nurture", "cold", "lost", "stopped"] },
      num("nurture_step", 0, 10),
      { name: "next_touch_at", type: "date" },
      { name: "last_reactivated_at", type: "date" },
      txt("external_ref", 120),
      created(), updated(),
    ],
    indexes: [
      "CREATE INDEX idx_leads_phone ON leads (phone)",
      "CREATE INDEX idx_leads_email ON leads (email)",
      "CREATE INDEX idx_leads_stage_next ON leads (stage, next_touch_at)",
    ],
  });
  app.save(leads);

  app.save(new Collection({
    type: "base",
    name: "events",
    fields: [
      { name: "lead", type: "relation", required: true, collectionId: leads.id, maxSelect: 1, cascadeDelete: true },
      { name: "type", type: "select", required: true, maxSelect: 1, values: ["received", "duplicate", "message", "reply", "alert", "stage_change", "stop", "note"] },
      txt("detail", 1000),
      { name: "at", type: "date", required: true },
      created(),
    ],
    indexes: ["CREATE INDEX idx_events_lead_at ON events (lead, at)"],
  }));

  app.save(new Collection({
    type: "base",
    name: "messages",
    fields: [
      { name: "lead", type: "relation", collectionId: leads.id, maxSelect: 1, cascadeDelete: true },
      { name: "channel", type: "select", required: true, maxSelect: 1, values: ["sms", "email", "slack"] },
      txt("purpose", 40, { required: true }),
      txt("to", 120), txt("subject", 200), txt("body", 2000),
      { name: "written_by", type: "select", maxSelect: 1, values: ["ai", "template", "system"] },
      { name: "mode", type: "select", required: true, maxSelect: 1, values: ["demo", "live"] },
      { name: "status", type: "select", required: true, maxSelect: 1, values: ["logged", "sent", "failed", "skipped"] },
      txt("error", 500),
      { name: "sent_at", type: "date" },
      created(),
    ],
    indexes: ["CREATE INDEX idx_messages_lead ON messages (lead, sent_at)"],
  }));

  app.save(new Collection({
    type: "base",
    name: "settings",
    fields: [
      txt("business_name", 120, { required: true }), txt("business_phone", 30),
      txt("booking_window_1", 80), txt("booking_window_2", 80),
      txt("time_zone", 60), num("quiet_start_hour", 0, 24), num("quiet_end_hour", 0, 24),
      num("nurture_1_minutes", 0, 100000), num("nurture_2_minutes", 0, 100000), num("nurture_3_minutes", 0, 100000), num("nurture_4_minutes", 0, 100000),
      { name: "owner_alert", type: "select", maxSelect: 1, values: ["log", "slack"] },
      txt("tpl_instant_sms", 480), txt("tpl_instant_email_subject", 160), txt("tpl_instant_email", 2000),
      txt("tpl_alert", 480), txt("tpl_nurture_1", 480), txt("tpl_nurture_2", 480), txt("tpl_nurture_3", 2000), txt("tpl_nurture_4", 480),
      txt("tpl_ack", 480), txt("tpl_stop", 480), txt("tpl_reactivation", 480),
      created(), updated(),
    ],
  }));
}, (app) => {
  for (const n of ["settings", "messages", "events", "leads"]) {
    try { app.delete(app.findCollectionByNameOrId(n)); } catch (_) {}
  }
});
