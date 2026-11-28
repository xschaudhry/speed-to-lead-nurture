# Quality notes: project 01

## Tests (`npm test`)
- **Unit, 12 tests** (`tests/rules.test.js`): phone and email cleaning, lead validation, the AI safety check (prices, promises, links, advice, free offers, wrong business, length), STOP words, quiet hours, the email fallback without SMS consent, follow-up timing, the desk maths, the reactivation window.
- **End to end, 9 tests** (`tests/e2e.test.js`): start a real lead store and a real n8n on throwaway folders, import and publish all four workflows, then run AC-01 to AC-09 through the real webhooks, plus closed data and wrong-key checks. About 95 seconds.
- Last run 28 Nov 2026: 21 passed, 0 failed.

## Code review (28 Nov 2026)
| # | Finding | Severity | Fix |
|---|---|---|---|
| R1 | STOP only opted out the newest lead record for a number. An older enquiry from the same number (more than 24 h earlier) could keep getting follow-ups | Compliance bug | STOP now stops every record with that number; any reply pauses every open sequence for it |
| R2 | A brand-new enquiry from a number that had replied STOP could be texted again | Compliance risk | The sending layer refuses texts to any number that replied STOP on any enquiry (email still allowed) |
| R3 | No rate limiting on the lead store's public and n8n routes | Risk | PocketBase rate limiter on: public config, n8n routes, sign-in |
| R4 | Lead store routes defined a helper at file level; PocketBase runs each handler in its own context, so every call failed | Bug (found in M2 testing) | Helpers moved into `lib/` and loaded inside each handler |
| R5 | The AI safety check rejected the word "free", which blocked "a tech free tomorrow" | Bug | Only free *offers* (free estimate, inspection, etc.) are rejected |
| R6 | The service name was lowercased in templates ("ac not cooling") | Bug | Kept as entered |

Known limits, accepted for the demo:
- **Webhook protection is a shared secret**, in a header (Meta), the form's `google_key` (Google) or the URL (`lead/reply?key=`). Live Meta and Twilio requests should also have their signatures verified (`X-Hub-Signature-256`, `X-Twilio-Signature`). The reply key can appear in n8n's execution logs.
- **The public quote-form webhook has no rate limit** of its own (n8n doesn't provide one). A honeypot field stops simple bots. A real deployment should put it behind a proxy rate limit or a CAPTCHA.
- **Re-subscribing isn't supported.** A number that replied STOP stays opted out. Carriers' START/UNSTOP handling isn't built.
- **Untested without accounts:** the AI path (it needs an Anthropic key; the error path is tested with an invalid key) and live sending (Twilio, SMTP, Slack).
- **n8n reports "healthy" a few seconds before its webhooks are registered.** A lead sent in that gap at startup is lost. The tests wait for a webhook to answer.
- **Time zones:** quiet hours use n8n's `GENERIC_TIMEZONE` (Luxon), so daylight saving is handled.

## Desktop + mobile defects (found in screenshots, all fixed)
| # | Where | Defect | Fix |
|---|---|---|---|
| D1 | Quote form | Mobile field stayed red after it was corrected | Error clears when the field changes |
| D2 | Quote form | "(optional)" wrapped under "Email" | Label kept on one line |
| D3 | Lead desk | Timeline showed raw codes ("sms (nurture_1)") | Plain labels ("Text · follow-up 1 (+2 h)") |
| D4 | Lead desk | Seeded follow-ups had placeholder text | Real template text |
| D5 | Lead desk | An owner stop was labelled "STOP", as if the lead had texted it | "Stopped" |
| D6 | Lead desk, phone | Selected row showed patchy grey blocks | Whole-row highlight |
| D7 | Lead desk | Owner alerts showed raw text in the timeline | "Owner alert" with the message |

Checked at 1440×900 and 390×844 in Edge: no horizontal overflow, no console errors.
