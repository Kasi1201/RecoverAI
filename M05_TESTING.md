# M05 Testing — Durable Multi-Tenant Verification

## 1. Packaged-source checks

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
```

Expected: 120/120 tests (109 from M05 plus 11 added in M05.1 for the three fixes below), clean TypeScript, zero ESLint warnings, and a successful production build.

## 2. Local-demo regression

Leave Supabase values unset/placeholders. Confirm the UI explicitly says local demo, no durable-ready claim appears, Mock Mode cases load, deterministic diagnosis works, and actual configured-mode persistence is not simulated. Partial Supabase configuration must show misconfigured and must not fall back silently.

## 3. Disposable Supabase setup

1. Create a non-production project.
2. Apply `supabase/migrations/202608250001_recoverai_m05.sql` once.
3. Create at least USER_A and USER_B in Supabase Auth.
4. Create TENANT_A and TENANT_B with `supabase/M05_TENANT_SETUP.sql`; assign viewer/operator/admin roles needed for the matrix.
5. Configure only server environment variables from `.env.example`. Replace the webhook tenant placeholder with TENANT_A.
6. Deploy over HTTPS. Run Security Advisor and Performance Advisor.

## 4. Auth and tenant matrix

Run `supabase/M05_RLS_TESTS.sql` and exercise the UI/API as both users.

| Actor | Tenant A read | Tenant B read | Diagnose/action | Membership admin |
| --- | --- | --- | --- | --- |
| A viewer in A | Allowed | Invisible | Denied | Denied |
| A operator in A | Allowed | Invisible | Allowed in A | Denied |
| A admin in A | Allowed | Invisible | Allowed in A | Allowed in A only, via `recoverai_manage_membership()` only |
| Unauthenticated | Denied | Denied | Denied | Denied |

Confirm changing the tenant cookie manually never grants access. Expired/tampered tokens must return safe 401/403 responses. Sign-out must revoke the provider session and clear all three cookies.

As of M05.1, also confirm: even a tenant admin's direct INSERT/UPDATE/DELETE against `tenant_members` fails at the grant level (before RLS even runs) — see `M05_RLS_TESTS.sql` step 7. Only `recoverai_manage_membership()`, called with the service key, may mutate membership, and every successful call must produce exactly one new `tenant_audit_events` row.

## 5. Restart-safe webhook sequence

1. Send a signed `payment.failed` Test Mode webhook and confirm `case_created` with durable true.
2. Restart the app or send the capture to a second instance with empty process memory.
3. Send a matching signed `payment.captured`; confirm the database correlates by payment/order ID and closes the same case.
4. Repeat with a different integer-paise amount; confirm `capture_amount_mismatch`, the case stays open, and a warning audit event is stored.
5. Replay the same event ID and then the same raw payload under a different event ID; each must produce one durable outcome without duplicate case/audit mutations.
6. Temporarily break DB access and confirm a verified event returns 503, allowing Razorpay retry, rather than reporting a false durable success.

## 6. Durable action concurrency

For one operator-owned diagnosed case:

1. Run the dry run and confirm no provider request occurs.
2. Re-run the same idempotency request and confirm stable replay.
3. Reuse the key with changed input and confirm conflict.
4. Send concurrent actual requests and confirm one durable reservation/commit at most.
5. Confirm the database rejects a stale diagnosis policy, changed amount, closed case, missing dry run, viewer role, and second actual action.
6. Simulate a provider timeout after request dispatch; confirm the action stays pending and future execution is blocked for reconciliation.

Use only Razorpay Test Mode. RecoverAI must never send the resulting link to a customer.

## 6a. M05.1 — membership audit trail and last-admin invariant

1. As a tenant admin (service key), call `recoverai_manage_membership(tenant, admin, 'add', new_user, 'viewer')`. Confirm the row is added and exactly one `tenant_audit_events` row is created describing the grant.
2. Attempt the same add/update/remove operations as a direct authenticated PostgREST call against `tenant_members` (not through the RPC). Confirm every one fails with a grant-level permission error, not just an RLS denial.
3. With a tenant that has exactly one admin, call `recoverai_manage_membership(..., 'update_role', that_admin, 'operator')` and `recoverai_manage_membership(..., 'remove', that_admin, null)`. Both must fail with `last_admin_protected`.
4. Add a second admin, then confirm demoting/removing the *first* admin now succeeds (a second admin remains), and demoting/removing the new last admin is rejected again.
5. Concurrency: open two separate DB sessions against a tenant with exactly two admins. In session 1, begin a transaction and call `remove` on admin X but do not commit. In session 2, concurrently call `remove` on admin Y. Session 2 must block until session 1 finishes, then either succeed (if session 1 rolled back) or fail with `last_admin_protected` (if session 1 committed) — it must never be possible for both removals to commit.

See `supabase/M05_RLS_TESTS.sql` steps 7, 7a, and 7b for the runnable versions of these checks.

## 6b. M05.1 — rate-limit identity spoofing

1. Deploy with `RECOVERAI_TRUST_PROXY_HEADERS` unset (default). Send repeated failed sign-in attempts, varying `x-forwarded-for` on every request. Confirm the rate limit still triggers — all requests must share one bucket regardless of the header value sent.
2. Deploy behind a reverse proxy confirmed to strip client-supplied `x-forwarded-for`/`x-real-ip` and set its own. Set `RECOVERAI_TRUST_PROXY_HEADERS=true`. Confirm two genuinely distinct clients now get independent rate-limit buckets, and that a client attempting to spoof the header (which the proxy overwrites before the app sees it) cannot evade its own bucket.
3. Unit coverage for both branches (default-untrusted collapse, explicit-trust differentiation, safe fallback when trust is enabled but no header is present) is in `tests/rate-limit.test.ts` and passes locally without a live deployment; steps 1–2 above still require a real deployment and are environment gates.

## 7. Secret/client scan

After build, inspect `.next/static` and the ZIP for actual configured values and these server-only names:

- `SUPABASE_SECRET_KEY`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `OPENAI_API_KEY`
- `RECOVERAI_ADMIN_APPROVAL_SECRET`
- `RECOVERAI_SESSION_SECRET`

No occurrence is allowed in client chunks. Names may appear in server source, documentation, and `.env.example`; actual values must not appear anywhere in the package.

## 8. Environment-gate reporting

If Supabase/Razorpay credentials are unavailable, report live RLS/provider/load steps as **NOT RUN — DEPLOYMENT GATE**. Static migration tests validate intended structure but cannot prove PostgreSQL execution, RLS behavior, network configuration, or real concurrency. This includes the M05.1 last-admin concurrency race (6a.5) and the live reverse-proxy rate-limit behavior (6b.1–6b.2) — both require a real deployment and cannot be proven by the local unit tests alone.
