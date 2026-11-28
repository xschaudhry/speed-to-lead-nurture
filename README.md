# Speed-to-Lead + Nurture

**Every new lead gets a personal text and email in under 60 seconds, day or night, then a polite follow-up sequence until they reply, book or say STOP.**

Built on **n8n** for the automation and a small PocketBase "lead store" as the mini-CRM. Leads come in from a website quote form, Meta lead ads, Google lead forms or the 9-question survey from project 02 (Cold survey leads skip the instant text and go straight to follow-ups). Claude writes the first text, with a safe template fallback, and an owner alert goes out with it. With [project 03](https://github.com/xschaudhry/booking-reminders) connected (`BOOKING_API`), the first text links to real free times instead of offering two fixed ones. Follow-ups go at +2 h, day 1, day 3 and day 7 outside quiet hours. A reply pauses everything and alerts the owner, STOP opts the number out for good, and cold leads get one reactivation message 30 to 90 days later. The lead desk shows speed-to-lead and every lead's timeline to the second.

Built by TRXmode AI Systems as portfolio project 01 of 10. It's a working demo of our *Speed-to-Lead System* and *Lead Nurture & Reactivation* offers for service businesses. **All data is demo data:** "Peak Comfort HVAC" is a fictional company and the phone numbers use the reserved 555-01xx range.

![Lead desk](screenshots/desk-detail.png)

| Quote form (phone) | Thank-you | Lead desk (phone) |
|---|---|---|
| ![Quote form](screenshots/quote-mobile.png) | ![Thank-you](screenshots/thanks-mobile.png) | ![Lead desk on a phone](screenshots/desk-mobile.png) |

Demo video: [`docs/demo.mp4`](docs/demo.mp4) · Requirements: [`docs/01-speed-to-lead-FRD.pdf`](docs/01-speed-to-lead-FRD.pdf) · Quality notes: [`docs/quality.md`](docs/quality.md)

## How it works

```mermaid
flowchart LR
  F[Quote form] --> I
  M[Meta lead ad] --> I
  G[Google lead form] --> I
  I[n8n intake] --> S[Lead store: clean, merge repeats]
  S --> A[Claude drafts first text<br/>15 s limit]
  A -->|safe| C[Compose]
  A -->|no key / error / unsafe| C
  C --> X[Text + email + owner alert<br/>under 60 s]
  X --> N[n8n every minute:<br/>due follow-ups, quiet hours]
  N --> N2[+2 h text, day 1 text,<br/>day 3 email, day 7 last text]
  R[Reply webhook] -->|reply| P[Pause + acknowledge + alert owner]
  R -->|STOP| Q[Opt out the number for good]
  N2 --> K[Cold after day 7] --> W[Weekly: one reactivation 30-90 days later]
```

**n8n workflows** (`n8n/workflows/`, importable JSON):
1. `01 Intake + instant reply`: four webhooks (form, Meta, Google, project 02 survey) → map → save → AI draft → compose → text, email, owner alert.
2. `02 Nurture scheduler`: every minute, claims due follow-ups from the lead store and sends them.
3. `03 Inbound reply + STOP`: Twilio-format webhook → reply or STOP handling → send.
4. `04 Weekly reactivation`: Mondays 10:00, one message to leads that went cold 30 to 90 days ago.

**Rules that matter:**
- **Consent:** no SMS without it; those leads get email instead.
- **Quiet hours:** no follow-ups between 20:00 and 08:00 in the business time zone. The first reply goes out at any hour, because the lead just asked.
- **No duplicates:** repeats within 24 h are merged, and each follow-up is claimed in a transaction, so nothing is ever sent twice.
- **A person confirms bookings, not the AI.**
- **The AI's first text** is short, has no prices, promises, advice or links, and always names the business. Otherwise the template goes out.

## Run it (Windows, Node 24+)
```powershell
npm install                      # n8n 2.49.8 (about 2.6 GB, ~10 minutes)
.\scripts\get-pocketbase.ps1     # PocketBase 0.40.6, SHA-256 checked
copy .env.example .env           # then set a long random WEBHOOK_SECRET (and optional keys)
.\scripts\import-workflows.ps1   # loads and activates the four n8n workflows
.\scripts\start.ps1              # lead store on :8095, n8n on :5678
```
- **Lead desk:** http://127.0.0.1:8095. Sign in with the lead store admin account, which you create at http://127.0.0.1:8095/_/ on first run. Try the "Demo: try the reply flow" box on any lead.
- **Quote form:** http://127.0.0.1:8095/quote.html
- **n8n editor:** http://localhost:5678, where you create the n8n owner account on first run.

### Configuration (`.env`)
| Variable | Default | Purpose |
|---|---|---|
| `WEBHOOK_SECRET` | none, **required** | n8n ↔ lead store trust; key for the Meta, Google, survey and reply webhooks |
| `MESSAGE_MODE` | `demo` | `demo` logs messages; `live` sends via Twilio, SMTP and Slack |
| `ANTHROPIC_API_KEY` | empty | Claude writes the first text; empty = templates only |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | or `claude-haiku-5-5` for lower cost and faster replies |
| `PB_URL`, `N8N_PORT`, `N8N_PUBLIC_URL` | local defaults | where the two services live |
| `TWILIO_*`, `SMTP_*`, `SLACK_WEBHOOK_URL` | empty | live mode only |

Business name, booking times, follow-up timing, quiet hours and every message template are edited on the desk's **Settings** page.

## Tests
```powershell
npm test            # all 23
npm run test:unit   # 12 unit tests on the rules
npm run test:e2e    # 11 end-to-end tests: real lead store + real n8n, AC-01 to AC-09, survey hand-off, booking link (~100 s)
```

## Project layout
```
n8n/workflows/            the four n8n workflows (JSON)
pb_hooks/lib/rules.js     pure rules (unit tested)
pb_hooks/lib/leads.js     intake, compose, sending layer, follow-ups, replies, desk, reactivation
pb_hooks/*.pb.js          routes: n8n (shared secret), desk (admin login), public config
pb_migrations/            schema, demo seed, rate limits
pb_public/                quote form, thank-you, lead desk, message log, settings
tests/                    unit + end-to-end tests
docs/                     FRD, mockups, folder map, quality notes, demo video, case study
```

## Credits
- **[n8n](https://github.com/n8n-io/n8n)**, workflow automation, under the n8n Sustainable Use License. It's installed from npm as a dependency and isn't redistributed here. The four workflows are our own.
- **[PocketBase](https://github.com/pocketbase/pocketbase)** by Gani Georgiev and contributors, MIT (`bin/POCKETBASE-LICENSE.md`), used as the lead store.
- **Design references:** original designs. Layout patterns were studied from Dribbble lead-management and quote-flow shots, credited in the FRD. Nothing was copied.

## Known limits
Webhooks use a shared secret; live Meta and Twilio signatures aren't verified yet. The public form relies on a honeypot, not a rate limit. START/UNSTOP re-subscribe isn't built. The AI path and live sending need real accounts and are untested here. Details: [`docs/quality.md`](docs/quality.md).

## Licence
[MIT](LICENSE) © 2026 TRXmode AI Systems (Wolfpack Ventures LLC), for the code in this repository. n8n and PocketBase keep their own licences.
