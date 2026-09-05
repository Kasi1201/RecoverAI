# M08 Testing

M08 adds regression tests proving that unsupported 99% model confidence is capped, disagreement is visible, and low-quality decisions route to human review. It also proves explicit expired-card evidence can retain high calibrated confidence when model and deterministic evidence agree.

Required gates: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Live Supabase/Razorpay gates from M05.1–M07.1 remain required before deployment claims.

## M08.1 Testing (independent review fixes)

New/updated regression tests, all pure `lib/` unit tests (consistent with
the rest of the suite):

1. `tests/intelligence.test.ts` (new — 6 tests, direct unit coverage of
   `assessDiagnosisEvidence` that M08's own tests didn't reach):
   - `weak specificity caps confidence to 60 regardless of self-reported value`
   - `moderate specificity (model agrees with a non-strong-pattern deterministic cause) caps at 82`
   - `disagreement always forces decision score below the human-review threshold, even at strong specificity` — locks in the MEDIUM disagreement-cap fix directly at the unit level.
   - `repeated prior attempts reduce decision score`
   - `unknown cause code is always capped to a low decision score even on model/deterministic agreement`
   - `self-reported confidence at or below the ceiling is never altered`
2. `tests/recovery-diagnosis.test.ts` (+3 tests, end-to-end through `diagnoseRecoveryCase`):
   - `M08.1 forces human review when a strongly-worded model claim disagrees with the deterministic classifier` — same fix, exercised through the full pipeline including `guardrailDecision.finalAction`.
   - `M08.1 does not reuse a cached pre-M08 diagnosis even when the fingerprint still matches` — locks in the `schemaVersion` cache fix; constructs a legacy `schemaVersion: 1` diagnosis with a matching fingerprint and confirms it is recomputed, not served from cache.
   - `a current-schema diagnosis with an unchanged fingerprint is still served from cache` — control test confirming the fix didn't disable caching outright.

Acceptance gates (M08.1, additive to the M08 gates above):
7. Any disagreement between the model and the independent deterministic
   classifier forces `decisionScore` below 60, regardless of signal
   specificity or how the evidence ceiling is tuned.
8. A diagnosis produced under an older schema version is never served from
   the fingerprint cache once the pipeline's guarantees change; a
   same-version cache hit still works.
9. All M08 and M01–M07.1 tests remain green; typecheck, lint and build pass
   with the same 17-route shape.
