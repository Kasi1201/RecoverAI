# M08 Security — Evidence-Calibrated Decision Intelligence

M08 does not expand payment execution authority. It strengthens M03 diagnosis before the existing M04–M06.1 human approval, action, attribution, RLS, idempotency, and audit controls.

## Controls
- Model confidence is treated as untrusted input and capped by observable failure-signal evidence.
- A deterministic classifier independently checks the model cause. Disagreement reduces decision quality.
- Decision quality below 60 forces `human_review`; it cannot select an executable recovery intervention.
- Only minimized diagnosis input is evaluated; customer email/name and provider identifiers remain excluded from the model request.
- Existing M05.1 tenant authorization and M06.1 attribution controls are unchanged.
- M08 never sends customer communication or performs a payment operation.

## M08.1 (independent review fixes)

An independent review of M08 found no BLOCKER/CRITICAL/HIGH issues and no
regression to M01–M07.1. It found two genuine MEDIUM logic defects in the new
calibration layer itself, both fixed here:

- **(MEDIUM) disagreement penalty insufficient at "strong" specificity.** When
  the model's claimed cause had strong textual support in the raw signal but
  disagreed with the independent deterministic classifier, the resulting
  `decisionScore` (evidence ceiling 88, minus a flat -18 disagreement
  penalty = 70) could still clear the 60 human-review threshold — despite two
  independent evidence sources actively conflicting about the root cause.
  Note this never allowed *execution*: `requiresHumanApproval: true` /
  `executionAllowed: false` hold unconditionally for every `finalAction`
  (see `lib/recovery/guardrails.ts`), and the UI truthfully showed
  "Disputed" agreement regardless. The gap was specifically that the
  *decision-quality gate itself* — the thing M08 exists to add — could be
  cleared by a diagnosis built on conflicting evidence. Fixed: any
  disagreement now hard-caps `decisionScore` to 55 in
  `lib/recovery/intelligence.ts`, guaranteeing `human_review` regardless of
  how the evidence ceiling is tuned in the future.
- **(MEDIUM) fingerprint cache could serve a pre-M08 diagnosis unchanged.**
  `diagnoseRecoveryCase`'s cache check compared only the business-input
  fingerprint, not the diagnosis pipeline version. A case diagnosed before
  the M08 upgrade, with unchanged inputs, would be served its old,
  non-calibrated confidence indefinitely after M08 was deployed — silently
  skipping calibration for that case. Fixed: `schemaVersion` bumped 1 → 2,
  and the cache now also requires a schema-version match, so any pre-M08
  diagnosis is always recomputed with calibration applied.

Both fixes only make the gate more conservative; neither loosens any
existing check. `lib/recovery/attribution.ts`, webhook signature
verification, rate limiting, RLS-scoped queries, and the M06/M07.1 evidence
gates are untouched.
