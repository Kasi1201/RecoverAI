"use client";

import { useEffect, useMemo, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { MetricCard } from "@/components/MetricCard";
import { CaseTable } from "@/components/CaseTable";
import { DecisionPanel } from "@/components/DecisionPanel";
import { RiskDonut } from "@/components/RiskDonut";
import { IntegrationStatusPanel } from "@/components/IntegrationStatusPanel";
import { AIStatusPanel } from "@/components/AIStatusPanel";
import { ActionStatusPanel } from "@/components/ActionStatusPanel";
import { PersistenceAuthPanel } from "@/components/PersistenceAuthPanel";
import { RecoveryProofPanel } from "@/components/RecoveryProofPanel";
import { OutcomeIntelligencePanel } from "@/components/OutcomeIntelligencePanel";
import { ArrowUpIcon, CasesIcon, PulseIcon, ShieldIcon, SparkIcon } from "@/components/Icons";
import { calculateDemoPerformance, calculateMetrics, formatINR } from "@/lib/metrics";
import { AIStatus, CaseStatus, IntegrationStatus, RecoveryCase } from "@/lib/types";
import type { ActionStatus } from "@/lib/actions/types";
import type { AuthStatus, PersistenceStatus } from "@/lib/persistence/types";

const filters: Array<{ label: string; value: "all" | CaseStatus }> = [
  { label: "All", value: "all" },
  { label: "Active", value: "active" },
  { label: "Recovered", value: "recovered" },
  { label: "Monitoring", value: "monitoring" },
  { label: "Escalated", value: "escalated" },
];

const checkingStatus: IntegrationStatus = {
  provider: "razorpay",
  mode: "checking",
  label: "Checking integration",
  configured: false,
  webhookEndpoint: "/api/webhooks/razorpay",
  acceptedEvents: 0,
  storedCases: 0,
  lastEventAt: null,
  lastEventType: null,
  message: "Reading the server-side integration status.",
};

const checkingAIStatus: AIStatus = {
  provider: "openai",
  mode: "checking",
  label: "Checking diagnosis engine",
  configured: false,
  model: "gpt-5.6-luna",
  executionEnabled: false,
  message: "Reading server-side AI configuration.",
};

const checkingActionStatus: ActionStatus = {
  provider: "recoverai-actions",
  mode: "checking",
  label: "Checking action controls",
  approvalConfigured: false,
  razorpayTestConfigured: false,
  dryRunAvailable: true,
  liveExecutionBlocked: true,
  supportedOperations: ["create_payment_link", "record_manual_retry_plan"],
  message: "Reading server-side M05 action configuration.",
};

const checkingPersistence: PersistenceStatus = { provider: "supabase", mode: "checking", label: "Checking durable storage", configured: false, durable: false, rlsRequired: true, authenticationRequired: false, webhookTenantConfigured: false, message: "Reading M05 persistence configuration." };
const checkingAuth: AuthStatus = { mode: "checking", authenticated: false, user: null, selectedTenant: null, tenants: [], message: "Checking identity." };

export default function DashboardPage() {
  const [cases, setCases] = useState<RecoveryCase[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState<"all" | CaseStatus>("all");
  const [integration, setIntegration] = useState<IntegrationStatus>(checkingStatus);
  const [aiStatus, setAIStatus] = useState<AIStatus>(checkingAIStatus);
  const [actionStatus, setActionStatus] = useState<ActionStatus>(checkingActionStatus);
  const [persistence, setPersistence] = useState<PersistenceStatus>(checkingPersistence);
  const [auth, setAuth] = useState<AuthStatus>(checkingAuth);
  const [dataSource, setDataSource] = useState<"mock-fallback" | "razorpay-webhooks" | "supabase-durable">("mock-fallback");
  const [diagnosingId, setDiagnosingId] = useState<string | null>(null);
  const [diagnosisError, setDiagnosisError] = useState<string | null>(null);
  const metrics = useMemo(() => calculateMetrics(cases), [cases]);
  const demoPerformance = useMemo(() => calculateDemoPerformance(cases), [cases]);
  const selected = cases.find(c => c.id === selectedId) ?? cases[0];
  const filtered = filter === "all" ? cases : cases.filter(c => c.status === filter);

  useEffect(() => {
    let mounted = true;

    async function refreshIntegration() {
      try {
        const [statusResponse, aiStatusResponse, actionStatusResponse, persistenceResponse, authResponse] = await Promise.all([
          fetch("/api/integration/status", { cache: "no-store" }),
          fetch("/api/ai/status", { cache: "no-store" }),
          fetch("/api/action-status", { cache: "no-store" }),
          fetch("/api/persistence/status", { cache: "no-store" }),
          fetch("/api/auth/status", { cache: "no-store" }),
        ]);
        if (!statusResponse.ok || !aiStatusResponse.ok || !actionStatusResponse.ok || !persistenceResponse.ok || !authResponse.ok) throw new Error("Integration endpoint unavailable");

        const nextStatus = await statusResponse.json() as IntegrationStatus;
        const nextAIStatus = await aiStatusResponse.json() as AIStatus;
        const nextActionStatus = await actionStatusResponse.json() as ActionStatus;
        const nextPersistence = await persistenceResponse.json() as PersistenceStatus;
        const nextAuth = await authResponse.json() as AuthStatus;
        const canLoadCases = !nextPersistence.configured || Boolean(nextPersistence.durable && nextAuth.authenticated && nextAuth.selectedTenant);
        const nextCases = canLoadCases
          ? await fetch("/api/recovery-cases", { cache: "no-store" }).then(async (response) => {
              if (!response.ok) throw new Error("Cases unavailable");
              return response.json() as Promise<{ source: "mock-fallback" | "razorpay-webhooks" | "supabase-durable"; cases: RecoveryCase[] }>;
            })
          : { source: "supabase-durable" as const, cases: [] };
        if (!mounted) return;

        setIntegration(nextStatus);
        setAIStatus(nextAIStatus);
        setActionStatus(nextActionStatus);
        setPersistence(nextPersistence);
        setAuth(nextAuth);
        setDataSource(nextCases.source);
        if (Array.isArray(nextCases.cases) && nextCases.cases.length > 0) {
          setCases(nextCases.cases);
          setSelectedId((current) => nextCases.cases.some((item) => item.id === current)
            ? current
            : nextCases.cases[0].id);
        } else if (nextPersistence.configured) {
          setCases([]);
          setSelectedId("");
        }
      } catch {
        if (!mounted) return;
        setIntegration({
          ...checkingStatus,
          mode: "misconfigured",
          label: "Status unavailable",
          message: "No case data is displayed because the server status could not be verified.",
        });
        setAIStatus({ ...checkingAIStatus, mode: "misconfigured", label: "Diagnosis status unavailable", message: "Safe diagnosis status could not be read." });
        setActionStatus({ ...checkingActionStatus, mode: "misconfigured", label: "Action status unavailable", message: "M05 action status could not be read." });
        setPersistence({ ...checkingPersistence, mode: "misconfigured", label: "Persistence status unavailable", message: "M05 persistence status could not be read." });
        setCases([]);
        setSelectedId("");
      }
    }

    void refreshIntegration();
    const refreshTimer = window.setInterval(refreshIntegration, 15_000);
    return () => {
      mounted = false;
      window.clearInterval(refreshTimer);
    };
  }, []);

  async function runDiagnosis() {
    if (!selected || selected.status === "recovered" || selected.status === "escalated" || selected.diagnosis) return;
    setDiagnosingId(selected.id);
    setDiagnosisError(null);
    try {
      const response = await fetch(`/api/recovery-cases/${encodeURIComponent(selected.id)}/diagnose`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const payload = await response.json() as { ok?: boolean; case?: RecoveryCase; error?: { message?: string } };
      if (!response.ok || !payload.case) throw new Error(payload.error?.message ?? "Diagnosis could not be completed.");
      setCases((current) => current.map((item) => item.id === payload.case!.id ? payload.case! : item));
    } catch (error) {
      setDiagnosisError(error instanceof Error ? error.message : "Diagnosis could not be completed.");
    } finally {
      setDiagnosingId(null);
    }
  }

  function updateCase(updated: RecoveryCase) {
    setCases((current) => current.map((item) => item.id === updated.id ? updated : item));
  }

  return (
    <main className="app-shell">
      <div className="orb orb-one"/><div className="orb orb-two"/>
      <Sidebar mode={integration.mode} />
      <section className="content">
        <header className="topbar">
          <div><span className="eyebrow">Track 3 · AI Revenue Recovery · M08</span><h1>Revenue Recovery Command Center</h1><p>Prove recovered revenue with evidence-backed attribution: verified failure, diagnosis, human-approved action, successful capture, and durable audit proof.</p></div>
          <div className="top-actions"><div className="live-pill"><span/> {aiStatus.mode === "openai" ? "AI diagnosis ready" : "Safe fallback ready"}</div><button className="icon-button" aria-label="AI status"><SparkIcon/></button></div>
        </header>

        <IntegrationStatusPanel status={integration} dataSource={dataSource} />
        <AIStatusPanel status={aiStatus} />
        <ActionStatusPanel status={actionStatus} />
        <PersistenceAuthPanel persistence={persistence} auth={auth} />

        <OutcomeIntelligencePanel cases={cases} dataSource={dataSource} />

        <section className="metrics-grid">
          <MetricCard label="Revenue at risk" value={formatINR(metrics.totalAtRisk)} helper="Across current recovery batch" icon={<PulseIcon/>}/>
          <MetricCard label="Revenue recovered" value={formatINR(metrics.recovered)} helper="Captured after recovery actions" icon={<ArrowUpIcon/>} accent/>
          <MetricCard label="Recovery rate" value={`${metrics.recoveryRate.toFixed(1)}%`} helper="Recovered value / value at risk" icon={<ShieldIcon/>}/>
          <MetricCard label="Open cases" value={String(metrics.active)} helper="Active + monitoring cases" icon={<CasesIcon/>}/>
        </section>

        <section className="workspace-grid">
          <div className="left-column">
            <section className="insight-grid">
              <article className="glass-panel insight-card">
                <div className="section-heading"><div><span className="eyebrow">Portfolio intelligence</span><h2>Risk distribution</h2></div><span className="tiny-pill">{dataSource === "supabase-durable" ? "RLS tenant data" : dataSource === "razorpay-webhooks" ? "Verified test events" : "Demo batch"}</span></div>
                <RiskDonut cases={cases}/>
              </article>
              <article className="glass-panel insight-card agent-performance">
                <div className="section-heading"><div><span className="eyebrow">{dataSource === "mock-fallback" ? "Demo dataset indicators" : "Test-mode case indicators"}</span><h2>{dataSource === "mock-fallback" ? "Illustrative performance" : "Current case intelligence"}</h2></div><div className="health-dot demo-label"><span/> not production</div></div>
                <div className="performance-row"><div><span>Average decision confidence</span><strong>{demoPerformance.averageConfidence.toFixed(1)}%</strong></div><div className="bar"><span style={{width:`${demoPerformance.averageConfidence}%`}}/></div></div>
                <div className="performance-row"><div><span>Cases with guardrails</span><strong>{demoPerformance.guardrailCoverage.toFixed(0)}%</strong></div><div className="bar"><span style={{width:`${demoPerformance.guardrailCoverage}%`}}/></div></div>
                <div className="performance-row"><div><span>Cases resolved</span><strong>{demoPerformance.resolvedCaseRate.toFixed(1)}%</strong></div><div className="bar"><span style={{width:`${demoPerformance.resolvedCaseRate}%`}}/></div></div>
                <div className="agent-note"><SparkIcon/><p><strong>{dataSource === "mock-fallback" ? "Demo only:" : "Test Mode only:"}</strong> These values are calculated from the current case set. They are not production telemetry or guaranteed recovery claims.</p></div>
              </article>
            </section>

            <section className="glass-panel cases-card">
              <div className="section-heading cases-heading"><div><span className="eyebrow">Operational queue</span><h2>Recovery cases</h2></div><div className="filters">{filters.map(f => <button key={f.value} onClick={() => setFilter(f.value)} className={filter === f.value ? "active" : ""}>{f.label}</button>)}</div></div>
              <CaseTable cases={filtered} selectedId={selectedId} onSelect={setSelectedId}/>
              {cases.length === 0 ? <p className="empty-cases">{auth.authenticated ? "No durable cases exist in this tenant yet. Send a verified Razorpay Test Mode failure to the configured webhook." : "Sign in and select a tenant to load durable recovery cases."}</p> : null}
            </section>
          </div>
          {selected ? <div><DecisionPanel recoveryCase={selected} aiStatus={aiStatus} onDiagnose={runDiagnosis} diagnosing={diagnosingId === selected.id} diagnosisError={diagnosisError} actionStatus={actionStatus} onCaseUpdated={updateCase}/><RecoveryProofPanel recoveryCase={selected}/></div> : null}
        </section>
      </section>
    </main>
  );
}
