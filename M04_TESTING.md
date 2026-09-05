# M04 Testing — Human-Approved Test Mode Actions

## 1. Install and verify

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
```

Expected result: 69/69 tests, clean TypeScript, zero lint warnings, and a successful Next.js production build.

## 2. Dry-run-only fallback

Run without `.env.local`:

1. Confirm Razorpay shows Mock Mode, AI shows deterministic fallback, and M04 says **Dry-run-only actions**.
2. Diagnose an Active or Monitoring mock case.
3. Preview its action. Confirm the server chooses the operation and amount.
4. Type the exact case ID and run the dry run.
5. Confirm the UI states that no Razorpay request, charge, retry, or customer message occurred.
6. Confirm actual execution remains disabled because re-authentication/Test credentials are absent.

## 3. Configure the approval gate and Test Mode

Use only Razorpay Test Mode values and independent random M04 secrets:

```dotenv
RAZORPAY_KEY_ID=rzp_test_your_key
RAZORPAY_KEY_SECRET=your_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_test_webhook_secret
RECOVERAI_ADMIN_APPROVAL_SECRET=a_random_value_of_at_least_16_chars
RECOVERAI_SESSION_SECRET=an_independent_random_value_of_at_least_32_chars
```

Restart the app. Confirm M04 says **Human-approved Test Mode ready**. An `rzp_live_` key must instead produce a misconfigured status and block execution.

## 4. Payment-link flow

Use an open diagnosed case whose final M03 policy is `fresh_payment_link` or `alternate_payment_method`:

1. Preview the plan.
2. Verify amount is exact and controls say no notification, no partial payment, no reminders, and no automatic charge.
3. Type the exact case ID.
4. Complete the dry run.
5. Re-authenticate with the approval secret.
6. Create one Test payment link.
7. Confirm the result says **not sent** and the audit contains only the safe provider link ID, amount, and no-outreach statement.
8. Repeat with a new idempotency key and confirm the one-action stopping rule returns HTTP 409.

Inspect the Razorpay Test dashboard and confirm the request is a Standard Payment Link, has the expected integer-paise amount, and has notifications/reminders/partial payment disabled. RecoverAI must not send the link to the customer.

## 5. Delayed-retry flow

Use an issuer-unavailable diagnosis whose final action is `delayed_retry`:

1. Preview and dry-run the plan.
2. Re-authenticate.
3. Execute the manual record.
4. Confirm no payment-link or payment API call occurs.
5. Confirm the result is `manual_retry_recorded`, with no provider object and an audit statement that no retry or charge occurred.

## 6. Required negative cases

| Test | Expected behavior |
| --- | --- |
| Missing diagnosis | Preview is ineligible |
| `human_review` or `no_action` | No executable operation |
| Recovered or escalated case | HTTP 409 / ineligible |
| Wrong typed case ID | HTTP 400 |
| Missing/cross-site Origin | HTTP 403 |
| Non-JSON, malformed, oversized, or extra-key body | HTTP 400/413 |
| Actual execution before dry run | HTTP 409 `dry_run_required` |
| Missing, expired, tampered, or wrong-case approval token | HTTP 401 |
| Same idempotency key, same request | Cached original result |
| Same idempotency key, different request | HTTP 409 |
| Second committed action for case | HTTP 409 stopping rule |
| Razorpay provider failure | Safe 502; no provider body leakage; reservation released |
| Provider response wrong amount/reference/status | Reject and do not commit |
| Razorpay live key | Configuration blocked |

## 7. Client-secret scan

After the final build, search `.next/static` and the ZIP file list/content for:

- the actual Razorpay key secret and webhook secret used for testing
- the actual M04 approval and session secrets
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `RECOVERAI_ADMIN_APPROVAL_SECRET`
- `RECOVERAI_SESSION_SECRET`

No actual secret value may occur in any client chunk or package. Environment variable names may appear only in server source/docs and `.env.example`.

## 8. Review boundary

Do not interpret a successful Test Mode payment link as permission for live financial action. M04 contains no customer delivery and no production identity/tenant controls. Send the complete ZIP for independent source review before M05.
