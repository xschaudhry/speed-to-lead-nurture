/// <reference path="../pb_data/types.d.ts" />
// M5: PocketBase's built-in rate limiter. Public config and the n8n routes get a per-IP cap;
// sign-in attempts are slowed; everything else keeps PocketBase's defaults.
migrate((app) => {
  const s = app.settings();
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [
    { label: "/api/public/", maxRequests: 60, duration: 60, audience: "@guest" },
    { label: "/api/n8n/", maxRequests: 600, duration: 60 },
    { label: "*:auth", maxRequests: 5, duration: 15 },
    { label: "*:create", maxRequests: 20, duration: 5 },
    { label: "/api/batch", maxRequests: 3, duration: 1 },
    { label: "/api/", maxRequests: 300, duration: 10 },
  ];
  app.save(s);
}, (app) => {
  const s = app.settings();
  s.rateLimits.enabled = false;
  app.save(s);
});
