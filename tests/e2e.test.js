// End-to-end: a real lead store (PocketBase) and a real n8n on throwaway folders, all four
// workflows imported and published, then the FRD acceptance criteria through real webhooks.
// Needs `npm install` and scripts/get-pocketbase.ps1 first. Takes about a minute. Run: npm run test:e2e
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..");
const WIN = process.platform === "win32";
const PB_BIN = path.join(ROOT, "bin", WIN ? "pocketbase.exe" : "pocketbase");
const N8N_BIN = path.join(ROOT, "node_modules", ".bin", WIN ? "n8n.cmd" : "n8n");
const PB_PORT = 8097, N8N_PORT = 5681, BOOK_PORT = 8098;
const http = require("node:http");
const BOOKING_SECRET = crypto.randomBytes(24).toString("hex");
// Stands in for project 03's booking-link route.
const linkCalls = [];
let linkStatus = 200;
const bookStub = http.createServer((req, res) => {
  let data = ""; req.on("data", (c) => (data += c));
  req.on("end", () => {
    const body = JSON.parse(data || "{}");
    linkCalls.push({ secret: req.headers["x-booking-secret"], body });
    res.writeHead(linkStatus, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ link_id: "B".repeat(24), url: "http://booking.test/book.html?l=" + (body.external_ref || "x").replace(/[^a-z0-9]/gi, "") }));
  });
});
const PB = `http://127.0.0.1:${PB_PORT}`, HOOK = `http://localhost:${N8N_PORT}/webhook`;
const SECRET = crypto.randomBytes(24).toString("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pbProc, n8nProc, tmp, token;
const env = () => ({
  ...process.env, WEBHOOK_SECRET: SECRET, PB_URL: PB, N8N_PUBLIC_URL: `http://localhost:${N8N_PORT}`, MESSAGE_MODE: "demo", ANTHROPIC_API_KEY: "",
  N8N_USER_FOLDER: path.join(tmp, "n8n"), N8N_PORT: String(N8N_PORT), N8N_DIAGNOSTICS_ENABLED: "false", N8N_VERSION_NOTIFICATIONS_ENABLED: "false",
  N8N_PERSONALIZATION_ENABLED: "false", N8N_SECURE_COOKIE: "false", N8N_BLOCK_ENV_ACCESS_IN_NODE: "false", GENERIC_TIMEZONE: "America/Detroit",
  BOOKING_API: `http://127.0.0.1:${BOOK_PORT}`, BOOKING_SECRET,
});

async function call(method, url, body, headers) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json", ...(headers || {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const n8 = (route, body) => call("POST", PB + route, body, { "X-Webhook-Secret": SECRET });
const adm = (method, p, body) => call(method, PB + p, body, { Authorization: token });
const list = async (col, filter) => (await adm("GET", `/api/collections/${col}/records?perPage=200${filter ? "&filter=" + encodeURIComponent(filter) : ""}`)).body.items;
async function waitFor(fn, ms = 30000) { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await sleep(400); } }
const leadByPhone = (p) => waitFor(async () => (await list("leads", `phone = '${p}'`))[0]);
const iso = (ms) => new Date(ms).toISOString().replace("T", " ");

test.before(async () => {
  assert.ok(fs.existsSync(PB_BIN), "PocketBase missing: run scripts/get-pocketbase.ps1");
  assert.ok(fs.existsSync(N8N_BIN), "n8n missing: run npm install");
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stl-e2e-"));
  await new Promise((r) => bookStub.listen(BOOK_PORT, "127.0.0.1", r));
  const pbDirs = ["--dir", path.join(tmp, "pb"), "--hooksDir", path.join(ROOT, "pb_hooks"), "--migrationsDir", path.join(ROOT, "pb_migrations")];
  const pw = "p" + crypto.randomBytes(18).toString("base64url"); // never starts with "-" (read as a flag)
  execFileSync(PB_BIN, ["superuser", "upsert", "e2e@example.test", pw, ...pbDirs], { stdio: "ignore" });
  pbProc = spawn(PB_BIN, ["serve", ...pbDirs, "--publicDir", path.join(ROOT, "pb_public"), "--http", `127.0.0.1:${PB_PORT}`], { stdio: "ignore", env: env() });
  for (const f of fs.readdirSync(path.join(ROOT, "n8n", "workflows")).filter((x) => x.endsWith(".json"))) {
    const file = path.join(ROOT, "n8n", "workflows", f);
    const id = JSON.parse(fs.readFileSync(file, "utf8")).id;
    execFileSync(N8N_BIN, ["import:workflow", `--input=${file}`], { stdio: "ignore", env: env(), shell: WIN });
    execFileSync(N8N_BIN, ["publish:workflow", `--id=${id}`], { stdio: "ignore", env: env(), shell: WIN });
  }
  n8nProc = spawn(N8N_BIN, ["start"], { stdio: "ignore", env: env(), shell: WIN });
  const auth = await waitFor(async () => { try { const r = await call("POST", PB + "/api/collections/_superusers/auth-with-password", { identity: "e2e@example.test", password: pw }); return r.status === 200 && r.body; } catch (_) { return null; } });
  token = auth.token;
  // n8n says healthy a moment before its webhooks are registered: wait for a webhook to answer
  const ready = await waitFor(async () => { try { return (await call("POST", `${HOOK}/lead/reply?key=probe`, {})).status === 200; } catch (_) { return false; } }, 120000);
  assert.ok(ready, "n8n webhooks did not come up");
});

