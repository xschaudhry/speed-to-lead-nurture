// Quote form (S1, FR-01): validates, then posts to the n8n intake webhook.
(() => {
  const f = document.getElementById("f");
  const err = document.getElementById("err");
  const go = document.getElementById("go");
  let cfg = { webhook: "", business_name: "Peak Comfort HVAC", business_phone: "" };

  fetch("/api/public/config").then((r) => r.json()).then((c) => {
    cfg = c;
    document.querySelectorAll(".biz").forEach((el) => (el.textContent = c.business_name));
    document.title = `Get a fast quote · ${c.business_name}`;
  }).catch(() => {});

  const digits = (s) => String(s || "").replace(/\D/g, "");
  f.addEventListener("input", (ev) => {
    err.textContent = "";
    if (ev.target.name === "phone") f.phone.removeAttribute("aria-invalid");
    document.getElementById("st2").classList.toggle("on", !!f.querySelector('input[name="service"]:checked'));
    document.getElementById("st3").classList.toggle("on", !!f.name.value.trim() && digits(f.phone.value).length >= 10);
  });

  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {
      service: (f.querySelector('input[name="service"]:checked') || {}).value || "",
      name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), zip: f.zip.value.trim(),
      sms_consent: f.sms_consent.checked, company: f.company.value,
    };
    const d = digits(data.phone);
    f.phone.setAttribute("aria-invalid", String(!(d.length === 10 || (d.length === 11 && d[0] === "1"))));
    if (!data.service) return (err.textContent = "Pick what you need help with.");
    if (!data.name) return (err.textContent = "Please add your name.");
    if (f.phone.getAttribute("aria-invalid") === "true") return (err.textContent = "Please enter a 10-digit mobile number.");
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) return (err.textContent = "That email doesn't look right.");
    if (!cfg.webhook) return (err.textContent = "Sorry, the form isn't connected right now. Please call us.");

    go.disabled = true; go.textContent = "Sending…";
    try {
      const r = await fetch(cfg.webhook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const q = new URLSearchParams({ n: data.name.split(/\s+/)[0], sms: data.sms_consent ? "1" : "0" });
      location.href = "thanks.html?" + q.toString();
    } catch (_) {
      err.textContent = `Sorry, that didn't go through. Please try again${cfg.business_phone ? " or call " + cfg.business_phone : ""}.`;
      go.disabled = false; go.textContent = "Text me a quote";
    }
  });
})();
