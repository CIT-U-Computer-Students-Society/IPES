---
status: implemented
author: Rafael
created: "2026-12-15"
reviewed: "2026-12-18"
reviewed_branch: dev
reviewed_commit: "cb08b91723ac"
summary: "Portfolio types and test fixtures match the API and component contracts. PR validation runs the frontend typecheck over application code and tests."
evidence:
  - "4b4ea45"
  - frontend/src/hooks/usePortfolio.ts
  - frontend/package.json
  - .github/workflows/pr-validate.yml
remaining: []
---

# Restore frontend TypeScript checks

## Goal / Executive Summary

Resolve the 24 pre-existing diagnostics reported by TypeScript `6.0.3` across **nine test files** at commit `9b0cc63` (zero errors exist in production application code). All 24 errors predate the spinner work and have no runtime impact because Vite `8.3.5` builds and Vitest `5.1.0` runs tests without running `tsc`. Clean up the test/type baseline in a dedicated, low-risk PR and add an explicit `typecheck` step to pull request validation so test and hook types cannot silently drift again.

| Diagnostic | Count | Resolution |
| --- | ---: | --- |
| `TS2322` | 12 | Remove obsolete `defaultTheme` prop on `<ThemeProvider>` |
| `TS2353` | 7 | Add `organization_id` to the `Accomplishment` read model to match Django list/detail responses |
| `TS2741` | 3 | Supply `position_rank` on mock `Membership` records |
| `TS2556` | 1 | Forward typed `Parameters<typeof useRecentAuditLogs>` arguments in the audit hook spy |
| `TS2740` | 1 | Complete the `EvaluationForm` draft fixture in the reducer test |

## Critical Items

> [!IMPORTANT]
> Keep the existing compiler settings in [tsconfig.app.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/tsconfig.app.json) and test inclusion intact. Preserve organization scoping and server ownership of `organization_id`. Avoid type assertions, `@ts-expect-error`, or making fields optional solely to appease fixtures.

> [!WARNING]
> The new CI step will fail PRs with application or test type errors. Land it together with the fixes in this PR and confirm a clean CI run before merging.

## Proposed Changes

### 1. Reconcile portfolio read and mutation types with the API

#### [MODIFY] [usePortfolio.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/usePortfolio.ts)

Compare the frontend types against [serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/serializers.py) and [accomplishments.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/views/accomplishments.py):
- `AccomplishmentSerializer` (detail/verify) and `AccomplishmentListSerializer` (list/my/pending/by_type) return numeric `organization_id`. Add `organization_id: number` to the `Accomplishment` read interface.
- `AccomplishmentCreateSerializer` returns `['id', 'title', 'description', 'type', 'date_completed', 'proof_link']` (no `organization_id`), and `AccomplishmentUpdateSerializer` returns `['title', 'description', 'type', 'date_completed', 'proof_link']` (no `id` or `organization_id`). Type `useCreateAccomplishment` and `useUpdateAccomplishment` return payloads accordingly instead of falsely claiming a full `Accomplishment`.
- Keep `AccomplishmentCreate` and update request inputs unchanged, and verify all consumers compile cleanly.

### 2. Repair the nine affected test files

Use the children-only `<ThemeProvider>` API in [theme-provider.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/theme-provider.tsx). Preserve each test's assertions; line numbers below reflect commit `9b0cc63`.

#### [MODIFY] [accomplishment-review-notes-reset.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/accomplishment-review-notes-reset.test.tsx)

Remove `defaultTheme` at line 86. Confirm the `organization_id` fields at lines 52 and 64 type-check cleanly against the updated `Accomplishment` read model.

#### [MODIFY] [accomplishment-verification-comments.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/accomplishment-verification-comments.test.tsx)

Remove `defaultTheme` at lines 90, 130, and 180. Retain `organization_id` at lines 77, 118, and 156.

#### [MODIFY] [portfolio-error-state.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/portfolio-error-state.test.tsx)

Remove `defaultTheme` at lines 114, 140, 157, 193, 215, and 232. Retain `organization_id` in the fixture at line 86.

#### [MODIFY] [evaluations-queue.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/evaluations-queue.test.tsx)

Remove `defaultTheme` at line 46 while preserving the queue and router providers.

#### [MODIFY] [settings-email-precedence.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/settings-email-precedence.test.tsx)

Remove `defaultTheme` at line 48 while keeping the email precedence assertions intact.

#### [MODIFY] [state-machine-hardening.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/state-machine-hardening.test.tsx)

Confirm `organization_id` at line 168 passes once `Accomplishment` includes it; leave the fixture unchanged if the interface update clears the diagnostic.

#### [MODIFY] [admin-users.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-users.test.tsx)

Supply `position_rank` in the three mock `Membership` records at lines 86, 150, and 161 (locate by membership ID `102`/`103` if concurrent branch edits shift line numbers). Use realistic ranks matching `resolveOrgPrimaryMembership` in [useUsers.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useUsers.ts) so the intended primary membership still wins.

#### [MODIFY] [admin-dashboard.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-dashboard.test.tsx)

At line 10, type the forwarding wrapper and spy with `Parameters<typeof useRecentAuditLogs>` from [useAudit.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useAudit.ts) so organization ID and limit arguments forward cleanly.

#### [MODIFY] [state-machine-reducers.test.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/state-machine-reducers.test.ts)

Complete the draft `EvaluationForm` fixture at line 65 with `description`, `start_date`, `end_date`, `created_by`, `created_at`, and `updated_at` using deterministic values, validated against [types.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/evaluations/types.ts).

### 3. Prevent recurrence in CI

#### [MODIFY] [package.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/package.json)

Add `"typecheck": "tsc --noEmit -p tsconfig.app.json"` alongside the existing `"test:e2e:types"` script.

#### [MODIFY] [pr-validate.yml](file:///D:/_src/PyCharm%20Projects/IPES/IPES/.github/workflows/pr-validate.yml)

Add a `Typecheck frontend` step running `npm run typecheck` in the `validate-node` job after `npm ci` and before `npm run build`. Keep existing lint, coverage, and harness steps unchanged.

## Verification Plan

### Automated Tests

1. From `frontend/`, confirm the baseline count before editing and zero errors afterward:
   ```powershell
   npx --no-install tsc --noEmit -p tsconfig.app.json
   ```
2. From `frontend/`, run the full frontend verification suite:
   ```powershell
   npm run typecheck
   npm run lint
   npm run test -- --run
   npm run build
   ```
   Require zero TypeScript errors and all existing tests passing without weakened assertions.
3. No backend or runtime JS files change in this plan; run the backend test suite (`python manage.py test` against the isolated PostgreSQL test service) only as part of the standard pre-PR check required by `AGENTS.md`.

### Manual Verification

- Locally introduce a temporary invalid type assignment in a test or hook file, confirm `npm run typecheck` fails with a non-zero exit code, then revert it and rerun.
- On the opened PR, verify that the new `Typecheck frontend` step appears and passes before `Build frontend` in the `PR Validation` workflow.