test.after(() => {
  for (const p of [n8nProc, pbProc]) { try { if (WIN) execFileSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }); else p.kill(); } catch (_) {} }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
  bookStub.close();
});

test("seed and closed data", async () => {
  assert.equal((await list("leads")).length, 33);
  for (const col of ["leads", "events", "messages", "settings"]) assert.notEqual((await call("GET", `${PB}/api/collections/${col}/records`)).status, 200, col);
  assert.equal((await call("GET", `${PB}/api/desk/stats`)).status, 401);
  assert.equal((await call("POST", `${PB}/api/n8n/intake`, {})).status, 401);
});

test("AC-01 + AC-02: form lead gets text, email and owner alert in under 60 s (template, no AI key)", async () => {
  await call("POST", `${HOOK}/lead/form`, { name: "Rosa Delgado", phone: "(313) 555-0170", email: "rosa@example.com", zip: "48202", service: "AC repair", sms_consent: true });
  const lead = await leadByPhone("+13135550170");
  const msgs = await waitFor(async () => { const m = await list("messages", `lead = '${lead.id}'`); return m.length >= 3 && m; });
  const sms = msgs.find((m) => m.channel === "sms" && m.purpose === "instant");
  assert.equal(sms.written_by, "template");
  assert.ok(msgs.some((m) => m.channel === "email") && msgs.some((m) => m.channel === "slack"));
  const fresh = (await list("leads", `id = '${lead.id}'`))[0];
  assert.ok(fresh.speed_to_lead_s < 60 && fresh.stage === "contacted" && fresh.next_touch_at);
});

test("AC-03: repeat within 24 h merges, no second reply", async () => {
  await call("POST", `${HOOK}/lead/form`, { name: "Rosa D", phone: "313-555-0170", service: "AC", sms_consent: true });
  await sleep(3000);
  const leads = await list("leads", "phone = '+13135550170'");
  assert.equal(leads.length, 1);
  assert.equal((await list("messages", `lead = '${leads[0].id}' && purpose = 'instant' && channel = 'sms'`)).length, 1);
  assert.equal((await list("events", `lead = '${leads[0].id}' && type = 'duplicate'`)).length, 1);
});

test("AC-04: no consent means email only", async () => {
  await call("POST", `${HOOK}/lead/form`, { name: "Ken Ito", phone: "3135550171", email: "ken@example.com", service: "Furnace", sms_consent: false });
  const lead = await leadByPhone("+13135550171");
  const msgs = await waitFor(async () => { const m = await list("messages", `lead = '${lead.id}'`); return m.length >= 3 && m; });
  assert.equal(msgs.find((m) => m.channel === "sms").status, "skipped");
  assert.equal(msgs.find((m) => m.channel === "email").status, "logged");
});

test("AC-08: Meta and Google payloads; wrong keys create nothing", async () => {
  const meta = { entry: [{ changes: [{ value: { leadgen_id: "4410001", field_data: [{ name: "full_name", values: ["Dana Park"] }, { name: "phone_number", values: ["+13135550172"] }], custom_disclaimer_responses: [{ checkbox_key: "sms_consent", is_checked: "1" }] } }] }] };
  await call("POST", `${HOOK}/lead/meta`, meta, { "X-Webhook-Secret": SECRET });
  await call("POST", `${HOOK}/lead/google`, { lead_id: "g1", google_key: SECRET, user_column_data: [{ column_id: "FULL_NAME", string_value: "Sam Okafor" }, { column_id: "PHONE_NUMBER", string_value: "+13135550173" }, { column_id: "SMS_CONSENT", string_value: "Yes" }] });
  await call("POST", `${HOOK}/lead/google`, { lead_id: "g2", google_key: "wrong", user_column_data: [{ column_id: "FULL_NAME", string_value: "Evil" }, { column_id: "PHONE_NUMBER", string_value: "+13135550174" }] });
  assert.equal((await leadByPhone("+13135550172")).source, "meta");
  assert.equal((await leadByPhone("+13135550173")).source, "google");
  await sleep(2000);
  assert.equal((await list("leads", "phone = '+13135550174'")).length, 0);
});

