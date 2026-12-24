# LendLoop — Development SQA and final verification

**Date:** 25 December 2026 (Asia/Dhaka)  
**Scope:** isolated local development environment; synthetic users and product-lending demo data only. No real email, payment, job submission, or production deployment.

## Executive summary

The required application and automation features have been implemented using the assignment's mandatory Next.js App Router, TypeScript, Clerk, Convex and n8n stack. The user-owned laptop runs the Convex local database/backend on loopback; Next.js and a dedicated n8n instance run as Docker services. No existing project service or existing n8n workflow was modified.

## Verified test results

| Gate                                                                                                 | Verified result                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convex/domain unit, authorization, date validation, concurrency, idempotency, signed API, pagination | **24/24 passed**                                                                                                                                                                                                           |
| ESLint + strict TypeScript                                                                           | **Passed**                                                                                                                                                                                                                 |
| Next.js production build and final standalone Docker build                                           | **Passed**                                                                                                                                                                                                                 |
| Final Playwright regression                                                                          | **6/6 passed (58.2 s)**                                                                                                                                                                                                    |
| Responsive layout                                                                                    | Public landing 3 viewport checks plus 12 authenticated/admin routes × 3 widths = **39 checks**; 360, 768 and 1440 px; no horizontal overflow in those checks                                                               |
| Actual login                                                                                         | Separate lender, borrower and admin sessions; real password and Clerk development email verification; actual test sign-up creates normal user                                                                              |
| Browser lifecycle                                                                                    | Create listing, search, borrow, approve, one loan, return, archive; normal user blocked from admin; admin trusted lender                                                                                                   |
| n8n webhook                                                                                          | Real signed created/approved/cancelled events recorded; invalid signature HTTP 401, valid HTTP 200; replay blocked through the signed write-back (n8n responds 500 because its HTTP node rejects downstream 409)           |
| n8n overdue reminders                                                                                | Real manual run succeeded against seeded overdue loan; repeat run left exactly one daily reminder, no duplicate                                                                                                            |
| Live outbox retry                                                                                    | Stopped only dedicated n8n; business request persisted with pending event attempt 1; restarted n8n; event delivered on attempt 2; QA request then cancelled                                                                |
| Error workflow                                                                                       | Intentional bad event produced failed n8n execution; all three workflows published; parent failed execution visible in n8n. Success execution output for the error handler is not retained by its minimal retention policy |
| n8n exports                                                                                          | Three actual exports (7, 16, 2 nodes) sanitized, no literal keys; inactive on import by design                                                                                                                             |
| Fresh Git clone                                                                                      | npm ci, ESLint, TypeScript and **24/24** tests passed without copying credentials                                                                                                                                          |
| Dependency audit                                                                                     | npm audit --omit=dev: 0 reported vulnerabilities at check time                                                                                                                                                             |
| Secret scan                                                                                          | Real secrets and test passwords checked against staged source; ignored files not tracked                                                                                                                                   |
| Local service health                                                                                 | Web 3100, Convex 3210/3211, n8n 5688 verified; loopback binding                                                                                                                                                            |
| Visual review                                                                                        | Desktop landing, desktop dashboard and mobile dashboard inspectable in private backup/screenshots                                                                                                                          |

Browser test methodology: official Clerk development test account/session helpers for business flows; separate password+device trust OTP test and sign-up test exercised the actual prebuilt UI. Test-only verification code is restricted to reserved +clerk_test addresses. A transient Clerk helper warning on teardown was observed, but the final assertions and runner status passed. No production authentication feature was disabled. Responsive checks are browser viewport checks, not certification across all physical devices or assistive technologies.

## Issue register (development defects and hardening gaps)

| Severity | Finding                                                                                                       | Resolution / verification                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| HIGH     | Default local Convex backend bound to every network interface                                                 | Captured only the dedicated development instance runtime and restarted with interface 127.0.0.1; four app ports verified loopback |
| MEDIUM   | Next standalone proxy could rewrite localhost to a different bound hostname, leading to hanging root requests | Set runtime HOSTNAME=localhost; root and protected redirects verified                                                             |
| MEDIUM   | Clerk password helper verifies first factor but new device requires additional trust challenge                | Kept Device Trust; verified actual password+test OTP and used official test-session helper for other flows                        |
| MEDIUM   | Initial admin archive rule prevented removing listings with loans                                             | Admin soft archive preserves loan history and resolves pending requests; regression verifies existing loan can return             |
| MEDIUM   | Bounded first-page catalogue and admin loan query lacked continuation                                         | Added cursor pagination, indexed category/status and server-side name search; projection and cursor test                          |
| MEDIUM   | Interrupted outbox execution needed stale pending recovery                                                    | Added retry timestamps and recovery cron; tested actual n8n outage and recovery, business state preserved                         |
| MEDIUM   | Error handler imported but not published, so failed workflows could not invoke it                             | Published error handler first, then dependent workflows; active list verified and failed parent execution recorded                |
| LOW      | React lint flagged state sync effect in profile                                                               | Used derived default and editable state, lint passed                                                                              |
| LOW      | Full-text results could include more than one QA card and test selector was ambiguous                         | Scoped Playwright selector to exact tool card; final lifecycle and full suite passed                                              |
| LOW      | A signup smoke profile could be recreated by a still-active client during cleanup                             | Closed page before private cleanup; verified 3 synthetic accounts remain                                                          |

**Total: 10 grouped findings (1 high, 6 medium, 3 low), addressed.** The stack mismatch with Supabase was resolved as an architectural requirement clarification, not counted as a code defect. This was not an independent full-scale penetration test.

## Mandatory acceptance mapping

- Public browse exposes only name/category, no owner or private details: verified.
- Clerk sign-in/sign-up, Next App Router and Convex: verified local, development identity only.
- Owner tool listing creation/edit/delete, category search: verified; public name/category-only cursor.
- Borrow request/date validation, owner approve/decline, overlap/duplicate checks, participant return: verified.
- Admin listing removal, all-loan view and trusted lender: verified.
- Real request webhook, daily overdue workflow, signed transport, secret handling, idempotent records, visible errors, actual retry: verified. Schedule configured for 09:00 UTC; manual execution used rather than waiting a day.
- Bonus per-loan reminder activity and member notification inbox: implemented.
- Workflow exports, README, security, architecture, production note and GitHub CI config: included. CI configured, not run on GitHub; fresh local clone run completed.
- Production deployment, real provider delivery/load testing, cross-browser/device certification: not claimed. Read PRODUCTION_READINESS.md.

## Local handoff

The project is running locally at http://localhost:3100. Dedicated n8n is http://localhost:5688. The original 5678 n8n service is unchanged. Use `backup/credential.txt` for local demo login; `.env` and `.env.local` hold private service configuration. The local Clerk instance is accountless development, not a long-term production identity instance; claim or configure an owned instance before production use.

Repository origin: https://github.com/jakiiii/lendloop.git. Branch: main. Local commits include c5e64ca (domain app), 1cf1393 (deployment and automation), 7acc7ee (error-handler activation). No external application submission or publication performed.
