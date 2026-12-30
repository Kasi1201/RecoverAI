import type { RecoveryDiagnosis } from "./recovery/types";
import type { RecoveryProof } from "./recovery/attribution";

export type CaseStatus = "recovered" | "active" | "escalated" | "monitoring";
export type RiskLevel = "critical" | "high" | "medium" | "low" | "pending";
export type IntegrationMode = "checking" | "mock" | "razorpay-test" | "misconfigured";
export type CaseSource = "mock" | "razorpay";
export type AIIntegrationMode = "checking" | "openai" | "deterministic-fallback" | "misconfigured";

export type AIStatus = {
  provider: "openai";
  mode: AIIntegrationMode;
  label: string;
  configured: boolean;
  model: string;
  executionEnabled: false;
  message: string;
};

export type IntegrationStatus = {
  provider: "razorpay";
  mode: IntegrationMode;
  label: string;
  configured: boolean;
  webhookEndpoint: string;
  acceptedEvents: number;
  storedCases: number;
  lastEventAt: string | null;
  lastEventType: string | null;
  message: string;
};

export type AuditEvent = {
  id: string;
  time: string;
  title: string;
  detail: string;
  actor: "RecoverAI" | "System" | "Human";
  state: "success" | "info" | "warning";
};

export type RecoveryCase = {
  id: string;
  customer: string;
  email: string;
  amount: number;
  amountSubunits?: number;
  currency: "INR";
  paymentMethod: string;
  failureReason: string;
  status: CaseStatus;
  risk: RiskLevel;
  riskScore: number;
  confidence: number;
  strategy: string;
  nextAction: string;
  attempts: number;
  maxAttempts: number;
  recoveredAmount: number;
  createdAt: string;
  failureOccurredAt?: string;
  lastUpdated: string;
  explanation: string;
  guardrail: string;
  audit: AuditEvent[];
  source?: CaseSource;
  providerPaymentId?: string;
  providerOrderId?: string | null;
  providerEventIds?: string[];
  diagnosis?: RecoveryDiagnosis;
  recoveryProof?: RecoveryProof;
};
