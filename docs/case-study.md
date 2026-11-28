# Speed-to-Lead + Nurture

*Built a speed-to-lead and follow-up system for home-service businesses so new leads from forms and ads get a personal reply in seconds instead of hours, and unanswered leads aren't forgotten. Used n8n, a PocketBase lead store, the Claude API with a template fallback, and plain HTML/CSS. Result: a working, tested demo in which a submitted quote request gets its text, email and owner alert in under 1 second (demo data), with 21 automated tests passing.*

Live: not deployed yet · Code: github.com/xschaudhry/speed-to-lead-nurture (MIT) · Demo video: `docs/demo.mp4` (41 sec)
Built on: [n8n](https://github.com/n8n-io/n8n) (Sustainable Use License) and PocketBase (MIT), credited · TRXmode offers: Speed-to-Lead System ($2,500 setup + $1,000/mo) and Lead Nurture & Reactivation ($1,500 setup + $500/mo) (trxmode.com, checked 28 Nov 2026)

## 1. Context
Home-service businesses pay for leads through ads, Google and their website, but leads arrive while the owner is on a job, at dinner or asleep. The reply goes out hours later, if at all, by which point the homeowner has called the next company. Leads who don't answer the first message are rarely contacted again.

This is portfolio project 1 of 10 at TRXmode AI Systems. With project 9 (review requests) it forms the front and back of the "booked jobs" journey. The demo client, "Peak Comfort HVAC", is fictional.

## 2. Problem
- **Slow first reply.** Leads wait hours. The fastest company usually gets the job.
- **No follow-up.** One message, then silence. Most leads who don't reply straight away are lost.
- **Compliance is easy to get wrong.** Texting without consent, ignoring STOP or texting at 11 pm hurts a business's reputation and carrier standing.
- **No visibility.** The owner can't see how fast leads get answered or where they drop off.

## 3. Our role
**What we built (our own work):**
- Four n8n workflows: intake from 3 sources, the follow-up scheduler, inbound replies + STOP, and weekly reactivation
- The lead store: schema, intake, merging repeats, the sending layer with consent and STOP rules, the follow-up claims and reply logic
- The AI safety check and templates
- The quote form, the thank-you page, the lead desk, the message log and settings
- 21 automated tests
- The FRD and the screen designs

**What came from open source:** n8n (workflow engine, scheduler, webhooks) and PocketBase (database, API, admin, rate limiter), both used unchanged.

**Tools:** AI-assisted development with Claude Code. Claude API for the first message. Dribbble shots studied for layout patterns, credited. Edge and Playwright for screenshots and the video. Node's test runner.

## 4. Process
1. **Requirements first.** The FRD came before any code: 18 requirements, 7 business rules, 9 acceptance tests and approved mockups.
2. **Five milestones:** setup → intake + instant reply → follow-ups + replies → lead desk → quality. Each was tested on throwaway servers and committed separately.

**Decisions and trade-offs**
- **n8n orchestrates, the lead store decides.** The workflows are short (trigger → ask the lead store → send). Rules such as consent, STOP, quiet hours and "claim each follow-up once" live in one tested place. *Trade-off:* a little less visible inside n8n's editor, in return for rules that are unit tested and can't drift between workflows.
- **AI first message with a hard fallback.** Claude writes a personal text within strict rules (no prices, promises, advice or links), with a 15-second limit. If anything goes wrong, a template goes out, so the under-60-second promise always holds. *Trade-off:* the template is less personal, but a slow or odd message is worse than a plain one.
- **A person confirms bookings.** The AI acknowledges replies and the office confirms. *Trade-off:* one human step, in return for no AI double-booking a calendar.
- **STOP covers the number, not the record.** The code review found an older enquiry could keep texting after STOP. Now STOP opts the number out everywhere, and the sending layer double-checks. *Trade-off:* re-subscribing (START) needs its own flow, which isn't built yet.

## 5. Solution
- **Intake:** website form, Meta lead ads and Google lead forms → cleaned, repeats within 24 h merged, consent stored.
- **Instant reply:** an AI or template text + email + owner alert, with speed-to-lead recorded on the lead.
- **Follow-ups:** +2 h text, day 1 text, day 3 email, day 7 last text, never between 20:00 and 08:00, by email if there's no SMS consent, then "cold".
- **Replies:** pause everything, one acknowledgement, and an owner alert with what they said.
- **STOP:** opts the number out for good, with one confirmation.
- **Reactivation:** one message, 30 to 90 days after a lead goes cold.
- **Lead desk:** speed-to-lead KPIs, a lead list with stages, a second-by-second timeline, book/lost/stop/call, and a demo reply box. There's also a message log and settings.

## 6. Result
All figures come from demo data on a local laptop, in demo mode (messages logged, not sent). There are no real leads.

| What | Result |
|---|---|
| Quote form submitted → text, email and owner alert logged | **under 1 s** end to end in browser tests (0.5–1.0 s), template path |
| AI error (invalid key) → template still sent | **1 s** |
| Automated tests | **21 / 21 pass**: 12 unit, 9 end-to-end with a real n8n and lead store (AC-01 to AC-09) |
| Follow-up schedule | 4 touches in order, quiet hours respected, then cold; simultaneous scheduler runs send once |
| Code review | 6 issues fixed, including 2 compliance issues (STOP across enquiries, texting an opted-out number) |
| Layout defects found on desktop and phone, fixed | 7, with no sideways scrolling at 390 px and no console errors |

**Not measured yet:** real SMS delivery time (demo mode doesn't send), how long Claude takes to write the first message (it needs an API key), lead-to-booking rates, and behaviour under real traffic. These need live accounts and a pilot.

## 7. Next steps
- Pilot with one business: measure reply time and booked rate before and after.
- Turn on the AI writer with a key and measure its time and how often the fallback is used.
- Verify Meta and Twilio webhook signatures; add a rate limit or CAPTCHA in front of the public form.
- START/UNSTOP re-subscribe flow; booking straight into a calendar (project 3).
