# RecoverAI M05 — Start Here

This package is the independently reviewed M02.1–M04 lineage plus M05 durable multi-tenant Auth, PostgreSQL RLS, transactional idempotency, and audit.

## Review order

1. `PROJECT_STATUS.md`
2. `ARCHITECTURE.md`
3. `M05_SECURITY.md`
4. `M05_TESTING.md`
5. `M05_LOAD_TEST_PLAN.md`
6. `COWORK_PROMPT.md`
7. Prior milestone security/testing documents for regression lineage

## Local source verification

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
```

Expect 109/109 tests, clean type-check, zero lint warnings, and a passing production build.

Then use a disposable Supabase project to apply the migration and run the two-user/two-tenant RLS matrix. Those environment checks and the bounded staging load test have not been run in the packaging environment and remain deployment gates.

Use `COWORK_PROMPT.md` for Claude’s independent review. Send the complete reviewed ZIP back before starting M06.
