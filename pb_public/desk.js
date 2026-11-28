// Lead desk (S3, FR-11, FR-12).
(() => {
  const { $, el, api, toast, parse, ago, initials, colorFor, label } = PC;
  let days = 7, tab = "all", page = 1, selected = location.hash.slice(1) || "";
  const STAGES = [["all", "All", ""], ["new", "New", "stage = 'new' || stage = 'contacted'"], ["replied", "Replied", "stage = 'replied'"], ["booked", "Booked", "stage = 'booked'"],
    ["nurture", "Nurture", "stage = 'nurture'"], ["cold", "Cold", "stage = 'cold'"], ["stopped", "Stopped / lost", "stage = 'stopped' || stage = 'lost'"]];
  const SRC = { form: ["#ff7a45", "Website form"], meta: ["#1877f2", "Meta lead ad"], google: ["#34a853", "Google"], survey: ["#7c3aed", "Survey"], other: ["#8a93a6", "Other"] };
  const STAGE_LABEL = { new: "New", contacted: "Contacted", replied: "Replied", booked: "Booked", nurture: "Nurture", cold: "Cold", lost: "Lost", stopped: "Stopped" };
  const CH = { sms: "Text", email: "Email", slack: "Owner alert" };
  const PURP = { instant: "first reply", nurture_1: "follow-up 1 (+2 h)", nurture_2: "follow-up 2 (day 1)", nurture_3: "follow-up 3 (day 3)", nurture_4: "follow-up 4 (day 7)",
    ack: "reply acknowledgement", stop_confirm: "STOP confirmation", reactivation: "reactivation", alert: "" };
  const NURTURE = ["", "Text · +2 h", "Text · day 1", "Email · day 3", "Last text · day 7"];
  const pct = (x) => (x == null ? "–" : Math.round(x * 100) + "%");
  const tel = (p) => String(p || "").replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");
  const when = (d) => d ? d.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : "";

  function nextStep(l) {
    if (l.stage === "replied") return "Owner call · now";
    if (l.stage === "booked") return "Booked";
    if (l.stage === "stopped") return "No more messages";
    if (l.stage === "lost") return "Closed";
    if (l.stage === "cold") return l.last_reactivated_at ? "Reactivated " + ago(parse(l.last_reactivated_at)) : "Reactivation after 30 days";
    if (l.next_touch_at) return (NURTURE[(l.nurture_step || 0) + 1] || "Follow-up") + " · " + when(parse(l.next_touch_at));
    return "–";
  }
  const stagePill = (l) => el("span", { class: "pill st-" + l.stage }, STAGE_LABEL[l.stage] + (l.stage === "nurture" ? " · step " + l.nurture_step : ""));
  const speed = (l) => l.speed_to_lead_s == null || !l.first_reply_at ? el("span", { class: "none" }, "–")
    : el("span", { class: l.speed_to_lead_s < 60 ? "fast" : "slow" }, l.speed_to_lead_s + " s");

  // ---------- KPIs ----------
  async function loadStats() {
    for (const b of document.querySelectorAll(".head .range button")) b.classList.toggle("on", Number(b.dataset.days) === days);
    const s = await api(`/api/desk/stats?days=${days}`);
    const diff = s.new_leads - s.prev_new_leads;
    const tiles = [
      ["Median time to first reply", s.median_speed_s == null ? "–" : Math.round(s.median_speed_s) + " sec", el("em", {}, s.under_60_pct == null ? "target: under 60 sec" : pct(s.under_60_pct) + " under 60 sec"), true],
      [`New leads (${days} days)`, s.new_leads, el("em", { class: diff < 0 ? "dn" : diff === 0 ? "flat" : "" }, diff === 0 ? `same as previous ${days} days` : `${diff > 0 ? "+" : ""}${diff} vs previous ${days} days`)],
      ["Replied", pct(s.replied_pct), el("em", { class: "flat" }, `${s.replied} of ${s.new_leads}`)],
      ["Booked", s.booked, el("em", {}, `${pct(s.booked_pct)} of leads`)],
      ["In nurture", s.in_nurture, el("em", { class: "flat" }, `next touch in 24 h: ${s.next_touch_today}`)],
    ];
    $("#kpis").replaceChildren(...tiles.map(([k, v, d, hl]) => el("div", { class: "k" + (hl ? " hl" : "") }, el("small", {}, k), el("div", { class: "v" }, v), d)));
  }

  // ---------- list ----------
  async function loadTabs() {
    const counts = await Promise.all(STAGES.map(([, , f]) => api(`/api/collections/leads/records?perPage=1&fields=id${f ? "&filter=" + encodeURIComponent(f) : ""}`).then((r) => r.totalItems)));
    $("#tabs").replaceChildren(...STAGES.map(([id, name], i) => el("button", { class: id === tab ? "on" : "", onclick: () => { tab = id; page = 1; loadTabs(); loadList(); } }, `${name} ${counts[i]}`)));
  }

  function row(l) {
    const [color, srcName] = SRC[l.source] || SRC.other;
    return el("tr", { class: l.id === selected ? "sel" : "", "data-id": l.id, tabindex: 0, onclick: () => select(l.id), onkeydown: (e) => { if (e.key === "Enter") select(l.id); } },
      el("td", {}, el("div", { class: "who" }, el("span", { class: "av lg", style: "background:" + colorFor(l.name) }, initials(l.name)),
        el("div", {}, l.name, el("small", {}, [l.service, l.zip ? "ZIP " + l.zip : ""].filter(Boolean).join(" · "))))),
      el("td", { class: "src" }, el("b", { style: "background:" + color }), srcName),
      el("td", {}, speed(l)), el("td", {}, stagePill(l)), el("td", { class: "next" }, nextStep(l)));
  }

  async function loadList(append) {
    const f = (STAGES.find((s) => s[0] === tab) || STAGES[0])[2];
    const r = await api(`/api/collections/leads/records?perPage=25&page=${page}&sort=-received_at${f ? "&filter=" + encodeURIComponent(f) : ""}`);
    const rows = r.items.map(row);
    if (append) $("#rows").append(...rows);
    else $("#rows").replaceChildren(...(rows.length ? rows : [el("tr", {}, el("td", { colspan: 5, class: "empty" }, "No leads here"))]));
    $("#more").hidden = r.page >= r.totalPages;
    $("#count").textContent = `${r.totalItems} · newest first`;
    if (!selected && r.items[0] && !append) select(r.items[0].id);
  }

  // ---------- detail ----------
  const EV = { received: ["#eaf0ff", "#3056d3", "↓"], duplicate: ["#eef1f6", "#475066", "="], message: ["#e7f6ee", "#12855a", "✉"], reply: ["#fff4dd", "#9a6200", "↩"],
    alert: ["#eef1f6", "#475066", "!"], stage_change: ["#f3eefe", "#6d28d9", "→"], stop: ["#fdeee6", "#c2410c", "■"], note: ["#eef1f6", "#475066", "i"] };

  async function select(id) {
    selected = id;
    history.replaceState(null, "", "#" + id);
    for (const tr of document.querySelectorAll("#rows tr")) tr.classList.remove("sel");
    let l, evs, msgs;
    try {
      [l, evs, msgs] = await Promise.all([
        api(`/api/collections/leads/records/${id}`),
        api(`/api/collections/events/records?perPage=200&sort=at&filter=${encodeURIComponent(`lead = '${id}'`)}`),
        api(`/api/collections/messages/records?perPage=200&sort=sent_at&filter=${encodeURIComponent(`lead = '${id}'`)}`),
      ]);
    } catch (e) { $("#detail").replaceChildren(el("p", { class: "empty" }, "Lead not found.")); return; }
    const [, srcName] = SRC[l.source] || SRC.other;
    const recv = parse(l.received_at);
    const msgAt = (m) => +parse(m.sent_at);
    const items = evs.items.map((e) => {
      const [bg, fg, icon] = EV[e.type] || EV.note;
      let title = label(e.type), body = e.detail, quote = "";
      if (e.type === "message" || e.type === "alert") {
        const m = msgs.items.find((x) => Math.abs(msgAt(x) - +parse(e.at)) < 1500 && e.detail.includes(x.channel) && e.detail.includes(x.purpose));
        const mm = /^(Sent|Skipped|Failed) (\w+) \((\w+)(, AI)?\)/.exec(e.detail) || [];
        title = (mm[1] && mm[1] !== "Sent" ? mm[1] + ": " : "") + [CH[mm[2]] || mm[2], PURP[mm[3]] ?? mm[3]].filter(Boolean).join(" · ") + (mm[4] ? " · written by AI" : "");
        if (m && m.purpose === "instant" && l.first_reply_at && Math.abs(msgAt(m) - +parse(l.first_reply_at)) < 1500) title += ` · ${l.speed_to_lead_s} s`;
        body = ""; quote = m && m.status !== "skipped" ? m.body : (m ? "Not sent: " + m.error : "");
      }
      if (e.type === "reply") { title = "Lead replied"; quote = e.detail; body = ""; }
      if (e.type === "received") title = "Lead came in";
      if (e.type === "stage_change") title = e.detail, body = "";
      if (e.type === "stop") title = "Opted out", body = e.detail;
      const at = parse(e.at);
      const t = at && recv && at - recv < 86400000 ? at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) : at ? at.toLocaleDateString([], { month: "short", day: "numeric" }) : "";
      return el("li", {}, el("span", { class: "t" }, t), el("span", { class: "d", style: `background:${bg};color:${fg}`, "aria-hidden": "true" }, icon),
        el("div", {}, el("b", {}, title), body ? el("p", {}, body) : null, quote ? el("p", { class: "q" }, quote) : null));
    });
    const act = (action, text, soft) => el("button", { class: "act" + (soft ? " soft" : ""), onclick: (e) => doAction(l, action, e.target) }, text);
    const open = !["booked", "lost", "stopped"].includes(l.stage);
    const simForm = el("form", { onsubmit: (e) => { e.preventDefault(); simulate(l, e.target.text.value, e.target.querySelector("button")); } },
      el("input", { name: "text", placeholder: "e.g. tomorrow morning works", maxlength: 300, "aria-label": "Simulated reply" }), el("button", { class: "act soft", type: "submit" }, "Send as lead"));
    const chips = el("div", { class: "chips" }, ["tomorrow morning works", "how much is it?", "STOP"].map((t) => el("button", { type: "button", onclick: () => { simForm.text.value = t; } }, t)));

    $("#detail").replaceChildren(
      el("div", { class: "lead" }, el("span", { class: "av", style: "background:" + colorFor(l.name) }, initials(l.name)),
        el("div", {}, el("h3", {}, l.name), el("p", {}, `${l.service} · ${srcName} · ${when(recv)}`))),
      el("div", { class: "facts" },
        el("div", {}, el("small", {}, "Phone"), el("b", {}, l.phone ? tel(l.phone) : "–")),
        el("div", {}, el("small", {}, "Email"), el("b", {}, l.email || "–")),
        el("div", {}, el("small", {}, "SMS consent"), el("b", {}, l.sms_consent ? "Yes, on the form" : "No: email only")),
        el("div", {}, el("small", {}, "Stage"), el("b", {}, stagePill(l)))),
      el("ol", { class: "tl" }, items),
      el("div", { class: "btns" },
        open ? act("booked", "Mark booked") : null,
        l.phone ? el("a", { class: "act soft", href: "tel:" + l.phone }, "Call " + l.name.split(" ")[0]) : null,
        open ? act("lost", "Mark lost", true) : null,
        l.stage !== "stopped" ? act("stop", "Stop messages", true) : null),
      l.phone && l.stage !== "stopped" ? el("div", { class: "sim" }, "Demo: try the reply flow as if this lead texted back", simForm, chips) : null);
    const tr = document.querySelector(`#rows tr[data-id="${CSS.escape(id)}"]`); if (tr) tr.classList.add("sel");
  }

  async function refresh() { await Promise.all([loadStats(), loadTabs(), loadList()]); if (selected) await select(selected); PC.refreshFeedbackCount(); }

  async function doAction(l, action, btn) {
    const sure = { booked: null, lost: `Mark ${l.name} as lost? Follow-ups stop.`, stop: `Stop all messages to ${l.name}? This can't be undone from here.` }[action];
    if (sure && !confirm(sure)) return;
    btn.disabled = true;
    try { await api(`/api/desk/lead/${l.id}/action`, { method: "POST", body: JSON.stringify({ action }) }); toast(`${l.name}: ${action === "stop" ? "messages stopped" : "marked " + action}.`); await refresh(); }
    catch (e) { toast(e.message); btn.disabled = false; }
  }

  async function simulate(l, text, btn) {
    text = String(text || "").trim();
    if (!text) return toast("Type a reply first.");
    btn.disabled = true;
    try { const r = await api(`/api/desk/lead/${l.id}/simulate-reply`, { method: "POST", body: JSON.stringify({ text }) }); toast(r.action === "stop" ? `${l.name} opted out. Confirmation logged.` : `Reply handled: ${r.sent} message(s) logged.`); await refresh(); }
    catch (e) { toast(e.message); btn.disabled = false; }
  }

  for (const b of document.querySelectorAll(".head .range button")) b.addEventListener("click", () => { days = Number(b.dataset.days); loadStats().catch((e) => toast(e.message)); });
  $("#more").addEventListener("click", () => { page++; loadList(true).catch((e) => toast(e.message)); });
  PC.boot("desk", refresh);
})();
