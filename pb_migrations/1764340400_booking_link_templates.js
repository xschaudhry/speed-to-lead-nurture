/// <reference path="../pb_data/types.d.ts" />
// Project 03 hand-over (FRD-03 D-5): first-reply wording with a booking link instead of two fixed times.
// Used when BOOKING_API is set and project 03 answers; otherwise the two-time templates are used as before.
migrate((app) => {
  const c = app.findCollectionByNameOrId("settings");
  c.fields.add(new TextField({ name: "tpl_instant_sms_link", max: 480 }));
  c.fields.add(new TextField({ name: "tpl_instant_email_link", max: 2000 }));
  app.save(c);
  const s = app.findFirstRecordByFilter("settings", "id != ''");
  s.set("tpl_instant_sms_link", "Hi {first_name}, it's {business_name}. Thanks for reaching out about {service}. Pick a time that suits you: {booking_link} Reply STOP to opt out.");
  s.set("tpl_instant_email_link", "Hi {first_name},\n\nThanks for contacting {business_name} about {service}. You can pick a time for a tech to come out here: {booking_link}\n\nOr call {business_phone} and we'll book you in.\n\n{business_name}");
  app.save(s);
}, (app) => {
  const c = app.findCollectionByNameOrId("settings");
  c.fields.removeByName("tpl_instant_sms_link");
  c.fields.removeByName("tpl_instant_email_link");
  app.save(c);
});
