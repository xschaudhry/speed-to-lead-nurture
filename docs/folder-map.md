# Folder map

Two services work together:
- **n8n** (installed from npm into `node_modules/`, pinned to 2.49.8) runs the automations: intake, instant reply, nurture, inbound replies, reactivation.
- **PocketBase** v0.40.6 (the official binary, checksum-verified, same as project 09) is the lead store (mini-CRM) and serves the lead desk.

```
01-speed-to-lead/
├── bin/pocketbase.exe          PocketBase 0.40.6 (not committed; scripts/get-pocketbase.ps1)
├── node_modules/               n8n and its dependencies (not committed; npm install)
├── n8n/workflows/              OUR n8n workflows as exported JSON (committed, importable)
│                                 - 01-intake-instant-reply.json: 3 webhooks → map → save → AI draft → compose → SMS, email, alert
│                                 - 02-nurture-scheduler.json: every minute → claim due follow-ups → send each
│                                 - 03-inbound-reply.json: lead/reply webhook → handle reply/STOP → send each
│                                 - 04-reactivation.json: Mondays 10:00 → claim cold leads (30–90 days) → send each
├── n8n_data/                   n8n's own runtime data: credentials, executions, SQLite (NOT committed)
├── pb_hooks/                   OUR server code for the lead store
│                                 - n8n.pb.js: /api/n8n/intake, /compose, /send, /nurture/claim, /reply (shared secret), /api/public/config
│                                 - lib/rules.js: pure rules (phone/email, validation, AI safety check); lib/leads.js: intake, compose, sending layer
├── pb_migrations/              OUR schema + demo seed (committed)
├── pb_public/                  OUR pages: quote.html + thanks.html (customers); desk, messages, settings (owner; common.js + app.css shared with project 09)
├── pb_data/                    lead store database (NOT committed)
├── scripts/
│   ├── get-pocketbase.ps1      downloads + checksum-verifies PocketBase into bin/
│   ├── env.ps1                 loads .env and sets n8n options (data folder, no telemetry)
│   ├── run-pb.ps1              lead store on http://127.0.0.1:8095
│   ├── run-n8n.ps1             n8n on http://localhost:5678
│   └── start.ps1               starts both in their own windows
├── tests/                      automated tests (M5)
├── docs/                       FRD, mockups, this map, quality notes, case study
├── PLAN.md · CHECKLIST.md
└── .env.example                placeholders only; real keys go in a local .env
```

## How the pieces talk
- The quote form (`pb_public`) posts to an **n8n webhook**. Meta and Google lead payloads hit their own n8n webhooks.
- n8n reads and writes leads through the **PocketBase REST API**, authenticated with a service account.
- Inbound SMS replies (live mode: a Twilio webhook; demo: a simulator on the lead desk) go to an n8n webhook.
- Scheduled n8n workflows run the nurture and reactivation steps.
- Every outgoing message goes through one sending step: demo mode logs it in PocketBase, live mode sends it.

## n8n settings used (scripts/env.ps1)
`N8N_USER_FOLDER=n8n_data` keeps n8n's data in the project. Diagnostics, version notifications and personalisation are off. `N8N_SECURE_COOKIE=false` because it's local http. Time zone is America/Detroit (Peak Comfort's).
