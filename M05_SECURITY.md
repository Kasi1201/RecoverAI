# M05 Security — Auth, Tenant Isolation, and Durable Actions

> **M05.1 addendum:** this document describes M05 as originally shipped, with
> the three fixes from the independent M05 review folded in inline below and
> summarized in full in the "M05.1 security fixes" section near the end. Read
> that section first if you already know M05.

## Trust model

- The browser is untrusted and supplies no authoritative actor, role, tenant, amount, action, or provider endpoint.
- Supabase Auth establishes identity. Protected routes revalidate the access token against Auth and then load memberships through RLS.
- A selected-tenant cookie is only a preference; it is accepted only when the verified user currently has that membership.
- User reads use the publishable key and user JWT. Privileged writes use the server-only secret key through fixed RPC paths.
- Database mutation functions independently verify user membership/role. Application authorization is not the only gate.

## Key isolation

M05 accepts only a root HTTPS `*.supabase.co` project URL and current `sb_publishable_` / `sb_secret_` keys. It rejects partial configuration and identical/placeholder keys. The secret key is never used in an Authorization Bearer header or sent to client code. `NEXT_PUBLIC_` secret configuration is unsupported.

Supabase access/refresh tokens are stored in HttpOnly, SameSite=Strict cookies. Paths are limited to `/api` and `/api/auth`; production cookies are Secure. Sign-out attempts provider revocation before deleting local cookies.

## RLS and grants

