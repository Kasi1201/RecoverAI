# M07 Security — Outcome Intelligence & Judge Evidence

M07 is deliberately read-only with respect to recovery execution. It adds no provider mutation, webhook trust path, service-role write, RLS policy, or authentication bypass.

## Claims boundary
- Revenue is counted only when `recoveryProof.status === "attributed"`.
- Legacy `status: recovered` and `recoveredAmount` fields cannot create an M07 revenue claim.
- Observed-unattributed and quarantined captures contribute zero recovered revenue.
- Judge evidence serializes the existing M06 proof; it does not manufacture proof.
- M05.1/M06.1 human approval, dry-run-first, tenant isolation, idempotency, audit, webhook verification and anti-downgrade controls remain the authority.

## Review focus
Independent review should verify M07 cannot inflate recovery metrics, cannot turn demo state into production evidence, and does not weaken M06.1 attribution semantics.

## M07.1 (independent review fixes)

An independent review of M07 found no BLOCKER/CRITICAL/HIGH issues and no M06.1
regression. It found two MEDIUM and three LOW findings, all fixed here without
touching M06.1 attribution or security behavior:

- **(MEDIUM) judge evidence was unreachable.** `buildJudgeEvidence` existed and
  was correct but was never called from any route or UI element. Added a
  read-only `GET /api/recovery-cases/[caseId]/evidence` route and a "Judge
  evidence (JSON)" link in the selected-case panel. The route is
  tenant-scoped identically to the existing `/api/recovery-cases` and
  `.../diagnose` routes: Supabase mode uses `getDurableCase`, which filters
  by `tenant_id=eq.<membership.tenantId>`; local-demo mode uses the existing
  `getCanonicalRecoveryCase`. No new mutation path, no new auth model.
- **(MEDIUM) "action planned" funnel step was inflated.** It counted any case
  with non-empty `nextAction`, but newly-ingested cases are seeded with a
  non-empty placeholder ("Run structured diagnosis...") before diagnosis
  happens. Now gated on the same "has this case actually been diagnosed"
  check already used for the "diagnosed" step.
- **(LOW) two independently-computed revenue figures.** The top metrics card
  and the Outcome Intelligence panel each re-derived the evidence-gated
  revenue sum. Factored into one shared `attributedRevenueSubunits()` helper
  so the two figures cannot drift apart.
- **(LOW) `failureOccurredAt` declared but never populated.** Real
  Razorpay-sourced cases silently relied on the `createdAt` fallback. Now
  populated at case creation (`event.occurredAt`), same value the fallback
  already produced — no behavior change, removes the latent trap.
- **(LOW) mock dataset visually contradicted the panel.** The illustrative
  mock dataset carries legacy `status: "recovered"` narrative badges with no
  `recoveryProof`, so the case table could show "Recovered" while the panel
  correctly reported zero attributed revenue. Added an explicit caveat note
  in the panel when viewing that dataset.

None of these touch `lib/recovery/attribution.ts`, the webhook signature
path, rate limiting, RLS-scoped queries, or the M06 evidence gate itself.
