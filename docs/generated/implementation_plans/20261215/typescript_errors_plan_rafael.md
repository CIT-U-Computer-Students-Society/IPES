# Restore frontend TypeScript checks

## Goal / Executive Summary

Resolve the 24 diagnostics reported by TypeScript 6.0.3 across ten test files at commit `9b0cc63`. The same errors predate the spinner. Vite 8.3.5 builds and Vitest 5.1.0 runs the tests without checking every assignment. Add a separate compiler check to pull request validation once the baseline is clean.

| Diagnostic | Count | Resolution |
| --- | ---: | --- |
| TS2322 | 12 | Remove obsolete theme props |
| TS2353 | 7 | Match the organization field in portfolio responses |
| TS2741 | 3 | Supply realistic membership ranks |
| TS2556 | 1 | Forward the typed audit hook arguments |
| TS2740 | 1 | Complete the draft form fixture |

## Critical Items

> [!IMPORTANT]
> Keep the existing compiler settings and test inclusion. Preserve organization scoping and server ownership of organization IDs. Avoid type assertions, ignored diagnostics and optional fields added solely to make fixtures compile.

> [!WARNING]
> The new CI step will fail PRs with application or test type errors. Land it with the fixes and confirm a clean run before enabling it on shared branches.

## Proposed Changes

### 1. Reconcile read models with the API

#### [MODIFY] [usePortfolio.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/usePortfolio.ts)

Compare list, detail and mutation responses with the Django [serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/serializers.py) and the actual view responses. Declare numeric `organization_id` on the full Accomplishment read model. If a mutation returns a smaller payload, type it separately. Keep create and update inputs unchanged. Recheck all consumers after tightening the read type.

### 2. Repair the ten affected tests

Use the children-only API in [theme-provider.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/theme-provider.tsx). Preserve each test's assertions and use the following line numbers as starting points on the feature commit.

#### [MODIFY] [accomplishment-review-notes-reset.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/accomplishment-review-notes-reset.test.tsx)

Remove `defaultTheme` at 86. Verify both organization IDs at 52 and 64 against the corrected read type.

#### [MODIFY] [accomplishment-verification-comments.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/accomplishment-verification-comments.test.tsx)

Remove the prop at 90, 130 and 180. Retain the organization IDs at 77, 118 and 156.

#### [MODIFY] [portfolio-error-state.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/portfolio-error-state.test.tsx)

Remove the prop at 114, 140, 157, 193, 215 and 232. Confirm the fixture at 86 represents an organization-scoped response.

#### [MODIFY] [evaluations-queue.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/evaluations-queue.test.tsx)

Remove the stale prop at 46 and preserve the queue and router providers.

#### [MODIFY] [settings-email-precedence.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/settings-email-precedence.test.tsx)

Remove the stale prop at 48. Keep the email precedence assertions intact.

#### [MODIFY] [state-machine-hardening.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/state-machine-hardening.test.tsx)

Verify the organization ID at 168 against the updated read model and preserve the reducer scenario. Leave correctly typed fixtures unchanged if the model fix clears the error.

#### [MODIFY] [admin-users.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-users.test.tsx)

Supply `position_rank` in the three membership records at 86, 150 and 161. Use the position hierarchy in [useUsers.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useUsers.ts) and check the intended primary membership still wins. Locate records by ID if concurrent edits shift the lines.

#### [MODIFY] [admin-dashboard.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-dashboard.test.tsx)

At line 10, type the spy and forwarding function with `Parameters<typeof useRecentAuditLogs>` from [useAudit.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useAudit.ts). Verify organization ID and limit reach the spy. Keep the return value appropriate for the dashboard.

#### [MODIFY] [state-machine-reducers.test.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/state-machine-reducers.test.ts)

Complete the draft at 65 with description, start and end dates, creator ID, and created and updated timestamps. Use deterministic dates and validate the literal with `satisfies EvaluationForm` against [types.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/evaluations/types.ts).

### 3. Prevent recurrence

#### [MODIFY] [package.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/package.json)

Add `"typecheck": "tsc --noEmit -p tsconfig.app.json"` using the installed compiler and [tsconfig.app.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/tsconfig.app.json). Keep the separate end-to-end type check.

#### [MODIFY] [pr-validate.yml](file:///D:/_src/PyCharm%20Projects/IPES/IPES/.github/workflows/pr-validate.yml)

Run `npm run typecheck` in the frontend job after dependency installation and before the build. Keep lint, coverage and harness checks. No new dependency or backend migration is required.

## Verification Plan

### Automated Tests

1. From the frontend directory run `npx --no-install tsc --noEmit -p tsconfig.app.json` before editing. Record the five counts above. Repeat after each group and investigate newly exposed errors.
2. Run `npm run typecheck`, `npm run lint`, `npm run test -- --run` and `npm run build`. Require zero TypeScript errors and a passing full suite. Check the changed tests still exercise the same behavior.
3. From the repository root, run `docker compose --env-file backend/test.env.example -f compose.test.yml up -d --wait`. In PowerShell, switch to the backend directory, activate the virtual environment with `. .\\.venv\\Scripts\\Activate.ps1`, then run `python manage.py test`. Use only the isolated PostgreSQL service.

### Manual Verification

- Run `npm run dev` in the frontend directory. Check the admin user list with multiple memberships and compare primary positions with their ranks.
- Inspect admin and member accomplishment responses in the browser. Confirm the organization field matches the selected organization and create/edit payloads are unchanged.
- On a validation PR, confirm a distinct successful compiler step appears before the build. A local temporary invalid assignment should fail that command. Remove it and rerun before publishing.
