// Settings (S5, FR-15).
(() => {
  const { $, api, toast } = PC;
  const form = $("#form");
  const NUM = ["nurture_1_minutes", "nurture_2_minutes", "nurture_3_minutes", "nurture_4_minutes", "quiet_start_hour", "quiet_end_hour"];
  const TXT = ["business_name", "business_phone", "booking_window_1", "booking_window_2", "owner_alert", "tpl_instant_sms", "tpl_instant_email_subject",
    "tpl_instant_email", "tpl_instant_sms_link", "tpl_instant_email_link", "tpl_nurture_1", "tpl_nurture_2", "tpl_nurture_3", "tpl_nurture_4", "tpl_ack", "tpl_stop", "tpl_reactivation"];
  let id = "";
  const fill = (t, v) => String(t || "").replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  const human = (m) => (m % 1440 === 0 ? `day ${m / 1440}` : m % 60 === 0 ? `+${m / 60} h` : `+${m} min`);

  function update() {
    const v = { first_name: "Maria", business_name: form.business_name.value || "Your business", service: "AC repair",
      business_phone: form.business_phone.value, window_1: form.booking_window_1.value, window_2: form.booking_window_2.value,
      booking_link: "https://book.example/b/7KQ2" };
    $("#preview").textContent = fill(form.tpl_instant_sms.value, v);
    for (const c of document.querySelectorAll(".count")) {
      const n = fill(form[c.dataset.for].value, v).length;
      c.textContent = `${n} characters · about ${Math.max(1, Math.ceil(n / 153))} SMS segment${n > 160 ? "s" : ""}`;
    }
    const ms = [1, 2, 3, 4].map((n) => Number(form[`nurture_${n}_minutes`].value));
    $("#timing").textContent = ms.every((m) => m > 0) ? `Schedule: ${ms.map(human).join(", ")}, counted from when the lead came in. No follow-ups between ${form.quiet_start_hour.value}:00 and ${form.quiet_end_hour.value}:00.` : "";
  }

  function validate(d) {
    if (!d.business_name.trim()) return "Business name is required.";
    const ms = [1, 2, 3, 4].map((n) => d[`nurture_${n}_minutes`]);
    if (ms.some((m) => !(m >= 1))) return "Every follow-up needs a time of at least 1 minute.";
    if (ms.some((m, i) => i && m <= ms[i - 1])) return "Each follow-up must come after the one before it.";
    if (!/stop/i.test(d.tpl_instant_sms) || (d.tpl_instant_sms_link && !/stop/i.test(d.tpl_instant_sms_link))) return "Keep \"Reply STOP to opt out\" in the first texts.";
    if (d.tpl_instant_sms_link && d.tpl_instant_sms_link.indexOf("{booking_link}") < 0) return "The booking-link text needs {booking_link}.";
    return "";
  }

  async function load() {
    const r = await api("/api/collections/settings/records?perPage=1&sort=created");
    const s = r.items[0];
    if (!s) { $("#err").textContent = "No settings record found."; return; }
    id = s.id;
    for (const f of [...NUM, ...TXT, "time_zone"]) if (form[f]) form[f].value = s[f] ?? "";
    update();
  }
  form.addEventListener("input", () => { $("#err").textContent = ""; update(); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = {};
    for (const f of NUM) d[f] = Number(form[f].value || 0);
    for (const f of TXT) d[f] = form[f].value.trim();
    const problem = validate(d);
    if (problem) { $("#err").textContent = problem; return; }
    const btn = $("#save"); btn.disabled = true; btn.textContent = "Saving…";
    try { await api(`/api/collections/settings/records/${id}`, { method: "PATCH", body: JSON.stringify(d) }); toast("Settings saved."); }
    catch (err) { const k = Object.keys(err.data || {})[0]; $("#err").textContent = k ? `${k.replace(/_/g, " ")}: ${err.data[k].message}` : err.message; }
    finally { btn.disabled = false; btn.textContent = "Save settings"; }
  });
  PC.boot("settings", load);
})();
