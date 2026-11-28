# Project 01: Speed-to-Lead + Nurture workflow: checklist

Source repo: https://github.com/n8n-io/n8n · Offer it proves: Speed-to-Lead System; Lead Nurture & Reactivation · Started: 2026-11-28 · Finished: <date>

## 0. FRD
- [x] FRD with mockups written and approved by owner (28 Nov 2026, defaults D-1 to D-6 accepted): `docs/01-speed-to-lead-FRD.pdf`

## 1. Plan
- [x] Source running, folder map written (`docs/folder-map.md`). n8n 2.49.8 installed from npm (pinned) and healthy on :5678; PocketBase 0.40.6 (verified binary) healthy on :8095
- [x] Scope written (approved FRD, sections 4, 5 and 11)
- [x] `PLAN.md` with 5 steps
- [x] Repo created, first commit

## 2. Build
- [x] Branding, demo data and copy replaced (Peak Comfort HVAC seed: 30 leads; quote form from the approved mockup)
- [x] Feature 1 working end to end: form / Meta / Google → n8n → lead store → AI or template text + email + owner alert (AC-01 to AC-04, AC-08 pass, 28 Nov 2026)
- [x] Feature 2 working: nurture schedule (+2 h, day 1, day 3, day 7) with quiet hours, inbound replies pause + alert, STOP opts out for good (AC-05, AC-06, AC-07 pass, 28 Nov 2026)
- [x] Feature 3 working: lead desk (KPIs, list, timeline, book/lost/stop, demo reply), message log, settings, weekly reactivation (AC-09 numbers match a hand count, no overflow at 390 px, 28 Nov 2026)
- [x] Commits are small and clearly named (one per milestone, each says what was tested)

## 3. Quality
- [x] Validation and error handling (intake validation, shared secrets, consent/STOP guards, friendly form errors)
- [x] 5+ automated tests passing: 21 (12 unit, 9 end-to-end with real n8n), `npm test`
- [x] Code review pass done (6 findings incl. 2 compliance fixes, docs/quality.md); rules kept in a pure, tested rules.js
- [x] Desktop + mobile tested, 7 defects logged, all fixed

## 4. Publish
- [x] No secrets or dead code in the repo, `.env.example` only
- [ ] README: what, stack, install, screenshots, live link, source credit (done except the live link, waiting for publish/deploy approval)
- [x] Install steps tested in a clean folder (fresh clone → get-pocketbase.ps1 → npm install → 21/21 tests pass, 28 Nov 2026)
- [ ] Deployed (owner approved), checked on a phone: WAITING FOR OWNER
- [x] Demo recorded: docs/demo.mp4, 41 sec with captions

## 5. Document
- [x] Case study drafted (7 sections), every claim checked (prices re-checked 28 Nov 2026; timings measured on demo data and labelled)
- [x] `docs/01-speed-to-lead-case-study.pdf` exported (5 pages)

## 6. Portfolio + CV
- [x] `portfolio/projects.json` entry added (code and live links pending)
- [x] `cv/master-cv.md` bullets added (2), ATS check done; project 09 bullets merged to keep one page
- [x] CV PDF re-exported (1 page)
- [x] `portfolio/CHANGELOG.md` line added

## 7. Share + review
- [x] LinkedIn post drafted (owner posts): docs/linkedin-post.md, attach docs/demo.mp4
- [x] Review note in `REVIEWS.md` (week ending 29 Nov 2026)
