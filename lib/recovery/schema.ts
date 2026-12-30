import {
  diagnosisCauseCodes,
  ModelDiagnosis,
  recoveryActions,
} from "./types";

export const diagnosisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    causeCode: { type: "string", enum: diagnosisCauseCodes },
    causeSummary: { type: "string", minLength: 1, maxLength: 240 },
    confidence: { type: "integer", minimum: 0, maximum: 100 },
    recommendedAction: { type: "string", enum: recoveryActions },
    actionRationale: { type: "string", minLength: 1, maxLength: 500 },
    retryDelayMinutes: {
      anyOf: [
        { type: "integer", minimum: 0, maximum: 1_440 },
        { type: "null" },
      ],
    },
    suggestedMaxAttempts: { type: "integer", minimum: 0, maximum: 3 },
    guardrailReasons: {
      type: "array",
      minItems: 1,
      maxItems: 5,
      items: { type: "string", minLength: 1, maxLength: 200 },
    },
    customerMessageDraft: {
      anyOf: [
        { type: "string", minLength: 1, maxLength: 400 },
        { type: "null" },
      ],
    },
  },
  required: [
    "causeCode",
    "causeSummary",
    "confidence",
    "recommendedAction",
    "actionRationale",
    "retryDelayMinutes",
    "suggestedMaxAttempts",
    "guardrailReasons",
    "customerMessageDraft",
  ],
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, maximum: number) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maximum;
}

export function validateModelDiagnosis(value: unknown): ModelDiagnosis {
  if (!isRecord(value)) throw new Error("AI diagnosis is not an object.");
  const allowedKeys = new Set([
    "causeCode",
    "causeSummary",
    "confidence",
    "recommendedAction",
    "actionRationale",
    "retryDelayMinutes",
    "suggestedMaxAttempts",
    "guardrailReasons",
    "customerMessageDraft",
  ]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) throw new Error("AI diagnosis contains unknown properties.");
  if (!diagnosisCauseCodes.includes(value.causeCode as never)) throw new Error("AI diagnosis has an invalid cause code.");
  if (!boundedString(value.causeSummary, 240)) throw new Error("AI diagnosis has an invalid cause summary.");
  if (!Number.isInteger(value.confidence) || Number(value.confidence) < 0 || Number(value.confidence) > 100) {
    throw new Error("AI diagnosis has an invalid confidence value.");
  }
  if (!recoveryActions.includes(value.recommendedAction as never)) throw new Error("AI diagnosis has an invalid action.");
  if (!boundedString(value.actionRationale, 500)) throw new Error("AI diagnosis has an invalid rationale.");
  if (value.retryDelayMinutes !== null && (
    !Number.isInteger(value.retryDelayMinutes)
    || Number(value.retryDelayMinutes) < 0
    || Number(value.retryDelayMinutes) > 1_440
  )) throw new Error("AI diagnosis has an invalid retry delay.");
  if (!Number.isInteger(value.suggestedMaxAttempts) || Number(value.suggestedMaxAttempts) < 0 || Number(value.suggestedMaxAttempts) > 3) {
    throw new Error("AI diagnosis has an invalid maximum-attempt value.");
  }
  if (!Array.isArray(value.guardrailReasons) || value.guardrailReasons.length < 1 || value.guardrailReasons.length > 5
    || value.guardrailReasons.some((item) => !boundedString(item, 200))) {
    throw new Error("AI diagnosis has invalid guardrail reasons.");
  }
  if (value.customerMessageDraft !== null && !boundedString(value.customerMessageDraft, 400)) {
    throw new Error("AI diagnosis has an invalid message draft.");
  }

  return {
    causeCode: value.causeCode as ModelDiagnosis["causeCode"],
    causeSummary: String(value.causeSummary).trim(),
    confidence: Number(value.confidence),
    recommendedAction: value.recommendedAction as ModelDiagnosis["recommendedAction"],
    actionRationale: String(value.actionRationale).trim(),
    retryDelayMinutes: value.retryDelayMinutes === null ? null : Number(value.retryDelayMinutes),
    suggestedMaxAttempts: Number(value.suggestedMaxAttempts),
    guardrailReasons: (value.guardrailReasons as string[]).map((item) => item.trim()),
    customerMessageDraft: value.customerMessageDraft === null ? null : String(value.customerMessageDraft).trim(),
  };
}