The migration enables RLS on all nine exposed tables (eight from M05, plus M05.1's `tenant_audit_events`) and creates separate policies for all four commands. Anonymous privileges are revoked. Authenticated users receive SELECT grants; direct writes to tenants' membership, cases, webhooks, diagnoses, actions, idempotency, and audit are unavailable even before policy evaluation — every mutation goes through a `security definer` RPC granted only to `service_role`.

Tenant admins may update tenant metadata (name/slug) directly, in a tenant where the database resolves them as admin — this is unchanged from M05 and was reviewed and found sound. Membership changes (grant, role change, revoke) are different: as of M05.1 they no longer accept any direct table write (see below) and go exclusively through `recoverai_manage_membership()`, which also enforces that a tenant can never be left with zero admins.

## Transaction gates

- Webhook: tenant/event/digest dedupe, durable correlation, amount comparison, case update, and audit share one transaction.
- Diagnosis: current case, immutable diagnosis version, and audit share one transaction.
- Action begin: row lock, role, case state, latest policy, amount, dry-run proof, idempotency, and stopping rule are rechecked atomically.
- Action finish: transition, provider result, idempotency completion, case summary, and audit commit together.
- Provider uncertainty: after any attempted provider call, the pending action is deliberately retained. Automated retry is blocked until a human reconciles it.

## Explicit non-capabilities

There is no live-key support, automatic charge/retry, refund, transfer, discount, order creation, outreach, customer link delivery, autonomous execution, or browser-side service access.

## M05.1 security fixes

M05.1 fixes three findings from an independent post-M05 review. It does not touch M01–M05 application behavior, does not start M06, and does not add a membership-management UI (no such UI existed before M05.1 either — see below).

### Fix 1 (HIGH) — tenant_members audit-trail gap

**Before:** `public.tenant_members` carried a direct `grant insert, update, delete ... to authenticated`, paired with RLS policies that allowed any tenant admin to add, promote/demote, or remove a member straight through PostgREST. No RPC was involved, so no `audit_events` row (or anything else) was ever written for the single most security-sensitive action in the system: granting or revoking `admin`/`operator`/`viewer` access.

**After:** that grant is removed. `tenant_members` now only carries `SELECT` for `authenticated`, and its INSERT/UPDATE/DELETE policies are unconditionally `with check (false)` / `using (false)` — the same "denied" convention used by every other table in the schema. The only way to mutate membership is `public.recoverai_manage_membership(tenant_id, actor_user_id, action, target_user_id, role)`, a new `security definer` RPC granted only to `service_role`. It independently re-verifies the actor is an admin of that tenant (it does not trust any caller-asserted role) and writes an auditable row to a new `public.tenant_audit_events` table in the same transaction as the mutation, so a grant/promotion/demotion/revocation can no longer happen without leaving a record.

`public.tenant_audit_events` is a new table, not a repurposing of `public.audit_events`, because `audit_events` rows carry a mandatory foreign key to a specific `recovery_cases` row and membership changes aren't tied to any case. It has the same RLS shape as every other table (tenant-member `SELECT`, all direct writes denied) and the same append-only, RPC-only write model.

**Scope note:** no application API route calls this RPC yet, because none existed before M05.1 either (confirmed: no pre-existing route touched `tenant_members` at all — the direct-grant loophole above was the *only* way membership was ever mutated post-bootstrap). Building an admin membership-management UI/route is new-feature scope and was explicitly out of bounds for this fix. What M05.1 guarantees is that whenever that UI is eventually built (in M06 or later), it has no path to bypass the audit trail — the direct table grant that made bypass possible is gone.

### Fix 2 (MEDIUM) — last-admin invariant, made concurrency-safe

**Before:** nothing stopped a tenant's last remaining admin from being demoted or removed (by themselves or another admin), permanently locking the tenant out of administration.

**After:** `recoverai_manage_membership()` rejects (`last_admin_protected`) any `update_role` that would change the tenant's only admin to a non-admin role, and any `remove` of the tenant's only admin. To make this safe under concurrent requests — e.g., two different admins each trying to remove a different admin at nearly the same instant — the RPC first locks the tenant's row (`select ... from public.tenants where id = p_tenant_id for update`) before reading the actor's role or counting current admins. This serializes every membership mutation for a given tenant, so two concurrent requests cannot each observe "more than one admin remains" and both proceed to zero. The second request blocks until the first commits or rolls back, then re-evaluates against the post-commit state.

### Fix 3 (MEDIUM) — rate-limit identity spoofing

**Before:** `requestIdentity()` (used to bucket sign-in, reauth, action-execute, action-preview, diagnose, and webhook rate limits) trusted the client-supplied `x-forwarded-for` / `x-real-ip` headers unconditionally. Any client could set a different value on every request and receive a fresh rate-limit bucket each time, defeating the sign-in brute-force limiter, the reauth-attempt limiter, and every other limiter in the app.

**After:** proxy headers are only trusted when the deployer explicitly sets `RECOVERAI_TRUST_PROXY_HEADERS=true` — which must only be done when a reverse proxy the deployer controls sits in front of the app and strips any client-supplied `x-forwarded-for`/`x-real-ip` before setting its own (see "Production proxy configuration" below). When trust is not enabled (the default), or a trusted proxy sent no identity header, every request collapses to one shared identity bucket instead of a per-header one. This is a deliberate fail-safe: the limiter becomes coarser (one shared budget for all unidentified traffic) rather than failing open (unlimited per-spoofed-header budgets). No call site changed — `requestIdentity(headers)` keeps its existing one-argument call shape at all six existing call sites; the trust decision is read from the environment internally.

### Production proxy configuration (required before setting `RECOVERAI_TRUST_PROXY_HEADERS=true`)

Only enable this flag if:
1. The app is deployed behind a reverse proxy or platform edge (e.g., a load balancer, Nginx, Cloudflare, or a PaaS edge) that you control or trust, **and**
2. That proxy is configured to **overwrite** — not append to — `x-forwarded-for` and `x-real-ip` on every request, discarding whatever the client sent, **and**
3. The application is not reachable by any path that bypasses that proxy (no direct origin access).

If any of these isn't true, leave `RECOVERAI_TRUST_PROXY_HEADERS` unset (or `false`). Getting this wrong in the "trust enabled but no real proxy" direction silently restores the original vulnerability.

### What M05.1 intentionally did not touch

Per explicit instruction, the existing recovery-action idempotency/concurrency implementation (`recoverai_begin_action`/`recoverai_finish_action`/`recoverai_abort_action`, the `for update` row locks, the unique-constraint-plus-exception-handler duplicate-webhook handling) was re-examined and found sound — no defect was discovered, so none of it was modified. A regression test (`M05.1: existing recovery-action idempotency/concurrency implementation is unchanged`) pins the load-bearing fragments of that logic so any future accidental change is caught. Likewise, `tenants_update_admin` (direct admin update of tenant name/slug) was reviewed, found to not be a membership/role-grant action, and left untouched.

## Production gates

Before production: run the live RLS matrix (now including `tenant_audit_events` and `recoverai_manage_membership`), Security/Performance Advisors, shared (cross-instance) rate limiting, MFA/SSO/account policy, legally approved retention automation, backup/restore testing, monitoring/alerting, a reconciliation workflow, and confirmation of the reverse-proxy configuration above if `RECOVERAI_TRUST_PROXY_HEADERS` will be enabled. M05/M05.1 documentation does not convert these unrun gates into passes.

M04's independent shared approval secret is preserved as a milestone action gate. Supabase operator identity and tenant role are also required, but the shared secret is not a substitute for per-user MFA or production step-up authentication.
