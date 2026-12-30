export const diagnosisCauseCodes = [
  "insufficient_funds",
  "issuer_unavailable",
  "expired_card",
  "authentication_failed",
  "customer_cancelled",
  "collect_expired",
  "checkout_abandoned",
  "unknown",
] as const;

export const recoveryActions = [
  "delayed_retry",
  "fresh_payment_link",
  "alternate_payment_method",
  "human_review",
  "no_action",
] as const;

export type DiagnosisCauseCode = typeof diagnosisCauseCodes[number];
export type RecoveryAction = typeof recoveryActions[number];
export type DiagnosisMode = "openai" | "deterministic-fallback";
export type GuardrailStatus = "approved" | "modified" | "rejected";

export type DiagnosisInput = {
  caseId: string;
  paymentMethod: string;
  failureSignal: string;
  amountBand: "under_1k" | "1k_to_10k" | "10k_to_25k" | "25k_plus";
  priorAttempts: number;
  caseState: "active" | "monitoring" | "recovered" | "escalated";
};

export type ModelDiagnosis = {
  causeCode: DiagnosisCauseCode;
  causeSummary: string;
  confidence: number;
  recommendedAction: RecoveryAction;
  actionRationale: string;
  retryDelayMinutes: number | null;
  suggestedMaxAttempts: number;
  guardrailReasons: string[];
  customerMessageDraft: string | null;
};

export type GuardrailDecision = {
  status: GuardrailStatus;
  finalAction: RecoveryAction;
  retryDelayMinutes: number | null;
  maxAttempts: number;
  requiresHumanApproval: boolean;
  executionAllowed: false;
  reasons: string[];
};

export type RecoveryDiagnosis = ModelDiagnosis & {
  // Bumped whenever the diagnosis pipeline's guarantees change (e.g. M08's
  // evidence calibration). The fingerprint cache in diagnosis-service.ts
  // checks this too, so a diagnosis produced under an older pipeline
  // version is never served back as if it satisfies current guarantees.
  schemaVersion: number;
  mode: DiagnosisMode;
  model: string | null;
  generatedAt: string;
  fingerprint: string;
  riskScore: number;
  riskLevel: "critical" | "high" | "medium" | "low";
  guardrailDecision: GuardrailDecision;
  intelligence?: {
    signalSpecificity: "strong" | "moderate" | "weak";
    deterministicCause: DiagnosisCauseCode;
    modelAgreement: boolean;
    confidenceCeiling: number;
    calibratedConfidence: number;
    decisionScore: number;
    reasons: string[];
  };
};