test("AC-05: four follow-ups in order, quiet hours respected, then cold", async () => {
  const lead = await leadByPhone("+13135550170");
  const past = Date.now() - 8 * 86400000;
  await adm("PATCH", `/api/collections/leads/records/${lead.id}`, { received_at: iso(past), next_touch_at: iso(past + 7200000) });
  assert.deepEqual((await n8("/api/n8n/nurture/claim", { local_hour: 22 })).body.items, []);
  const got = [];
  for (let i = 0; i < 6; i++) got.push(...(await n8("/api/n8n/nurture/claim", { local_hour: 10 })).body.items.filter((x) => x.lead_id === lead.id));
  assert.deepEqual(got.map((x) => `${x.purpose}:${x.channel}`), ["nurture_1:sms", "nurture_2:sms", "nurture_3:email", "nurture_4:sms"]);
  assert.equal((await list("leads", `id = '${lead.id}'`))[0].stage, "cold");
});

test("AC-06: a reply through the webhook pauses follow-ups, acknowledges and alerts", async () => {
  const lead = await leadByPhone("+13135550172");
  await call("POST", `${HOOK}/lead/reply?key=${SECRET}`, { From: "+13135550172", Body: "tomorrow morning works" });
  const fresh = await waitFor(async () => { const l = (await list("leads", `id = '${lead.id}'`))[0]; return l.stage === "replied" && l; });
  assert.ok(fresh && !fresh.next_touch_at);
  const msgs = await waitFor(async () => { const m = await list("messages", `lead = '${lead.id}' && (purpose = 'ack' || (purpose = 'alert' && body ~ 'tomorrow morning'))`); return m.length >= 2 && m; });
  assert.ok(msgs, "ack + alert logged");
});

test("AC-07: STOP covers every enquiry from that number, and nothing is texted again", async () => {
  // a second, older enquiry from the same number still in follow-up
  // (created directly: intake would rightly merge it into today's lead as a repeat)
  const r = await adm("POST", "/api/collections/leads/records", { source: "form", name: "Sam O", phone: "+13135550173", service: "Older enquiry", sms_consent: true,
    received_at: iso(Date.now() - 3 * 86400000), stage: "nurture", nurture_step: 2, next_touch_at: iso(Date.now() - 60000) });
  const older = r.body.id;
  await call("POST", `${HOOK}/lead/reply?key=${SECRET}`, { From: "+13135550173", Body: "STOP" });
  const stopped = await waitFor(async () => { const l = await list("leads", "phone = '+13135550173'"); return l.every((x) => x.stage === "stopped") && l; });
  assert.ok(stopped && stopped.length === 2, "both enquiries opted out");
  assert.equal((await n8("/api/n8n/nurture/claim", { local_hour: 10 })).body.items.filter((x) => x.lead_id === older).length, 0);
  const s = await n8("/api/n8n/send", { lead_id: older, channel: "sms", purpose: "reactivation", body: "still need help?" });
  assert.equal(s.body.status, "skipped");
  // a brand-new enquiry from the same number is still never texted (phone-level opt-out)
  const n = await n8("/api/n8n/intake", { source: "meta", name: "Sam New", phone: "+13135550173", service: "New", sms_consent: true, received_at: new Date(Date.now() + 2 * 86400000).toISOString() });
  const s2 = await n8("/api/n8n/send", { lead_id: n.body.lead.id, channel: "sms", purpose: "instant", body: "hi" });
  assert.equal(s2.body.status, "skipped");
});

test("AC-09: desk numbers match a hand count", async () => {
  const leads = await list("leads"), replied = new Set((await list("events", "type = 'reply'")).map((e) => e.lead));
  const now = Date.now(), t = (s) => Date.parse(s.replace(" ", "T"));
  const s = (await adm("GET", "/api/desk/stats?days=30")).body;
  const cur = leads.filter((l) => t(l.received_at) > now - 30 * 86400000 && t(l.received_at) <= now);
  assert.equal(s.new_leads, cur.length);
  assert.equal(s.replied, cur.filter((l) => replied.has(l.id)).length);
  assert.equal(s.booked, cur.filter((l) => l.stage === "booked").length);
});

