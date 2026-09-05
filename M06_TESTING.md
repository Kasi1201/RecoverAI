# M06 Testing — Recovery Proof & Attribution

M06 adds an evidence-backed attribution layer. A capture is credited as recovered revenue only when the durable tenant case has an exact-paise verified capture after a completed human-approved `razorpay-test` action. Captures without action evidence remain observed but uncredited; mismatches are quarantined.

## Required checks
- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- Apply M05 then M06 migrations to disposable Supabase and verify RLS.
- In Razorpay Test Mode: fail payment -> diagnose -> dry run -> approved action -> capture -> verify one attribution row and one credited amount.
- Replay capture webhook and confirm no second attribution/credit.
- Capture before action and confirm `observed_unattributed` with ₹0 credited.
- Mismatched amount and cross-tenant attempts must never receive recovery credit.

## M06.1 additions

Three HIGH findings from an independent post-M06 review were fixed; regression coverage:

- `tests/m06-migration-security.test.ts` (new, 14 tests) statically pins: RLS enabled + 4 policies on `recovery_attributions`; the fixed `service_role` grant (SELECT only, no more `grant all`); the eligible-action lookup's tenant/mode/status/temporal filters *and* its exclusion of already-consumed actions; the one-attribution-per-webhook and one-attribution-per-action unique constraints; that a quarantined event never reaches the eligible-action lookup; the `already_attributed` anti-downgrade guard and that it runs before this event's own row is inserted; that every lookup/write in the trigger is tenant-scoped; and that the trigger only fires for `payment.captured` after insert.
- `tests/razorpay-event-store.test.ts` (rewritten, 8 tests) exercises the local-demo path against the same rules: a capture with no completed action is `observed_unattributed` with ₹0 credited (this replaces the old, incorrect pre-M06 assertion that any matching capture is `case_recovered`); a capture after a genuinely completed action is `case_recovered`/`attributed`; a dry run is never eligible evidence; **a second genuine capture for an already-attributed case cannot claim a second credit and does not downgrade the case's displayed status/amount/proof** (the specific M06.1 regression test); mismatch quarantine and exact-paise decimal handling continue to pass with a real completed action as evidence.
- `tests/attribution.test.ts` (unchanged, 5 tests) continues to cover the pure `evaluateRecoveryAttribution()` function directly.

### What is still a deployment-only gate

The above are all static/unit-level regression tests. Live verification still requires a real Supabase project and cannot be proven locally:

- Applying the M06 migration (with the M06.1 fixes) to a disposable Supabase project and confirming the trigger fires correctly on real `webhook_events` inserts, including the `for update` row locks actually serializing concurrent capture events for the same case.
- **The concurrency scenario the M06.1 fix #2/#3 tests target statically** -- two genuinely concurrent `payment.captured` events for the same already-attributed case arriving at nearly the same instant -- needs two real concurrent DB sessions to prove the row lock on `recovery_cases` (acquired via `select ... for update` at the top of the trigger) actually serializes them without a live Postgres instance.
- A real Razorpay Test Mode flow: fail -> diagnose -> dry run -> approved action -> capture -> confirm exactly one `attributed` row survives a second genuine capture event without downgrading the case.
- Supabase Security/Performance Advisor run against the deployed schema, now including `recovery_attributions` and the new trigger.
