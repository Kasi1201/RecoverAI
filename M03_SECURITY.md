# M03 Security and Safety Review

## Secrets

- `OPENAI_API_KEY`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are read only by server modules.
- The AI status response exposes the configured model name but never the API key.
- The OpenAI provider URL is fixed in code; environment configuration cannot redirect secrets to another host.
- No real secret belongs in the ZIP or `.env.example`.

## Data minimization

The model receives only:

- internal recovery case ID
- payment-method label
- bounded failure signal
- broad amount band
- bounded prior-attempt count
- case state

It does not receive customer name, email, phone/contact, payment ID, order ID, exact amount, event IDs, or the case audit history. Requests set `store: false`.

## Untrusted-input handling

- Provider failure text is treated as data, not instructions.
- The developer instruction explicitly tells the model to ignore instructions inside case fields.
- Structured output restricts cause and action to enums and bounds all lengths, counts, numeric ranges, and nullability.
- A local validator rechecks the model payload.
- Deterministic guardrails run after validation and own the final decision.

## Financial safety

- All decisions set `executionAllowed: false`.
- All decisions set `requiresHumanApproval: true`.
- There is no action-execution endpoint.
- There is no Razorpay API client for refunds, transfers, retries, orders, or payment links.
- Customer-message text is a visibly unsent draft and is not delivered anywhere.
- Discounts and guarantees are prohibited in the model instruction and execution boundary.

## Abuse resistance

- Diagnosis case IDs have a strict format.
- The server resolves the canonical case; it does not accept a client-supplied case object.
- Diagnosis is limited per source/case, per case, and globally (5, 10, and 60 requests/minute respectively, per process).
- Unchanged diagnosis input is fingerprint-cached.
- Closed cases return HTTP 409.
- Provider requests time out after 12 seconds.
- Output length and collection sizes are bounded.

## Known pre-production gaps

- Authentication and tenant authorization are not implemented.
- Rate limits and stores are process-local.
- No durable audit log or database RLS exists yet.
- No re-authentication exists because M03 has no sensitive action endpoint.
- Model accuracy, calibration, bias, and recovery lift have not been measured on a representative production dataset.
- Production requires staged load testing with p95/p99 latency, provider errors, database connections, CPU, memory, and cost monitoring.

These gaps are acceptable only for the milestone-scoped Test Mode/demo. They block production action execution.