// Project 02 hand-off (FRD-02 FR-08 / AC-07): leads from the 9-question survey.
test("survey lead (Hot/Warm) gets the instant text; Cold goes to follow-ups with no booking text", async () => {
  const hdr = { "X-Webhook-Secret": SECRET };
  const base = { source: "survey", zip: "48202", sms_consent: true, received_at: new Date().toISOString() };
  await call("POST", `${HOOK}/lead/survey`, { ...base, route: "instant", name: "Maria Survey", phone: "3135550180", service: "AC repair",
    external_ref: "survey:abc", note: "Survey: score 95 (Hot) · Detroit (New Center) · Today" }, hdr);
  const hot = await leadByPhone("+13135550180");
  assert.equal(hot.source, "survey");
  const msgs = await waitFor(async () => { const m = await list("messages", `lead = '${hot.id}'`); return m.length >= 2 && m; });
  assert.ok(msgs.some((m) => m.channel === "sms" && m.purpose === "instant"));
  const ev = await list("events", `lead = '${hot.id}' && type = 'received'`);
  assert.match(ev[0].detail, /score 95 \(Hot\)/);

  await call("POST", `${HOOK}/lead/survey`, { ...base, route: "nurture", name: "Sam Survey", phone: "3135550181", service: "a tune-up",
    note: "Survey: score 17 (Cold)" }, hdr);
  const cold = await leadByPhone("+13135550181");
  assert.equal(cold.stage, "nurture");
  assert.equal(cold.nurture_step, 0);
  assert.ok(cold.next_touch_at, "first follow-up is scheduled");
  await sleep(3000);
  assert.equal((await list("messages", `lead = '${cold.id}'`)).length, 0, "no instant booking text for a Cold lead");

  await call("POST", `${HOOK}/lead/survey`, { ...base, route: "instant", name: "No Secret", phone: "3135550182" }, { "X-Webhook-Secret": "wrong" });
  await sleep(2500);
  assert.equal((await list("leads", "phone = '+13135550182'")).length, 0, "wrong secret: no lead");
});

// Project 03 (FRD-03 D-5): the first text links to real free times instead of two fixed ones.
test("first reply offers a booking link from project 03; a survey lead reuses its link; fallback to two times", async () => {
  linkCalls.length = 0; linkStatus = 200;
  await call("POST", `${HOOK}/lead/form`, { name: "Lucy Bennett", phone: "(313) 555-0193", email: "lucy@example.com", zip: "48202", service: "AC repair", sms_consent: true });
  const lead = await leadByPhone("+13135550193");
  const msgs = await waitFor(async () => { const m = await list("messages", `lead = '${lead.id}'`); return m.length >= 2 && m; });
  const sms = msgs.find((m) => m.channel === "sms" && m.purpose === "instant"), email = msgs.find((m) => m.channel === "email");
  const url = "http://booking.test/book.html?l=lead" + lead.id;
  assert.equal(sms.body, `Hi Lucy, it's Peak Comfort HVAC. Thanks for reaching out about AC repair. Pick a time that suits you: ${url} Reply STOP to opt out.`);
  assert.ok(email.body.includes(url));
  assert.equal(linkCalls[0].secret, BOOKING_SECRET);
  assert.deepEqual([linkCalls[0].body.source, linkCalls[0].body.name, linkCalls[0].body.need], ["speed_to_lead", "Lucy Bennett", "AC repair"]);

  await call("POST", `${HOOK}/lead/survey`, { source: "survey", route: "instant", name: "Nora Survey", phone: "3135550194", service: "AC repair", sms_consent: true,
    received_at: new Date().toISOString(), external_ref: "survey:abc123", note: "Survey: score 95 (Hot)" }, { "X-Webhook-Secret": SECRET });
  const s2 = await leadByPhone("+13135550194");
  const m2 = await waitFor(async () => (await list("messages", `lead = '${s2.id}' && channel = 'sms'`))[0]);
  assert.ok(m2.body.includes("http://booking.test/book.html?l=surveyabc123"), "same reference as the survey, so project 03 returns the survey's link");

  linkStatus = 500;
  await call("POST", `${HOOK}/lead/form`, { name: "Owen Clarke", phone: "(313) 555-0195", zip: "48202", service: "No heat", sms_consent: true });
  const l3 = await leadByPhone("+13135550195");
  const m3 = await waitFor(async () => (await list("messages", `lead = '${l3.id}' && channel = 'sms'`))[0]);
  assert.match(m3.body, /We can come by tomorrow 8 to 10 am or Thursday after 2 pm/);
  assert.ok((await list("events", `lead = '${l3.id}' && type = 'note'`)).some((e) => /Booking link unavailable/.test(e.detail)));
  linkStatus = 200;
});
