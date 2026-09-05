# M03 Testing — Diagnosis and Guardrails

## 1. Install and verify

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
```

Expected automated result: 27/27 tests passing.

## 2. Safe fallback mode

Leave `OPENAI_API_KEY=replace_me`, start the app, and confirm:

- the AI strip says **Safe diagnosis fallback**;
- execution says **OFF · approval required**;
- selecting an Active or Monitoring case enables **Run safe AI diagnosis**;
- diagnosis returns cause, risk, confidence, proposal, final policy, guardrail status, and two new audit events;
- any message content is labeled **Unsent message draft** and **never sent by M03**;
- repeating or refreshing the unchanged case uses its cached diagnosis;
- Recovered and Escalated cases cannot be diagnosed again.

## 3. Structured OpenAI mode

Set a server-side API key and restart:

```dotenv
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-5.6-luna
```

Confirm the AI strip says **Structured AI ready** and names the configured model. Run one diagnosis and confirm its Engine field shows the model instead of Safe fallback.

The browser must never receive the API key. The status endpoint may return only provider, mode, label, configured state, model name, execution state, and a safe message.

## 4. Provider failure behavior

If the OpenAI request fails, times out, refuses, returns malformed JSON, or violates the contract, diagnosis must still complete through **deterministic-fallback**. It must not return an unguarded provider answer.

Automated tests cover the HTTP-error fallback and invalid contract. The same catch boundary covers timeout, refusal, and malformed JSON.

## 5. Guardrail cases

Verify the policy layer independently of model output:

| Condition | Required final behavior |
| --- | --- |
| Confidence below 65 or unknown cause | Human review, zero attempts |
| Amount at or above ₹25,000 | Human review, zero attempts |
| Expired card | Alternate method, never retry |
| Authentication failure | Fresh customer action, at least 30-minute cooldown, max one attempt |
| Insufficient funds | Customer-initiated link, at least 240-minute cooldown, max one attempt |
| Customer cancellation | Customer-initiated link, at least 240-minute cooldown, max one attempt |
| Issuer unavailable | One delayed retry recommendation, at least 30-minute cooldown |
| Expired collect request | Fresh link, at least 15-minute cooldown, max one attempt |
| Abandoned checkout | Fresh link, at least 60-minute cooldown, max one attempt |
| Recovered or escalated case | Reject diagnosis and permit no action |

Every result must require human approval and keep execution disabled.

## 6. Razorpay end-to-end path

Follow `M02_TESTING.md` to configure Test Mode, then:

1. Send a signed `payment.failed` event.
2. Run diagnosis for the new case.
3. Confirm the diagnosis and guardrail audit entries.
4. Send the correlated `payment.captured` event.
5. Confirm the case becomes Recovered, the diagnosis remains attached, recovered revenue is correct, and no further recommendation can run.
6. Send an invalid signature and confirm HTTP 401 with no new event or case.

## 7. Client-secret scan

After building, search `.next/static` for:

- `OPENAI_API_KEY`
- the test API key value used during verification
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

There must be no matches.

