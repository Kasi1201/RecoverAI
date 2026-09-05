# RecoverAI Architecture — M05

## Request authority

1. The browser calls only same-origin RecoverAI routes. It never receives the Supabase secret key, Razorpay secrets, OpenAI key, or approval/session secrets.
2. Sign-in is proxied to Supabase Auth. Access and refresh tokens are stored in HttpOnly cookies, not JavaScript storage.
3. Each protected request revalidates the access token with Supabase Auth, reads RLS-scoped memberships using the user JWT, and verifies the selected tenant cookie belongs to that user.
4. User reads use the publishable key plus the verified user JWT, so PostgreSQL RLS remains authoritative.
5. Sensitive mutations call service-only database functions with the server secret key. The server supplies the verified user UUID and tenant UUID; each user-initiated function independently rechecks membership role before writing.

## Durable data path

```mermaid
flowchart LR
    B["Browser"] --> A["Same-origin API"]
    A --> U["Supabase Auth verification"]
    A --> R["User-JWT RLS reads"]
    A --> G["Service-only guarded RPC"]
    G --> T["Atomic tenant transaction"]
    T --> D["Cases / diagnoses / actions"]
    T --> I["Idempotency / audit"]
```

The eight exposed tables are `tenants`, `tenant_members`, `recovery_cases`, `webhook_events`, `diagnoses`, `action_records`, `idempotency_records`, and `audit_events`. Every table enables RLS and has separate SELECT, INSERT, UPDATE, and DELETE policies. Operational tables grant authenticated users SELECT only; writes occur through guarded service functions.

## Webhook transaction

1. M02.1 reads the untouched raw body, verifies the Razorpay HMAC signature in constant time, then parses and normalizes the event.
2. A fixed server-side tenant UUID routes the webhook; the request cannot choose a tenant.
3. `recoverai_persist_webhook` checks tenant-scoped event ID and raw-payload digest uniqueness.
4. Failed payments create or safely update the deterministic recovery case.
5. Captured payments query durable cases by payment ID or order ID inside the same transaction. Exact integer-paise matches close the case; mismatches remain open and receive a warning audit event.
6. The function returns the database-authoritative outcome/case ID. A persistence failure returns HTTP 503 so Razorpay can retry.

This path does not depend on process memory for durable correlation.

## Diagnosis and action transactions

`recoverai_save_diagnosis` requires an operator/admin membership and atomically writes the current case, immutable diagnosis version, and audit events.

`recoverai_begin_action` locks the tenant case and rechecks role, open state, latest diagnosis policy, exact database amount, operation mapping, dry-run proof, idempotency digest/request fingerprint, and the one-actual-action rule. `recoverai_finish_action` validates the transition/provider result and commits action, idempotency, case summary, and audit. A pre-provider failure may abort safely; once a provider request is attempted, the pending reservation stays locked for reconciliation.

## Remaining local state

Process-local M02/M03/M04 stores remain only for the explicit no-Supabase demo, and rate limiting remains process-local. In configured mode, cases, diagnoses, webhook outcomes, action proof, idempotency, and audit are durable.
