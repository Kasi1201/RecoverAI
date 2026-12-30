import { RecoveryCase } from "./types";
import { attributedRevenueSubunits } from "./recovery/outcome-intelligence";

export function calculateMetrics(cases: RecoveryCase[]) {
  const totalAtRisk = cases.reduce((sum, item) => sum + item.amount, 0);
  // Shares its evidence-gated sum with the M07 outcome-intelligence panel
  // (lib/recovery/outcome-intelligence.ts) so the two "recovered revenue"
  // figures shown on the dashboard can never drift apart.
  const recovered = attributedRevenueSubunits(cases) / 100;
  const active = cases.filter((item) => item.status === "active" || item.status === "monitoring").length;
  const recoveryRate = totalAtRisk === 0 ? 0 : (recovered / totalAtRisk) * 100;
  return { totalAtRisk, recovered, active, recoveryRate };
}

export function calculateDemoPerformance(cases: RecoveryCase[]) {
  if (cases.length === 0) {
    return { averageConfidence: 0, guardrailCoverage: 0, resolvedCaseRate: 0 };
  }

  const scoredCases = cases.filter((item) => item.confidence > 0);
  const averageConfidence = scoredCases.length === 0
    ? 0
    : scoredCases.reduce((sum, item) => sum + item.confidence, 0) / scoredCases.length;
  const guardrailCoverage = (cases.filter((item) => item.guardrail.trim().length > 0).length / cases.length) * 100;
  const resolvedCaseRate = (
    cases.filter((item) => item.status === "recovered" || item.status === "escalated").length
    / cases.length
  ) * 100;

  return { averageConfidence, guardrailCoverage, resolvedCaseRate };
}

export const formatINR = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
