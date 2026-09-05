# M04 Security and Safety Review

## Secrets and Test Mode

- `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RECOVERAI_ADMIN_APPROVAL_SECRET`, and `RECOVERAI_SESSION_SECRET` are imported only through server-only modules.
- The status API returns booleans and safe explanatory text, never secret values.
- The approval and session secrets must be independent; placeholder, partial, and short configurations fail closed.
- Razorpay live key IDs remain explicitly blocked. Action execution additionally requires a configured `rzp_test_` key.
- The provider URL is fixed in code and cannot be redirected by an environment variable.
- Provider error bodies are never returned to the browser or included in thrown messages.

## Human approval

- Actual execution requires an open, diagnosed canonical case.
- The operator must type the exact case ID.
- The operator approval value is compared in constant time and is not stored or returned.
- Successful re-authentication issues a five-minute HMAC-signed token scoped to one case and one `recovery_action` scope.
- Tokens contain issued/expiry timestamps and a cryptographically random nonce.
- Verification rejects missing, malformed, tampered, expired, wrong-case, wrong-scope, future-issued, or wrong-lifetime claims.
- The token is stored in an `HttpOnly`, `SameSite=Strict` cookie limited to `/api/recovery-cases`; production cookies use `Secure`.
- This is a demo re-authentication gate, not a substitute for production identity, roles, or tenant authorization.

## CSRF and request validation

- Re-authentication, preview, and execution require an exact same-origin `Origin` header.
- Request bodies must be `application/json`, are capped at 4096 bytes, and use exact key sets.
- Case IDs and idempotency keys use strict formats and length bounds.
- Routes resolve canonical server data and reject client attempts to choose an action, amount, currency, customer, provider endpoint, or safety flag.
- Preview and execution are rate-limited by source/case plus broader case/global buckets; re-authentication is limited to five attempts per source per fifteen minutes, with a global cap.

## Financial and outreach safety

- Dry-run proof is enforced by the server for the current plan fingerprint, not only by the UI.
- Dry runs call no provider.
- Delayed-retry execution creates only an internal manual-review record; it never calls a charge or retry API.
- Payment-link execution creates a customer-initiated Razorpay Test Mode link; it does not charge a stored instrument.
- The provider payload fixes `accept_partial: false`, email/SMS notification off, and reminders off.
- Customer name, email, phone, payment ID, and order ID are not sent to the payment-link API.
- RecoverAI contains no refund, transfer, offer, discount, order, retry-charge, or message-delivery executor.
- The UI displays a Test link only to the operator and labels it as not sent.

## Idempotency and stopping rules

- Idempotency keys are stored as SHA-256 digests.
- The request fingerprint binds the idempotency entry to the server plan and dry-run/actual mode.
- Same-key/same-request returns the original record without a second provider call.
- Same-key/different-request returns HTTP 409.
- An in-flight reservation prevents concurrent actual actions for the same case in one process.
- Provider failure releases the reservation so the same idempotent request can be retried safely.
- One successful actual action commits a permanent per-process stopping rule for the case; dry runs do not consume it.
- Captured or escalated cases are independently blocked by canonical case state.

## Known pre-production gaps

- No real user/tenant authentication or authorization.
- No durable database, transaction, audit retention, or cross-replica idempotency.
- No database row-level security. M05 must define and test separate policies for cases, diagnoses, action records, idempotency records, and audit events.
- Rate limits are process-local and must move to shared infrastructure.
- The shared approval secret needs a managed identity/MFA flow, rotation, revocation, and operator attribution before production.
- A production payment-link lifecycle needs expiry/cancellation policy, customer-consent and delivery design, reconciliation, and incident controls.
- Staged load tests must measure p50/p95/p99 latency, provider failures, shared-limit behavior, database connections, CPU, memory, and cost.

These gaps are acceptable only for the milestone-scoped Razorpay Test Mode demo and block production use.
