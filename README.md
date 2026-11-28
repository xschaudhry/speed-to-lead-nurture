# Speed-to-Lead + Nurture

Every new lead from a form or an ad gets a personal text and email in under 60 seconds, day or night. Leads who don't reply get a short follow-up sequence, the owner is alerted the moment someone replies, STOP is honoured straight away, and cold leads get one reactivation message later.

**Status:** in progress (milestone 1 of 5). Demo data only: "Peak Comfort HVAC" is a fictional company.

## Built on
- [n8n](https://github.com/n8n-io/n8n), workflow automation, under the n8n Sustainable Use License. n8n is installed from npm as a dependency and isn't redistributed here. The workflows in `n8n/workflows/` are our own.
- [PocketBase](https://github.com/pocketbase/pocketbase) by Gani Georgiev and contributors, MIT (`bin/POCKETBASE-LICENSE.md`), as the lead store.

## Run it (Windows, Node 24+)
```powershell
npm install                      # installs n8n 2.49.8 locally
.\scripts\get-pocketbase.ps1     # downloads PocketBase 0.40.6 and checks its SHA-256
.\scripts\start.ps1              # lead store on :8095, n8n on :5678
```
Copy `.env.example` to `.env` for local settings. Messages are only logged unless `MESSAGE_MODE=live`.

## Docs
- Requirements: `docs/01-speed-to-lead-FRD.pdf`
- Folder map: `docs/folder-map.md`
- Plan: `PLAN.md`
