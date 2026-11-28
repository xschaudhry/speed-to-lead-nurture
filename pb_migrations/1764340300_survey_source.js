/// <reference path="../pb_data/types.d.ts" />
// Project 02 hand-off (FRD-02 D-2): leads from the 9-question survey arrive with source "survey".
migrate((app) => {
  const c = app.findCollectionByNameOrId("leads");
  c.fields.getByName("source").values = ["form", "meta", "google", "survey", "other"];
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("leads");
  c.fields.getByName("source").values = ["form", "meta", "google", "other"];
  app.save(c);
});
