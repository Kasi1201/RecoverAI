# M05 Independent Claude Review Prompt

Review the attached **RecoverAI M05 source ZIP** as an independent security, database-isolation, and correctness reviewer. Inspect the actual source and run the commands; do not rely on documentation, screenshots, or a live preview alone. Do not modify the project and do not begin M06.

## Required local commands

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
```

Expected packaged-source result: 109/109 tests, clean type-check, zero lint warnings, and a successful Next.js production build.

## Source-level requirements

Verify each item with file/line evidence:

1. M02.1 raw-body HMAC verification, Test Mode enforcement, failed/captured normalization, event/payload deduplication, integer-paise matching, and mismatch quarantine remain intact.
2. M03 diagnosis stays structured and guardrailed; M04 action choice, amount, currency, provider URL, and safety flags remain server-owned.
3. Supabase supports only an explicit local-demo mode or a complete valid configuration. Partial/placeholder/non-HTTPS/non-project hosts and legacy or malformed keys are blocked.
4. `SUPABASE_SECRET_KEY` is server-only. It and all Razorpay/OpenAI/approval secrets are absent from client code, `.next/static`, browser responses, and the ZIP.
5. Password sign-in, refresh, sign-out revocation, tenant selection, and status use fixed same-origin server routes with strict request parsing, body limits, safe errors, and rate limiting where appropriate.
6. Access tokens are validated against Supabase Auth for protected requests; the app does not trust a client user ID, tenant ID, role, or unverified session claim.
7. Access/refresh/tenant cookies are HttpOnly, SameSite=Strict, path-limited, and Secure in production. Tokens are never returned to browser JavaScript.
8. Every exposed tenant table enables RLS and has separate SELECT/INSERT/UPDATE/DELETE policies. Anonymous access is revoked.
9. Direct authenticated writes to recovery cases, webhooks, diagnoses, actions, idempotency, and audit are denied. Reads are RLS-scoped.
10. Tenant membership selection cannot cross tenants. Viewer/operator/admin permissions match the documented matrix.
11. Security-definer helpers/functions pin a safe `search_path`; sensitive RPC execution is revoked from public/anon/authenticated and granted only to the server role.
12. User-initiated mutation RPCs receive the server-verified actor/tenant and independently recheck membership role in the database.
13. Webhook tenant routing comes only from fixed server config, never the payload/query/browser.
14. Durable webhook deduplication and captured-payment correlation occur inside the database transaction by payment/order ID and survive process restart or horizontal scaling.
15. Capture success requires the exact stored integer-paise amount; mismatch leaves the case open and writes warning audit evidence.
16. Diagnosis, action, idempotency, stopping-rule, case update, and audit writes are atomic where required.
17. The actual action RPC locks/rechecks the case, latest diagnosis action, exact amount, durable dry-run proof, idempotency binding, and one-action-per-tenant-case rule.
18. A provider request that may have been received leaves the reservation locked for reconciliation; it is not unsafely released and retried.
19. No route charges/retries a payment, refunds, transfers, creates offers/discounts/orders, sends outreach, supports live keys, or sends a payment link to a customer.
20. Local-demo fallback is explicit. Configured mode reads/writes durable state rather than silently falling back to process memory on database/auth failure.
21. Persistence/auth status responses disclose no secret, token, internal provider response, or database detail.
22. Documentation clearly distinguishes locally verified source checks from the required live Supabase RLS/load gates.

## Required disposable-Supabase verification

If a disposable Supabase project is available, apply `supabase/migrations/202608250001_recoverai_m05.sql`, create two Auth users and two tenants, then execute `supabase/M05_RLS_TESTS.sql` as separate sessions. Verify:

- User A cannot select or mutate tenant B rows, and vice versa.
- A viewer cannot call mutation RPCs or directly write protected tables.
- An operator can diagnose/dry-run/execute only within their tenant through the app server.
- A tenant admin can manage memberships only in that tenant.
- The server secret is absent from Authorization Bearer and browser/client artifacts.
- A failed webhook followed by a process restart and matching captured webhook still closes the durable case; a different amount is quarantined.
- Concurrent duplicate dry-run/action/webhook requests produce one durable outcome and stable idempotent replay.

If no project/credentials are available, mark these **NOT RUN — DEPLOYMENT GATE**. Do not report them as PASS based only on regex/static tests.

## Load and advisor checks

On an isolated HTTPS staging deployment, follow `M05_LOAD_TEST_PLAN.md`, run the bounded load harness, and run Supabase Security Advisor and Performance Advisor. Do not point it at production or execute a real financial action.

## Required report format

Return:

1. Final verdict: **PASS**, **PASS WITH REQUIRED FIXES**, or **FAIL**
2. Executive summary
3. Exact local command results
4. Requirement checklist with PASS/FAIL/NOT RUN and file/line evidence
5. Live Supabase RLS/transaction results, explicitly separated from static review
6. Security findings grouped Critical / High / Medium / Low
7. Secret and client-bundle review
8. M02.1/M03/M04 regression review
9. Load/advisor results or explicit deployment gates
10. Known limitations versus undisclosed defects
11. Direct answer: **Is it safe to begin M06?**

Do not declare M06 safe if a required source check or production build fails. If live Supabase tests were unavailable, say whether the source is review-approved but deployment remains blocked on those tests.
