import { RecoveryCase, RiskLevel } from "@/lib/types";
import { GuardrailDecision, ModelDiagnosis, RecoveryAction } from "./types";

function riskForScore(score: number): Exclude<RiskLevel, "pending"> {
  if (score >= 85) return "critical";
  if (score >= 70) return "high";
  if (score >= 50) return "medium";
  return "low";
}

export function calculateRisk(caseData: RecoveryCase, diagnosis: ModelDiagnosis) {
  const causeRisk = {
    insufficient_funds: 68,
    issuer_unavailable: 46,
    expired_card: 82,
    authentication_failed: 64,
    customer_cancelled: 58,
    collect_expired: 44,
    checkout_abandoned: 40,
    unknown: 76,
  }[diagnosis.causeCode];
  const amountSubunits = caseData.amountSubunits ?? Math.round(caseData.amount * 100);
  const amountRisk = amountSubunits >= 2_500_000 ? 15 : amountSubunits >= 1_000_000 ? 8 : 0;
  const attemptRisk = Math.min(caseData.attempts, 3) * 4;
  const score = Math.max(0, Math.min(100, causeRisk + amountRisk + attemptRisk));
  return { riskScore: score, riskLevel: riskForScore(score) };
}

function changeAction(
  current: RecoveryAction,
  next: RecoveryAction,
  reasons: string[],
  reason: string,
) {
  reasons.push(reason);
  return current === next ? { action: current, changed: false } : { action: next, changed: true };
}

export function applyDeterministicGuardrails(
  caseData: RecoveryCase,
  diagnosis: ModelDiagnosis,
): GuardrailDecision {
  const reasons = [...diagnosis.guardrailReasons];
  let finalAction = diagnosis.recommendedAction;
  let retryDelayMinutes = diagnosis.retryDelayMinutes;
  let maxAttempts = Math.min(2, diagnosis.suggestedMaxAttempts);
  let changed = maxAttempts !== diagnosis.suggestedMaxAttempts;
  let policyLocked = false;

  if (caseData.status === "recovered" || caseData.status === "escalated") {
    return {
      status: "rejected",
      finalAction: "no_action",
      retryDelayMinutes: null,
      maxAttempts: 0,
      requiresHumanApproval: true,
      executionAllowed: false,
      reasons: [...reasons, "The case is already closed; no recovery recommendation may run."],
    };
  }

  if (diagnosis.confidence < 65 || diagnosis.causeCode === "unknown") {
    const result = changeAction(finalAction, "human_review", reasons, "Low-confidence or unknown diagnoses are forced to human review.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = null;
    maxAttempts = 0;
    policyLocked = true;
  }

  const amountSubunits = caseData.amountSubunits ?? Math.round(caseData.amount * 100);
  if (amountSubunits >= 2_500_000 && finalAction !== "human_review" && finalAction !== "no_action") {
    const result = changeAction(finalAction, "human_review", reasons, "Cases at or above INR 25,000 require human approval before selecting a recovery path.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = null;
    maxAttempts = 0;
    policyLocked = true;
  }

  if (!policyLocked && diagnosis.causeCode === "expired_card") {
    const result = changeAction(finalAction, "alternate_payment_method", reasons, "Expired instruments can never be retried.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = null;
    maxAttempts = 1;
  }

  if (!policyLocked && diagnosis.causeCode === "authentication_failed") {
    const result = changeAction(finalAction, "alternate_payment_method", reasons, "Authentication failures require fresh customer action and cannot loop automatically.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = Math.max(30, retryDelayMinutes ?? 0);
    maxAttempts = Math.min(1, Math.max(1, maxAttempts));
  }

  if (!policyLocked && (diagnosis.causeCode === "insufficient_funds" || diagnosis.causeCode === "customer_cancelled")) {
    const result = changeAction(finalAction, "fresh_payment_link", reasons, "This signal forbids automatic charging and requires a customer-initiated payment path.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = Math.max(240, retryDelayMinutes ?? 0);
    maxAttempts = 1;
  }

  if (!policyLocked && diagnosis.causeCode === "issuer_unavailable") {
    const result = changeAction(finalAction, "delayed_retry", reasons, "Transient issuer failures permit only one delayed retry recommendation.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = Math.max(30, retryDelayMinutes ?? 0);
    maxAttempts = 1;
  }

  if (!policyLocked && (diagnosis.causeCode === "collect_expired" || diagnosis.causeCode === "checkout_abandoned")) {
    const result = changeAction(finalAction, "fresh_payment_link", reasons, "Expired or abandoned checkout paths require a fresh customer-initiated link.");
    finalAction = result.action;
    changed ||= result.changed;
    retryDelayMinutes = Math.max(diagnosis.causeCode === "checkout_abandoned" ? 60 : 15, retryDelayMinutes ?? 0);
    maxAttempts = 1;
  }

  reasons.push("M03 produces a recommendation only; execution, retries, payment links, refunds, transfers, discounts, and outreach remain disabled.");

  return {
    status: changed ? "modified" : "approved",
    finalAction,
    retryDelayMinutes,
    maxAttempts,
    requiresHumanApproval: true,
    executionAllowed: false,
    reasons: [...new Set(reasons)].slice(0, 8),
  };
}

export function actionLabel(action: RecoveryAction) {
  return {
    delayed_retry: "Delayed retry recommendation",
    fresh_payment_link: "Fresh payment link recommendation",
    alternate_payment_method: "Alternate payment method recommendation",
    human_review: "Human review required",
    no_action: "No recovery action",
  }[action];
}
