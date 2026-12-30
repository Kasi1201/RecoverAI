import type { DiagnosisInput, ModelDiagnosis } from "./types";
import { deterministicDiagnosis } from "./fallback";

export type DiagnosisEvidence = {
  signalSpecificity: "strong" | "moderate" | "weak";
  deterministicCause: ModelDiagnosis["causeCode"];
  modelAgreement: boolean;
  confidenceCeiling: number;
  calibratedConfidence: number;
  decisionScore: number;
  reasons: string[];
};

const strongPatterns: Record<string, RegExp> = {
  insufficient_funds: /insufficient|funds|balance/i,
  issuer_unavailable: /issuer|bank unavailable|temporar(?:y|ily).*unavailable|service unavailable/i,
  expired_card: /expired/i,
  authentication_failed: /authentication|3ds|otp|verification/i,
  customer_cancelled: /cancel/i,
  collect_expired: /collect.*expir|expir.*collect/i,
  checkout_abandoned: /abandon/i,
};

export function assessDiagnosisEvidence(input: DiagnosisInput, diagnosis: ModelDiagnosis): DiagnosisEvidence {
  const baseline = deterministicDiagnosis(input);
  const signal = input.failureSignal.trim();
  const pattern = strongPatterns[diagnosis.causeCode];
  const directMatch = Boolean(pattern?.test(signal));
  const modelAgreement = baseline.causeCode === diagnosis.causeCode;
  const specificity: DiagnosisEvidence["signalSpecificity"] = directMatch
    ? "strong"
    : modelAgreement && baseline.causeCode !== "unknown"
      ? "moderate"
      : "weak";

  const confidenceCeiling = specificity === "strong" && modelAgreement ? 98
    : specificity === "strong" ? 88
      : specificity === "moderate" ? 82
        : 60;
  const calibratedConfidence = Math.min(diagnosis.confidence, confidenceCeiling);

  let decisionScore = calibratedConfidence;
  // M08.1: disagreement between the model and the independent deterministic
  // classifier must always be enough, by itself, to force conservative
  // routing (see the decisionScore < 60 gate in diagnosis-service.ts) --
  // regardless of how the evidence ceiling happened to be tuned. A flat
  // subtraction alone could leave a "strong signal, wrong cause" diagnosis
  // (ceiling 88, minus 18 = 70) still clearing that threshold, which would
  // let two actively conflicting evidence sources produce an automated
  // recommendation. The hard cap closes that regardless of future ceiling
  // tuning.
  if (!modelAgreement) decisionScore = Math.min(decisionScore - 18, 55);
  if (diagnosis.causeCode === "unknown") decisionScore = Math.min(decisionScore, 45);
  if (input.priorAttempts >= 2) decisionScore -= 8;
  decisionScore = Math.max(0, Math.min(100, Math.round(decisionScore)));

  const reasons = [
    `Failure signal specificity: ${specificity}.`,
    modelAgreement
      ? `AI cause agrees with deterministic evidence (${baseline.causeCode}).`
      : `AI cause disagrees with deterministic evidence (${baseline.causeCode}); confidence was constrained.`,
    diagnosis.confidence > calibratedConfidence
      ? `Reported confidence ${diagnosis.confidence}% was capped at ${calibratedConfidence}% by evidence calibration.`
      : `Reported confidence ${diagnosis.confidence}% is within the evidence ceiling.`,
  ];
  if (input.priorAttempts >= 2) reasons.push("Repeated prior attempts reduce decision quality and favor escalation.");

  return { signalSpecificity: specificity, deterministicCause: baseline.causeCode, modelAgreement, confidenceCeiling, calibratedConfidence, decisionScore, reasons };
}
