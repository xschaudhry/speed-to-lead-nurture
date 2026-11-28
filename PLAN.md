# Project 01: Speed-to-Lead + Nurture: plan

Built on: [n8n](https://github.com/n8n-io/n8n) (Sustainable Use License), credited in the README.
Offers it proves: Speed-to-Lead System ($2,500 setup, $1,000/mo) and Lead Nurture & Reactivation ($1,500 setup, $500/mo), trxmode.com checked 2026-11-28.
Demo company: Peak Comfort HVAC (fictional). Demo data only.

Full requirements: `docs/01-speed-to-lead-FRD.pdf` (waiting for owner approval).

## 5 milestones
1. **Setup**: n8n + lead store running, folder map, repo.
2. **Intake + instant reply**: quote form, intake workflow (form, Meta, Google), dedupe, AI writer + template fallback, owner alert, seed.
3. **Nurture + replies**: scheduler, quiet hours, inbound reply and STOP.
4. **Lead desk**: KPIs, lead list, timeline, message log, settings, reactivation.
5. **Quality + publish**: tests, review, README, workflow JSON, demo video, case study.

## Decisions (FRD approved 28 Nov 2026, defaults accepted)
- D-1: PocketBase mini-CRM stores leads and serves the lead desk; n8n runs the automations.
- D-2: Claude API writes the first message, with a template fallback (15 s timeout). Key goes in local `.env` only.
- D-3: n8n runs on Node (n8n 2.49.8 needs Node 24+; this machine has 24.19).
- D-4: owner alerts logged in demo; Slack optional.
- D-5: demo mode, nothing really sent.
- D-6: nurture at +2 h, day 1, day 3, day 7.
