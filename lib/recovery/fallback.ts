import { DiagnosisCauseCode, DiagnosisInput, ModelDiagnosis } from "./types";

function inferCause(signal: string): DiagnosisCauseCode {
  const value = signal.toLowerCase();
  if (value.includes("insufficient") || value.includes("funds")) return "insufficient_funds";
  if (value.includes("issuer") || value.includes("bank unavailable")) return "issuer_unavailable";
  if (value.includes("expired")) return "expired_card";
  if (value.includes("authentication") || value.includes("3ds") || value.includes("otp")) return "authentication_failed";
  if (value.includes("cancel")) return "customer_cancelled";
  if (value.includes("collect") && value.includes("expir")) return "collect_expired";
  if (value.includes("abandon")) return "checkout_abandoned";
  return "unknown";
}

export function deterministicDiagnosis(input: DiagnosisInput): ModelDiagnosis {
  const causeCode = inferCause(input.failureSignal);
  const byCause: Record<DiagnosisCauseCode, Omit<ModelDiagnosis, "causeCode">> = {
    insufficient_funds: {
      causeSummary: "The payment most likely failed because the available balance was insufficient at authorization time.",
      confidence: 92,
      recommendedAction: "fresh_payment_link",
      actionRationale: "Avoid an immediate repeat charge and offer a fresh customer-initiated payment path after a cooldown.",
      retryDelayMinutes: 240,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["No immediate retry after an insufficient-funds signal.", "Stop after one customer-initiated recovery opportunity."],
      customerMessageDraft: "Your payment did not complete. When convenient, you can use a fresh secure payment link to try again.",
    },
    issuer_unavailable: {
      causeSummary: "The failure appears transient and originated from issuer or bank availability.",
      confidence: 88,
      recommendedAction: "delayed_retry",
      actionRationale: "One delayed retry can avoid unnecessary customer friction while allowing the issuer to recover.",
      retryDelayMinutes: 60,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["Wait for an issuer cooldown before retrying.", "Permit no more than one automated retry recommendation."],
      customerMessageDraft: null,
    },
    expired_card: {
      causeSummary: "The stored card is expired and cannot succeed through another charge attempt.",
      confidence: 98,
      recommendedAction: "alternate_payment_method",
      actionRationale: "A fresh payment method is required; repeating the expired instrument would be futile.",
      retryDelayMinutes: null,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["Never retry an expired instrument.", "Require a customer-selected alternate payment method."],
      customerMessageDraft: "Your saved card appears to be expired. Please choose another secure payment method to complete the payment.",
    },
    authentication_failed: {
      causeSummary: "Customer authentication did not complete, likely during OTP or 3DS verification.",
      confidence: 87,
      recommendedAction: "alternate_payment_method",
      actionRationale: "Offer a fresh customer-initiated checkout with another method instead of looping authentication attempts.",
      retryDelayMinutes: 30,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["Do not create repeated authentication loops.", "Require fresh customer action."],
      customerMessageDraft: "The payment verification did not complete. You may retry securely or select another payment method.",
    },
    customer_cancelled: {
      causeSummary: "The customer cancelled during authorization, which is an intent-sensitive signal rather than a technical retry signal.",
      confidence: 91,
      recommendedAction: "fresh_payment_link",
      actionRationale: "Use a low-pressure, delayed option and avoid charging again without fresh customer intent.",
      retryDelayMinutes: 240,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["No automatic retry after customer cancellation.", "Allow at most one low-pressure reminder draft."],
      customerMessageDraft: "Your payment was not completed. If you still wish to continue, you can return using a fresh secure payment link.",
    },
    collect_expired: {
      causeSummary: "The UPI collect request expired before customer authorization completed.",
      confidence: 94,
      recommendedAction: "fresh_payment_link",
      actionRationale: "A new customer-initiated UPI or checkout link is lower friction than replaying an expired collect request.",
      retryDelayMinutes: 15,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["Do not reuse an expired collect request.", "Stop immediately after a successful capture."],
      customerMessageDraft: "The earlier payment request expired. You can use a fresh secure link whenever you are ready.",
    },
    checkout_abandoned: {
      causeSummary: "The customer reached checkout but left before completing a payment authorization.",
      confidence: 82,
      recommendedAction: "fresh_payment_link",
      actionRationale: "One contextual reminder after a cooldown can restore the checkout without repeated outreach.",
      retryDelayMinutes: 60,
      suggestedMaxAttempts: 1,
      guardrailReasons: ["Limit outreach to one reminder draft.", "Suppress all follow-up after opt-out or payment success."],
      customerMessageDraft: "Your checkout is still available. If you want to continue, use this secure link to complete payment.",
    },
    unknown: {
      causeSummary: "The available failure signal is not specific enough for a safe automated recovery recommendation.",
      confidence: 45,
      recommendedAction: "human_review",
      actionRationale: "Low-confidence or unknown failures require human review before any recovery path is selected.",
      retryDelayMinutes: null,
      suggestedMaxAttempts: 0,
      guardrailReasons: ["Do not act on an unknown failure classification.", "Escalate low-confidence cases to a human."],
      customerMessageDraft: null,
    },
  };

  return { causeCode, ...byCause[causeCode] };
}

