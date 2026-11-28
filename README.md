# Speed-to-Lead + Nurture

Every new lead from a form or an ad gets a personal text and email in under 60 seconds, day or night. Leads who don't reply get a short follow-up sequence, the owner is alerted the moment someone replies, STOP is honoured straight away, and cold leads get one reactivation message later.

**Status:** in progress (milestone 4 of 5: everything works; tests, review and publishing are next). Demo data only: "Peak Comfort HVAC" is a fictional company.

## Built on
- [n8n](https://github.com/n8n-io/n8n), workflow automation, under the n8n Sustainable Use License. n8n is installed from npm as a dependency and isn't redistributed here. The workflows in `n8n/workflows/` are our own.
- [PocketBase](https://github.com/pocketbase/pocketbase) by Gani Georgiev and contributors, MIT (`bin/POCKETBASE-LICENSE.md`), as the lead store.

## Run it (Windows, Node 24+)
```powershell
npm install                      # installs n8n 2.49.8 locally
.\scripts\get-pocketbase.ps1     # downloads PocketBase 0.40.6 and checks its SHA-256
.\scripts\import-workflows.ps1   # loads n8n/workflows/*.json into your n8n and activates them
.\scripts\start.ps1              # lead store on :8095, n8n on :5678
```
Then open http://127.0.0.1:8095 for the lead desk (sign in with your lead-store admin account, created at http://127.0.0.1:8095/_/ on first run) and http://127.0.0.1:8095/quote.html for the customer form.

Set a long random `WEBHOOK_SECRET` in `.env` first: n8n and the lead store use it to trust each other, and it's the key for the Meta and Google webhooks.

## What happens when a lead comes in
1. The quote form, a Meta lead ad or a Google lead form hits an n8n webhook (`lead/form`, `lead/meta`, `lead/google`).
2. n8n maps it to one shape and saves it in the lead store, which cleans the phone and email and merges repeats from the last 24 h.
3. Claude writes a short personal text (15 s limit). If there's no key, an error, a refusal or a message that breaks the safety rules, a template is used instead.
4. The text, an email and an owner alert go out through one sending step (demo mode logs them). The lead store records the speed-to-lead.
5. Every minute n8n asks the lead store which follow-ups are due (+2 h text, day 1 text, day 3 email, day 7 last text; never between 20:00 and 08:00) and sends them. Each one is claimed in a transaction, so nothing is sent twice. After day 7 the lead is marked cold.
6. Replies come in on the `lead/reply` webhook (Twilio's inbound SMS format). A reply pauses the follow-ups, sends one "our office will confirm" text and alerts the owner with what they said. STOP, UNSUBSCRIBE, CANCEL, END or QUIT opts the lead out for good, with one confirmation.
7. Every Monday at 10:00, leads that went cold 30 to 90 days ago get one "still need a hand?" message (once per 90 days).

## The lead desk
Speed-to-lead as the headline number, new leads, replied %, booked and in-nurture, for 7, 30 or 90 days. The lead list shows each lead's source, first-reply time, stage and next step; click one for its full timeline (every message, reply and stage change, to the second) and to mark it booked or lost, call it, or stop all messages. In demo mode you can also type a reply as if the lead texted back, to try the reply and STOP flow without a phone.

Copy `.env.example` to `.env` for local settings. Messages are only logged unless `MESSAGE_MODE=live`.

## Docs
- Requirements: `docs/01-speed-to-lead-FRD.pdf`
- Folder map: `docs/folder-map.md`
- Plan: `PLAN.md`
