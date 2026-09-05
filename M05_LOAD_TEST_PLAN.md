# M05 Load-Test Plan

Run only against an isolated HTTPS staging deployment with disposable data. Do not target production and do not use a route that creates a provider action.

## Harness

The default target is the read-only `/api/persistence/status` endpoint.

```bash
RECOVERAI_LOAD_TEST_URL=https://staging.example.test \
RECOVERAI_LOAD_TEST_CONFIRM=staging \
RECOVERAI_LOAD_TEST_REQUESTS=200 \
RECOVERAI_LOAD_TEST_CONCURRENCY=10 \
npm run test:load
```

For an authenticated read route, set `RECOVERAI_LOAD_TEST_PATH=/api/recovery-cases` and provide a staging-only Cookie header through `RECOVERAI_LOAD_TEST_COOKIE`. The script never prints the cookie. Use a dedicated low-privilege test user and destroy/revoke the session afterward.

## Bounded controls

- Requests: 10–2,000
- Concurrency: 1–50
- Safe GET requests only
- HTTPS required except for localhost; non-local runs require the exact `staging` confirmation
- Output: status counts, error rate, p50, p95, p99, and max latency

## Initial acceptance targets

- 0 authentication/authorization bypasses
- 0 cross-tenant rows
- Less than 1% unexpected 5xx responses
- p95 below 1,000 ms for persistence status and below 1,500 ms for a 200-row tenant case read
- Stable database connection/API utilization with no advisor warnings caused by missing tenant indexes

These are staging targets, not a production SLO. Record deployment region, database tier, dataset size, request count, concurrency, and results with the review. Then test concurrent idempotency separately with a purpose-built disposable case; do not use the generic GET harness to claim mutation-race coverage.
