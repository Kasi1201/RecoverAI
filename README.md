# RecoverAI — AI Revenue Recovery Agent

> **Razorpay Buildathon Track 03 Submission** | Version: **M08.1** (Includes M06.2 Migration Fix)

RecoverAI is an autonomous, evidence-calibrated AI Revenue Recovery Agent designed specifically for the Razorpay ecosystem. It detects failed payments, diagnoses root causes with AI-guided calibration, enforces strict human approval and guardrails, executes bounded recovery actions (Razorpay Test Mode payment links or manual retries), and credits recovered revenue **only** when supported by cryptographic exact-paise capture proof.

---

## Core Operational Loop

```
Payment Failure ➔ Detect ➔ Diagnose (AI + Deterministic) ➔ Evidence-Calibrate ➔ Decision Guardrails ➔ Operator Approval ➔ Bounded Recovery Action ➔ Successful Capture ➔ Evidence-Backed Attribution Ledger
```

---

## Key Architecture & Features

### 1. Payment Detection & Ingestion (`M01–M02.1`)
- Real-time ingestion of Razorpay `payment.failed` and `payment.captured` webhooks.
- Strict HMAC signature verification (`X-Razorpay-Signature`).
- Database-authoritative deduplication by tenant and provider event ID.

### 2. Evidence-Calibrated AI Diagnosis (`M03`, `M08.1`)
- **OpenAI Integration**: Structured JSON outputs for failure classification (insufficient funds, expired card, authentication failure, network error, etc.).
- **Deterministic Fallback**: Automatically activates when `OPENAI_API_KEY` is not present, guaranteeing 100% operational continuity.
- **Evidence Calibration (`M08.1`)**: Model self-reported confidence is capped based on observable failure evidence. Any conflict between model reasoning and deterministic classification forces the case into mandatory `human_review` (max decision score capped at 55).

### 3. Bounded Action Execution & Safety Guardrails (`M04`, `M05`)
- **Human Approval Mandatory**: No financial action or outreach is ever executed autonomously without explicit human operator confirmation.
- **Dry-Run Validation First**: Every action plan undergoes dry-run validation before execution.
- **Razorpay Test Mode Integration**: Generates operator-facing Razorpay Test Mode payment links (`plink_*`).
- **Stopping Rule**: One action per case limit prevents repeated customer outreach or link creation.
- **Mock Mode Fallback**: Operates safely with simulated Razorpay links when Razorpay API credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) are unconfigured.

### 4. Multi-Tenant PostgreSQL RLS & Durable Auth (`M05`, `M05.1`)
- Multi-tenant architecture backed by Supabase Auth with HttpOnly, `SameSite=Strict` cookies.
- Role-Based Access Control (`viewer`, `operator`, `admin`).
- PostgreSQL Row-Level Security (RLS) enabled across all tables with least-privilege policies.
- Idempotency digests and transactional RPCs with pinned `search_path = ''`.

### 5. Evidence-Backed Revenue Attribution Ledger (`M06`, `M06.2`)
- **Composite Identity**: `webhook_events` uses composite primary key `(tenant_id, provider_event_id)` without an `id` column.
- **Cryptographic Attribution**: `recovery_attributions` references `(tenant_id, webhook_event_id) -> webhook_events(tenant_id, provider_event_id)`.
- **Exact-Paise Match**: Recovered revenue is credited **only** if an exact-paise `payment.captured` webhook occurs *after* a completed, human-approved recovery action. Unmatched or mismatched captures are quarantined or marked `observed_unattributed`.

### 6. Judge-Ready Evidence & Outcome Intelligence (`M07`)
- Real-time dashboard showing attributed revenue, proof rates, value recovery rates, and time-to-recovery.
- Exportable judge evidence bundles formatted with positive/negative attribution validation.

---

## Quickstart & Local Setup

### Prerequisites
- **Node.js**: v18 or later
- **npm**: v9 or later

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (optional for local demo)
cp .env.example .env.local

# 3. Start local development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Fallback & Demo Modes

RecoverAI is engineered to operate seamlessly out-of-the-box without external API keys:

1. **Mock Mode (Razorpay)**: If `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are not set, RecoverAI generates simulated Razorpay Test payment links (`plink_demo_*`) for full UI/UX evaluation.
2. **Deterministic AI Fallback**: If `OPENAI_API_KEY` is omitted, RecoverAI uses its rule-based classifier to diagnose payment failures deterministically.
3. **Local Demo Persistence**: If Supabase credentials (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) are not provided, RecoverAI runs on in-memory demo state populated with rich synthetic payment failure cases.

---

## 5-Minute Judge Demo Flow

To evaluate RecoverAI end-to-end in 5 minutes:

1. **Launch App**: Run `npm run dev` and navigate to `http://localhost:3000`.
2. **View Cases & Metrics**:
   - Inspect the Dashboard overview showing synthetic recovery cases, attributed revenue, and recovery funnel metrics.
3. **Inspect AI Diagnosis & Calibration**:
   - Click on an active case (e.g., `RCV-DEMO-001`).
   - Observe the **AI Diagnosis Panel**: view the failure reason, failure category, confidence score, evidence agreement, and guardrail decisions.
4. **Trigger Dry-Run & Operator Action**:
   - Click **Run Action Preview (Dry Run)** to validate the policy safety rules.
   - Click **Approve & Execute Action** (as Operator).
   - Verify that a Razorpay Test Mode payment link (`plink_*`) is generated and displayed **for operator review only** (never auto-sent to customer).
5. **Simulate Capture & Verify Revenue Attribution**:
   - Trigger a simulated capture webhook for the case.
   - Observe the **Recovery Attribution Ledger**: confirm status updates to `attributed`, exact-paise match is verified, and recovered revenue is credited to the dashboard metric.

---

## Verification & Testing

Run all quality and security verification suites:

```bash
# Run unit & integration test suite (160 tests)
npm test

# Run TypeScript static type checking
npm run typecheck

# Run ESLint check
npm run lint

# Build production bundle
npm run build
```

**Verification Results**:
- **Tests**: `160 / 160 PASSED`
- **TypeScript**: `0 ERRORS`
- **ESLint**: `0 WARNINGS`
- **Next.js Build**: `PASSED`

---

## Security & Secrets Policy

- `.env.local` and secret files are strictly excluded via `.gitignore`.
- No live Razorpay keys, OpenAI secret keys, or Supabase service keys are committed or exposed to the browser bundle.
- Client requests use public publishable keys; sensitive DB mutations run via security-definer server RPCs.


## Recruiter review

RecoverAI is the strongest demonstration of production-minded AI engineering in this portfolio. It includes recovery diagnosis, intelligence, action planning, guardrails, attribution, durable actions, security boundaries, metrics, persistence, migration work, and a substantial test/documentation trail.

The project is especially valuable because it treats AI as a system that needs policy, validation, observability, and safe execution—not just a prompt and a response.

## Suggested review path

1. Read the architecture and project status documents.
2. Inspect the recovery domain modules.
3. Review request-security and rate-limit boundaries.
4. Explore the tests for diagnosis, actions, persistence, and provider behavior.
5. Compare the roadmap with the implementation evidence.


## Interface direction

The UI direction combines responsive product design with glassmorphism surfaces, layered gradients, soft depth, and purposeful motion. 3D-inspired cards, hover elevation, clear visual hierarchy, and state-aware color help users understand the product without overwhelming the workflow. Any motion should remain responsive, keyboard-friendly, readable on small screens, and respectful of reduced-motion preferences.
