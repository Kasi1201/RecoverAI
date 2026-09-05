# RecoverAI — Project Status

## Current milestone: M08.1 — Independent review fixes on M08 (Evidence-Calibrated Diagnosis & Decision Intelligence)

M08 built on the independently reviewed M07.1 baseline, adding an evidence-calibration layer in front of the existing M03 guardrails: it caps model self-reported confidence to what the observable failure signal supports, cross-checks the model's claimed cause against an independent deterministic classifier, and forces low decision-quality diagnoses to `human_review`. An independent review of M08 found no BLOCKER/CRITICAL/HIGH issues, no M01–M07.1 regression, and two genuine MEDIUM logic defects in the new calibration layer, both fixed here as M08.1.

### M08.1 fixed (independent review findings)

- **(MEDIUM) disagreement could still clear the human-review threshold at "strong" signal specificity** — when the model's claimed cause had strong textual support in the raw failure signal (e.g. the word "authentication" appearing in the signal) but disagreed with the independent deterministic classifier's own pick, the evidence ceiling (88) minus the flat disagreement penalty (-18) could land at 70 — above the 60 decision-quality threshold — even though two independent signals actively conflicted about the root cause. That let a disagreement-riddled diagnosis clear the gate meant to catch exactly this case. Fixed in `lib/recovery/intelligence.ts`: any disagreement now hard-caps `decisionScore` to 55, guaranteeing it always forces `human_review`, independent of how the evidence ceiling is tuned in the future.
- **(MEDIUM) the fingerprint cache could silently skip M08 calibration for pre-existing diagnoses** — `diagnoseRecoveryCase`'s cache check only compared the business-input fingerprint, not the diagnosis pipeline version. A case diagnosed before the M08 upgrade, with unchanged inputs, would be served back its old, non-calibrated confidence and skip the new decision-quality gate indefinitely after deploying M08 — the exact scenario `schemaVersion` exists to prevent, but it was never bumped or checked. Fixed: `schemaVersion` bumped 1 → 2, and the cache check now also requires the cached diagnosis to be on the current schema version, so any pre-M08 diagnosis is always recomputed with calibration applied.

