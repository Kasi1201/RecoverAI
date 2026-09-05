# M02.1 Testing — Razorpay Test Mode

## 1. Install and verify the project

From the project folder:

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
```

All five commands must finish successfully before M02 is considered complete.

The expected automated result for M02.1 is **14/14 tests passing**.

## 2. Verify Mock Mode

1. Make sure `.env.local` is absent, or leave the placeholder values from `.env.example` unchanged.
2. Run `npm run dev`.
3. Open `http://localhost:3000`.
4. Confirm the integration strip says **Mock Mode**.
5. Confirm demo recovery cases, filters, selection, metrics, and local simulation still work.
6. Confirm **Illustrative performance** is labeled **not live** and its note says the values come from synthetic demo cases.
7. Confirm unavailable sidebar destinations are visibly disabled.

Expected webhook behavior in Mock Mode: a POST to `/api/webhooks/razorpay` returns `503 integration_unavailable`. This is intentional because no signature can be trusted without a configured webhook secret.

## 3. Configure Razorpay Test Mode

1. In the Razorpay Dashboard, turn on **Test Mode**.
2. Create or copy a Test Mode Key ID and Key Secret.
3. Choose a separate, strong webhook secret.
4. Copy `.env.example` to `.env.local` and set:

```dotenv
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_strong_webhook_secret
RECOVERAI_WEBHOOK_URL=http://localhost:3000/api/webhooks/razorpay
```

5. Restart `npm run dev` after editing environment variables.
6. Confirm the integration strip says **Razorpay Test Mode**.

The app refuses `rzp_live_` keys and never exposes either secret in its status response.

## 4. Test locally with signed payloads

Keep the development server running in one terminal. In a second terminal run:

```bash
npm run test:webhook -- payment.failed
```

Expected result:

- HTTP 200 with `outcome: "case_created"`
- within five seconds, the dashboard switches from demo cases to the verified webhook case
- the case is Active with Pending risk
- the audit timeline contains the event and payment IDs
- the action button says **Awaiting M03 diagnosis** and is disabled

Then run:

```bash
npm run test:webhook -- payment.captured
```

Expected result:

- HTTP 200 with `outcome: "case_recovered"`
- the same recovery case becomes Recovered
- captured Test Mode value appears as recovered revenue
- the audit timeline records the captured event

The helper uses the same demo order ID for both events, proving order-based correlation even when payment IDs differ.

For a correlated capture with a different amount, the expected response outcome is `capture_amount_mismatch`. The case must remain open, recovered revenue must remain zero, and the case audit trail must record the expected and received paise values.

## 5. Test signature rejection

Send any JSON body without `x-razorpay-signature`, or alter a body after signing it.

Expected result: HTTP 401 with `invalid_signature`; no event or case is stored.

Automated coverage for valid, invalid, and malformed signatures runs under `npm test`.

## 6. Test from the Razorpay Dashboard

For a deployed preview with HTTPS:

1. Add a Razorpay Test Mode webhook pointing to:
   `https://YOUR-DOMAIN/api/webhooks/razorpay`
2. Enter the exact same value used for `RAZORPAY_WEBHOOK_SECRET` on the server.
3. Subscribe to `payment.failed` and `payment.captured`.
4. Use Razorpay's Test Mode flow or webhook test facility to send events.
5. Confirm HTTP 200 in Razorpay delivery logs.
6. Confirm the integration strip event count increases and failed cases appear.
7. Redeliver the same event and confirm the response reports `duplicate: true` without creating another case.

For local Razorpay Dashboard delivery, expose the local server with a trusted HTTPS tunnel and set `RECOVERAI_WEBHOOK_URL` to that HTTPS webhook URL. Do not expose `.env.local` or place secrets in the tunnel URL.

## 7. Review-regression coverage

`npm test` includes checks that:

- displayed demo indicators are derived from the current synthetic cases;
- changing a synthetic case changes the resolved-case rate;
- matching a ₹1.01 failed/captured pair succeeds using exact 101-paise comparison;
- a correlated amount mismatch is retained in the event ledger, recorded in the case audit, and cannot close the case.

## 8. Known M02 limitation

Webhook events are process-local and reset when the server restarts. Multiple server instances do not share state. This is intentional for M02; M05 will add persistent storage, authenticated reads, audit retention, and database RLS policies.
