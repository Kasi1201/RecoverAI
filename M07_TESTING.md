# M07 Testing

New tests: `tests/outcome-intelligence.test.ts`.

Acceptance gates:
1. Only attributed M06 proof counts as recovered revenue.
2. Legacy recovered status/amount cannot inflate the metric.
3. Quarantined/unattributed capture produces a negative recovery claim.
4. Existing M01-M06.1 tests remain green.
5. Typecheck, lint and production build pass.
6. Live Supabase/Razorpay deployment gates from M06.1 remain mandatory and are not claimed as completed locally.

## M07.1 Testing (independent review fixes)

New/updated regression tests, all pure `lib/` unit tests (consistent with the
rest of the suite — no test in this project unit-tests `route.ts` files
directly, since `resolvePersistenceContext`/`lib/actions/cases.ts` are tagged
`server-only`, which only resolves under Next's own build/runtime, not plain
`node --test`. The new evidence route's reachability is instead verified by
`npm run build`, which type-checks and registers it in the route table below).

1. `tests/outcome-intelligence.test.ts`:
   - `judge evidence refuses a recovery claim when no proof exists yet` — the
     evidence route can hand `buildJudgeEvidence` a case with no
     `recoveryProof` at all; confirms it still returns a negative claim.
   - `action-planned funnel step requires diagnosis, not a seeded placeholder
     next action` — locks in the funnel fix.
2. `tests/metrics.test.ts`:
   - `recovered-revenue metric never disagrees with outcome-intelligence
     attributed revenue` — locks in the shared-helper drift fix against a
     mixed attributed/legacy/quarantined/observed-unattributed set.
3. `tests/razorpay-event-store.test.ts`:
   - `failed payment ingestion records the original failure time` — locks in
     `failureOccurredAt` population.

Acceptance gates (M07.1, additive to the M07 gates above):
7. `buildJudgeEvidence` is reachable from a real route (`GET
   /api/recovery-cases/[caseId]/evidence`), tenant-scoped identically to
   existing case routes, and appears in the production build's route table.
8. The "action planned" funnel count only includes cases that have actually
   been diagnosed.
9. `calculateMetrics().recovered` and `calculateOutcomeIntelligence().attributedRevenueSubunits`
   are computed by the same shared function and cannot drift apart.
10. `RecoveryCase.failureOccurredAt` is populated at ingestion for real
    Razorpay-sourced cases.
11. All M07 and M06.1 tests remain green; typecheck, lint and build pass with
    the same route-table shape plus the one new route.