Both fixes are additive safety tightening only — they make the gate strictly more conservative, never less. Regression tests: `tests/intelligence.test.ts` (new, 6 tests covering weak/moderate/strong specificity, the disagreement cap, repeated-attempt penalty, and unknown-cause capping) plus 3 new tests in `tests/recovery-diagnosis.test.ts` (the disagreement-routing outcome end-to-end, stale-cache rejection, and a same-schema cache-hit control to confirm the fix didn't disable caching outright).

See `M08_SECURITY.md` and `M08_TESTING.md` for full detail.

### Packaged-source verification record (M08.1)

- Automated tests: PASS — 158/158 (151 from M08, +6 new in `tests/intelligence.test.ts`, +1 net new in `tests/recovery-diagnosis.test.ts` — 2 replaced by 3 M08.1-specific tests plus the pre-existing 2 M08 tests retained)
- TypeScript: PASS
- ESLint: PASS — zero warnings
- Production build: PASS — same 17-route set as M08/M07.1
- `npm audit`: PASS — 0 vulnerabilities

### Review gate
M08.1 must be independently reviewed against the actual ZIP before it becomes the M09 baseline. Deployment-backed Supabase/RLS and Razorpay Test Mode gates from M05.1–M07.1 remain mandatory before production/demo claims and are not claimed as completed locally. M08/M08.1 do not require any new live-deployment gate: the calibration layer is pure application logic with no new database or provider surface.

## Previous M08 status (preserved)

## Current milestone
M08 — Evidence-Calibrated Diagnosis & Decision Intelligence

## M08 source changes
- Added independent deterministic evidence assessment for AI diagnosis.
- Added signal specificity, model-vs-deterministic agreement, confidence ceiling, calibrated confidence, and decision-quality score.
- Model self-reported confidence is no longer accepted above the observable evidence ceiling.
- Low-quality decisions (<60) are forced to human review before the existing M04+ action workflow.
- Decision panel exposes decision quality, evidence agreement, and signal strength.
- Added M08 regression tests and security/testing documentation.
- M05.1–M07.1 authorization, action, attribution, and judge-evidence controls were not intentionally weakened.

## Verification status in this build environment
Dependency installation timed out and left an incomplete `node_modules` tree (missing `tsx`), so the automated test/typecheck/lint/build gates could not be validly executed here. This is an environment/dependency-install failure, not a claimed application PASS. `node_modules` is excluded from the deliverable. Independent reviewer must run a clean `npm ci`, then all gates.

## Previous M07.1 status (preserved)

### Review gate
M07.1 must be independently reviewed against the actual ZIP before it becomes the M08 baseline. Deployment-backed Supabase/RLS and Razorpay Test Mode gates from M06.1 remain mandatory before production/demo claims and are not claimed as completed locally.

## Previous M07 status (preserved)

## Current milestone: M07 — Outcome Intelligence & Judge-Ready Evidence

M07 builds on the independently reviewed M06.1 baseline. It does not change payment execution or attribution authority. It turns the durable M06 proof into conservative business outcome intelligence suitable for a Buildathon demonstration.

### M07 implemented
- Evidence-backed recovery funnel: failures → diagnosed → action planned → proven recovered.
- Attributed revenue, proof rate, value recovery rate and evidence-backed time-to-recovery.
- Payment-method breakdown based only on attributed proof.
- Judge evidence serializer with an explicit positive/negative recovery claim.
- Anti-inflation rule: legacy `status=recovered` / `recoveredAmount` cannot count as recovered revenue.
- Demo/test evidence is visually distinguished from durable tenant evidence.
- No new provider mutations, auth bypasses, service-role writes or RLS changes.

### Baseline
M06.1 security fixes and all M01-M06.1 controls are preserved. Deployment-only Supabase/Razorpay gates remain mandatory before production/demo claims.

### Verification
Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` against the packaged ZIP. Independent Claude review is required before M07 becomes the M08 baseline.

## Previous M06.1 status (preserved)

# RecoverAI — Project Status

## Current milestone: M06.1 — Independent review fixes on M06 (End-to-End Recovery Proof & Attribution)

M06 builds on the Claude-reviewed M05.1 security baseline. It adds a durable `recovery_attributions` evidence ledger and changes the business metric so RecoverAI claims recovered revenue only when a verified exact-paise capture occurs after a completed human-approved Razorpay Test Mode recovery action. M06.1 fixes three HIGH findings from an independent post-M06 review; M05.1 controls were re-verified untouched (the M05 migration file and `lib/server/rate-limit.ts` are byte-identical to the reviewed M05.1 output).

### M06 implemented
- Evidence-backed attribution evaluator with attributed / observed-unattributed / quarantined states.
- Durable tenant-scoped recovery attribution ledger with RLS and service-owned writes.
- Database trigger evaluates verified capture evidence after webhook persistence.
- Successful captures without eligible recovery action are not credited as recovered revenue.
- Exact-paise mismatch remains quarantined.
- One webhook can create at most one attribution; one action can receive at most one recovery credit.
- Dashboard recovered-revenue metric counts attributed proof only.
- Selected case shows recovery proof, action ID, captured payment ID and evidence checks.
- M05.1 auth, RLS, human approval, dry-run-first, one-action stopping rule, idempotency and audit controls remain intact.

### M06.1 fixed (independent review findings)

- **(HIGH) service-role boundary** — `recovery_attributions` granted `all` privileges directly to `service_role`, unlike every other table in the schema. The trigger that writes to it is `security definer` and needs no such grant; the broad grant let anyone holding the service key bypass every evidence check via direct PostgREST writes. Fixed to the established `revoke all ... from service_role; grant select ... to service_role;` pattern.
- **(HIGH) eligible-action exclusion / webhook-processing crash** — the eligible-action lookup did not exclude actions already consumed by a prior attribution. A second genuine (non-duplicate) capture event for an already-attributed case would hit the `unique (tenant_id, action_id)` constraint with no exception handler, crashing out of `recoverai_persist_webhook` and permanently blocking that event via a deterministic `503` retry loop. Fixed by excluding already-consumed actions from eligibility, so the second event correctly and gracefully resolves to `observed_unattributed`.
- **(HIGH) anti-downgrade of an already-attributed case** — the trigger unconditionally overwrote `recovery_cases.case_data.recoveryProof`/`status` on every capture event for a case, so a later non-attributing event could silently erase a genuinely evidence-backed attribution from the case's displayed state (and thus from the dashboard metric, which reads only `case_data`, never `recovery_attributions` directly) even though the immutable ledger row still existed. Fixed by skipping the `recovery_cases` update when the case already has a prior `attributed` ledger row and the current event does not itself attribute.
- **(MEDIUM, fixed alongside the above)** local-demo (non-Supabase) webhook ingestion never applied the M06 evidence gate at all — `evaluateRecoveryAttribution()` was dead code, never called from any application path, so local-demo mode still marked any amount-matching capture "recovered" unconditionally. Wired in using the existing local-demo committed-action store, including local equivalents of the two fixes above.

None of the M06.1 fixes touch M01–M05.1 behavior. See `M06_SECURITY.md` for full detail and `M06_TESTING.md` for the regression coverage added for each fix.

### Packaged-source verification record (M06.1)

- Automated tests: PASS — 142/142 (125 from M06, +8 rewritten local-demo event-store tests replacing 5 stale pre-M06-behavior tests, +14 new M06 migration-security tests — net +17)
- TypeScript: PASS
- ESLint: PASS — zero warnings
- Production build: PASS — same 16-route set as M06
- Client-bundle secret scan: PASS
- `npm audit`: PASS — 0 vulnerabilities

### Review gate

M06.1 must be independently reviewed against the actual ZIP before it becomes the M07 baseline. Deployment-backed Supabase/RLS and Razorpay Test Mode tests remain mandatory before production/demo claims — in particular, the concurrency scenario behind fixes #2/#3 (two genuinely concurrent capture events for the same case) can only be proven against a live Postgres instance with two real concurrent sessions; it is pinned statically here but not live-verified.
