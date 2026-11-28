// First reply with a booking link (project 03, FRD-03 D-5): instead of offering two fixed times, the first text
// and email link to real free windows from the techs' calendars. Server to server with a shared secret:
// BOOKING_API (project 03's address) and BOOKING_SECRET in .env. A lead handed over by the survey (project 02)
// carries the survey's reference, so project 03 returns the same open link the survey already showed.
// If project 03 isn't set up or doesn't answer within 4 seconds, the old two-time templates are used.
const enabled = () => !!(($os.getenv("BOOKING_API") || "").trim() && $os.getenv("BOOKING_SECRET"));

// Returns the booking link URL, or "".
function forLead(lead) {
  if (!enabled()) return "";
  const api = $os.getenv("BOOKING_API").replace(/\/+$/, "");
  const ref = lead.getString("external_ref") || "lead:" + lead.id;
  const zip = lead.getString("zip");
  try {
    const res = $http.send({ url: api + "/api/booking/links", method: "POST", timeout: 4,
      headers: { "Content-Type": "application/json", "X-Booking-Secret": $os.getenv("BOOKING_SECRET") },
      body: JSON.stringify({ source: lead.getString("source") === "survey" ? "survey" : "speed_to_lead", name: lead.getString("name"),
        phone: lead.getString("phone"), email: lead.getString("email"), zip, sms_consent: lead.getBool("sms_consent"),
        need: lead.getString("service"), summary: [lead.getString("service"), zip].filter(Boolean).join(" · "), external_ref: ref }) });
    const url = res.statusCode === 200 && res.json ? res.json.url : "";
    return typeof url === "string" && /^https?:\/\//.test(url) ? url : "";
  } catch (e) {
    console.log("booking link error", e);
    return "";
  }
}

// An AI-written first text never contains links (guardAiText); the booking link goes in before "Reply STOP".
function withLink(text, link) {
  const i = text.search(/reply stop/i);
  return i >= 0 ? `${text.slice(0, i).trim()} Pick a time: ${link} ${text.slice(i)}` : `${text} Pick a time: ${link}`;
}

module.exports = { enabled, forLead, withLink };
