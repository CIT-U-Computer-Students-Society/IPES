---
status: partially_implemented
author: Rafael
created: "2026-12-13"
reviewed: "2026-12-18"
reviewed_branch: dev
reviewed_commit: "cb08b91723ac"
summary: "The test suites now isolate validators and dashboard calculations, share pagination checks, and omit mocked scenario S11. Two planned audit test consolidations remain."
evidence:
  - "cf5d472"
  - "ae565eb"
  - "8e6280f"
  - backend/apps/audit/tests/test_calendar_bounds.py
  - backend/apps/audit/tests/test_actor_name_search.py
remaining:
  - "Merge calendar boundary cases into the filter validation suite and actor name cases into the catalog and search suite, preserving distinct assertions."
---

# Implementation Plan: Prune Low-Signal Tests & Rebalance the Test Pyramid

- **Date**: 2026-12-13
- **Author**: Rafael
- **Branch**: `refactor/prune-low-signal-tests` (stacked on `perf/speed-up-test-suite`, PR #421)

---

## 1. Goal / Executive Summary

Following the test-runner and fixture speedups in PR #421 (cutting combined local runtime from `621.2s` to `75.4s`), this plan addresses the **structural shape and signal-to-noise ratio** of the IPES test suite.

An inventory of all 512 tests across backend (361 tests in 58 files), frontend (140 tests in 29 files), and Playwright E2E (11 scenarios in 5 specs) revealed an **inverted / top-heavy ("ice cream cone") distribution**:

| Layer | Current Count | Share | Diagnosis |
|---|---:|---:|---|
| **Fast Pure Unit** (`SimpleTestCase`, `unittest.TestCase`, Node Vitest) | 34 tests (11 backend, 23 frontend) | **6.6%** | Severely underrepresented; pure validators (`positive_id`, `FiniteFloatField`) and dashboard math live behind HTTP/DB or full-page React renders. |
| **Backend API / DB Integration** (`TestCase` / `APITestCase` / `TransactionTestCase`) | 350 tests (50+ files) | **68.4%** | Healthy core, but bloated by empty files, trivial ORM CRUD smoke tests, and issue-by-issue regression sprawl duplicating the same endpoints. |
| **Frontend Mock-Heavy Component & Hook Tests** (jsdom + `vi.mock`) | 117 tests (25 files) | **22.9%** | 16 full-page/component files rely on heavy mocking (up to 8 mocks per file); 4 hook files repeat ~14 nearly identical 2-page mock fixtures for `fetchAllPages()`. |
| **Playwright Real-Browser E2E** (`@core` + `@expanded`) | 11 scenarios (5 specs) | **2.1%** | 6 `@core` journeys are high-signal; `@expanded` includes `S11`, which boots PostgreSQL + Django + Chromium only to stub a mocked network abort already tested in Vitest. |

```mermaid
flowchart TB
    subgraph current["Current Shape (Top-Heavy / Inverted)"]
        cE2E["Playwright E2E: 11 scenarios (incl. mocked-network S11)"]
        cUI["Frontend Mock-Heavy Pages & Hooks: 117 tests (14 dup pagination mocks)"]
        cAPI["Backend Full-HTTP/DB: 350 tests (incl. ORM boilerplate & ID-parser HTTP loops)"]
        cUnit["Pure Unit (No DB / No DOM): 34 tests (6.6%)"]
        cE2E --- cUI --- cAPI --- cUnit
    end

    subgraph target["Target Shape (Balanced Testing Trophy / Pyramid)"]
        tE2E["Playwright E2E: 9-10 real end-to-end journeys (0 mocked-network E2E)"]
        tUI["Frontend Component & Contract Tests: ~75-85 focused behavioral tests"]
        tAPI["Backend API/DB Integration: ~280-300 high-signal domain & security tests"]
        tUnit["Fast Pure Unit (Node + SimpleTestCase): ~65-80 validator, math & reducer tests"]
        tE2E --- tUI --- tAPI --- tUnit
    end
```

### Objectives

1. **Shift pure logic down the pyramid**: Extract and unit-test pure validators, numeric boundary checks, and dashboard completion math in `SimpleTestCase` and Node-environment Vitest suites.
2. **Eliminate zero-signal and redundant tests**: Delete dead/empty test files, trivial Django ORM field-assignment tests, redundant 200-OK smoke tests, and duplicate multi-page hook mocks.
3. **Preserve 100% of security, tenancy, concurrency, migration, and unique regression invariants**: Every removed or merged test must map explicitly to existing or stronger replacement coverage.
4. **Keep Playwright E2E strictly for real browser + PostgreSQL journeys**: Remove mocked-network E2E (`S11`) and reconcile `docs/testing/requirements_traceability_matrix.md` + `docs/testing/requirements.json`.

---

## 2. User Review Required (Or Critical Items)

> [!IMPORTANT]
> **RTM & E2E Registry Regeneration**: Removing any Playwright scenario (e.g., `S11`, and optionally `S07`) requires updating [requirements_traceability_matrix.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements_traceability_matrix.md), editing [generate-requirements.mjs](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/scripts/generate-requirements.mjs), regenerating [requirements.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements.json), and passing `npm run test:requirements` (which validates the SHA-256 hash and Playwright `--list` discovery).

> [!WARNING]
> **Strict Non-Negotiable Preservation List**: The following test suites protect high-risk invariants and **will NOT be weakened or removed**:
> - Row-locking & concurrency (`ConcurrentAnswerTests`, `AccomplishmentDeletionConcurrencyTests`)
> - Schema migrations & DB constraints (`AnswerIntegrityMigrationTests`, `SchemaConstraintTests`, `DatabaseSafetyTests`)
> - Auth, CSRF, CSP, session security, tenant isolation, and global account guards (`SessionSecurityTests`, `SecurityHeadersTests`, `GlobalAccountAuthorizationTests`, `AuditTenantScopingTests`, `TenantMembershipPrivacyTests`, `InjectionSecurityTests`)
> - Core Playwright journeys `S01`–`S06` and browser accessibility scan `S10` (`axe-core` WCAG 2.1 AA)

---

## 3. Resolved Design Decisions

1. **Expanded E2E scenarios `S07`, `S09`, and `S11`**:
   - **Keep `S07`** (`request to join another organization`): Uniquely validates the `SelectOrganization -> Join Organization modal -> JoinRequest` onboarding flow (`F03-FR01`), which is not exercised by `S01`–`S06`.
   - **Keep `S09`** (`soft-delete a form and retain assignment and audit history`): Uniquely validates the destructive UI menu → confirmation dialog → soft-deleted PostgreSQL row and retained history (`F05-FR04`).
   - **Remove `S11`** (`distinguish a failed portfolio request from an empty portfolio`): Stubs a mocked network abort (`page.route(...abort('failed'))`) inside a full PostgreSQL + Django + Chromium run despite full equivalence-partitioned coverage (initial error, empty state, background refetch error, retry) already existing in [portfolio-error-state.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/portfolio-error-state.test.tsx).
2. **Stacked PR architecture**:
   - **Layer 1**: `dev <- perf/speed-up-test-suite` (PR #421 — test runner & fixture speedups)
   - **Layer 2**: `perf/speed-up-test-suite <- refactor/prune-low-signal-tests` (this plan + Backend & Frontend pyramid rebalance)
   - **Layer 3**: `refactor/prune-low-signal-tests <- refactor/realign-e2e-and-rtm` (Playwright E2E `S11` removal + RTM/registry regeneration)

---

## 4. Proposed Changes

### A. Backend — Shift Pure Validation Down to Fast Unit Tests

#### [NEW] [test_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/tests_validation.py)
- Add a DB-free `SimpleTestCase` directly testing [validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/validation.py):
  - `positive_id`: valid boundaries (`1`, `2147483647`), invalid strings (`'not-an-id'`, `'12abc'`, `''`, whitespace), non-positive (`'0'`, `'-5'`), 32-bit overflow (`'2147483648'`, `'99999999999999'`), non-ASCII digits (`'١٢٣'`).
  - `FiniteFloatField`: rejects `bool` (`True`, `False`), `'abc'`, `'NaN'`, `'Infinity'`, `'-Infinity'`, `[]`, `{}`; accepts finite negative, zero, integer, and fractional floats.

#### [MODIFY] [test_org_id_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/test_org_id_validation.py)
- Trim repetitive malformed-value subtest loops across all 6 endpoints (currently 15 full HTTP tests re-testing `positive_id` string parsing) down to ~6–7 focused HTTP boundary tests verifying each selector channel (`X-Organization-Id` header, `?organization_id` query, body `organization_id`, header/body mismatch, `?user_id` query, and valid-request happy path) is wired to `positive_id`.
- **Replacement coverage**: Full malformed-input matrix moves to `SimpleTestCase` in `backend/apps/tests_validation.py`.

#### [MODIFY] [test_response_integrity.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/tests/test_response_integrity.py)
- Retain all state-transition, weighting, anonymity, DB integrity, and rollback tests; narrow `test_invalid_score_equivalence_partitions` from 8 full HTTP round-trips down to 1–2 API wire checks (`'NaN'`, `True`) since the full `FiniteFloatField` partition matrix moves to `backend/apps/tests_validation.py`.

---

### B. Backend — Prune Dead / Trivial ORM Scaffolding & Consolidate Overlapping Files

| Action | File | Current Tests | Rationale & Replacement Coverage |
|---|---|---:|---|
| **DELETE** | [tests.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/tests.py) | 0 | Empty Django scaffold (`# Create your tests here.`). |
| **DELETE** | [test_models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/tests/test_models.py) | 1 | Only verifies `AuditLog.objects.create()` sets passed fields; covered by `test_audit_attribution.py` & `test_action_capacity.py`. |
| **DELETE** | [test_views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/tests/test_views.py) | 1 | Trivial `GET /audit/` 200-OK smoke test; superseded by 14+ tests in `test_audit_tenant_scoping.py` & `test_catalog_and_search.py`. |
| **DELETE** | [test_models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_models.py) | 3 | Tests Django ORM field assignment and physical `org.delete()` cascade (physical org delete is forbidden by `AGENTS.md` Rule 4; soft-delete cascade is covered in `test_organization_deletion.py` & `test_lifecycle_hardening.py`). |
| **DELETE** | [test_views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_views.py) | 2 | Trivial 200-OK list/retrieve smoke; merge detail-retrieve check into `test_organization_updates.py`. |
| **DELETE** | [test_models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/tests/test_models.py) | 3 | Trivial ORM `.create()` default checks; covered by `test_schema_constraints.py` & `test_state_machines.py`. Move `AssignmentRule.__str__` assertion into `test_schema_constraints.py` if retained. |
| **DELETE** | [test_views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/tests/test_views.py) | 2 | Trivial `forms-list` 200 and single `questions-list` 201; superseded by `test_question_writes.py` and `test_form_lifecycle_audit.py`. |
| **DELETE** | [test_models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_models.py) | 2 | Trivial `create_user` + unique email DB check; move unique-email assertion into `test_password_validation.py` or `test_session_security.py`. |
| **DELETE** | [test_views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_views.py) | 5 | 4 of 5 tests duplicate `test_session_security.py` (login, register, `/auth/me` authed & unauthed); migrate `test_login_failed_wrong_password` into `test_session_security.py`. |

#### [MODIFY] [test_session_security.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_session_security.py)
- Absorb `test_login_failed_wrong_password` and unique-email `IntegrityError` check from the deleted `apps/users/tests/test_views.py` and `test_models.py`.

#### [MODIFY] [test_organization_updates.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_organization_updates.py)
- Absorb the organization list/retrieve contract check from deleted `apps/organizations/tests/test_views.py` if not already exercised.

#### [MODIFY] Audit & Organizations Issue-Sprawl Consolidation
- Merge overlapping date/calendar filter tests in [test_calendar_bounds.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/tests/test_calendar_bounds.py) into [test_filter_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/tests/test_filter_validation.py) and deduplicate repeated invalid-date assertions.
- Merge [test_actor_name_search.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/tests/test_actor_name_search.py) into [test_catalog_and_search.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/tests/test_catalog_and_search.py).
- Audit overlapping join-request & reactivation files ([test_join_request_approval_access.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_join_request_approval_access.py), [test_join_request_atomic_approval.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_join_request_atomic_approval.py), [test_membership_reactivation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_membership_reactivation.py), [test_reactivation_access_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_reactivation_access_validation.py), [test_lifecycle_hardening.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_lifecycle_hardening.py)) and remove verbatim duplicate test scenarios while keeping every distinct authorization/atomicity/signal invariant.

---

### C. Frontend — Shift Pure Logic Down & Collapse Repetitive Hook/Component Tests

#### [NEW] [dashboardStats.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/lib/dashboardStats.ts) & [dashboardStats.test.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/lib/__tests__/dashboardStats.test.ts)
- Extract pure completion-rate calculation (`calculateCompletionStats(assignments)`) from [Dashboard.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/Dashboard.tsx).
- Test all completion edge cases (`[]`, partial `1/3 -> 33%`, `100%`, non-`Completed` status variants) in a Node-environment (`// @vitest-environment node`) pure unit test (~2ms).

#### [MODIFY] [Dashboard.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/Dashboard.tsx) & [admin-dashboard.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-dashboard.test.tsx)
- Wire `Dashboard.tsx` to `calculateCompletionStats`.
- Trim `admin-dashboard.test.tsx` from 4 full-page 5-mock renders down to 1 concise render integration test verifying the formatted stats display in the UI.

#### [NEW] [paginated-hooks.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/__tests__/paginated-hooks.test.tsx)
#### [DELETE] [usePortfolio.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/__tests__/usePortfolio.test.tsx)
#### [DELETE] [assignments-pagination.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/evaluations/__tests__/assignments-pagination.test.tsx)
#### [DELETE] [multi-page-traversal.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/organizations/__tests__/multi-page-traversal.test.tsx)
- Replace 13 copy-pasted 2-page mock hook tests (~560 lines across 3 files) with a single parameterized `it.each` contract suite spying on `fetchAllPages` (whose actual multi-page traversal logic is already unit-tested in [pagination.test.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/lib/__tests__/pagination.test.ts) and verified end-to-end in `S08`).
- Each paginated hook (`useAccomplishments`, `useMyAccomplishments`, `usePendingAccomplishments`, `useAccomplishmentsByType`, `useAssignments`, `useMyPendingEvaluations`, `useMyCompletedEvaluations`, `useForms`, `useFormRules`, `useUsers`, `useOrganizationUnits`, `usePositionTypes`, `usePendingJoinRequests`, `useAuditLogs`) is verified in one compact table entry confirming it delegates to `fetchAllPages` with the right endpoint and tenant params.

#### [MODIFY] [mantine-ui.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/mantine-ui.test.tsx)
- Vet all 11 post-migration tests down to IPES-owned custom wrapper contracts (~6–7 tests):
  - **Keep**: `Select` keyboard + disabled option adapter, `Dialog` focus return & nested select, `AlertDialog` cancel-focus & `preventDefault()` dismissal guard, `ThemeToggle` `dark` class + `localStorage` sync, `Form` RHF+Zod ref/aria-invalid forwarding, `RadioGroupCard` `data-checked` & disabled state.
  - **Prune**: Pure third-party Mantine passthrough tests (`prevents opening a disabled select` if folded into the select test, raw `Switch`/`Progress` value checks, trivial `Notifications` title/description passthrough).

#### [MODIFY] [useAudit.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/__tests__/useAudit.test.tsx)
- Keep pure `formatAuditAction` unit tests (consider splitting to a `// @vitest-environment node` unit file) and tenant query-key tests; remove the duplicate multi-page mock test once covered by `paginated-hooks.test.tsx`.

---

### D. Playwright E2E & Requirements Traceability Matrix Realignment

#### [MODIFY] [accessibility-and-resilience.spec.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/e2e/specs/accessibility-and-resilience.spec.ts)
- **Keep `S10`** (keyboard focus traversal + `axe-core` WCAG 2.1 AA scan — uniquely requires a real browser).
- **Remove `S11`** (`distinguish a failed portfolio request from an empty portfolio`): stubs `page.route('**/api/accomplishments/my/**', route => route.abort('failed'))` inside a full PostgreSQL + Django + Chromium run despite identical failure/retry coverage already existing in [portfolio-error-state.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/portfolio-error-state.test.tsx) (6 tests covering both Officer & Admin views, initial load error, background refetch error, and empty state).

#### [MODIFY] [requirements_traceability_matrix.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements_traceability_matrix.md)
#### [MODIFY] [generate-requirements.mjs](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/scripts/generate-requirements.mjs)
#### [MODIFY] [requirements.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements.json)
- Update `F10-NFR03` and `X-NFR07` in the RTM to remove `S11` from E2E scope and cite `UI component checks (portfolio-error-state.test.tsx)`.
- Remove the `S11` entry from `criteria` in `generate-requirements.mjs` (and `S07` if approved in Open Question 1).
- Regenerate `docs/testing/requirements.json` with `node scripts/generate-requirements.mjs` and validate with `npm run test:requirements`.
- Update [TESTING.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/TESTING.md) if any text explicitly cites `S11` or the old scenario count.

---

## 5. Verification Plan

### Automated Tests

Run all verification commands from their respective directories after implementation:

1. **Backend unit & integration suite + coverage** (from `backend/` with `.venv` active and isolated PostgreSQL running on `127.0.0.1:55432`):
   ```powershell
   python scripts/test_database.py check
   python -m unittest tests.test_database_safety
   python -m coverage run --context=backend-tests manage.py test --noinput --timing --durations=20
   python -m coverage report
   flake8 apps/ tests/
   ```
   - Confirm 0 failures, confirm total test count matches the planned inventory (no accidental drops), and compare branch/line coverage before vs. after.

2. **Frontend unit & component suite + coverage + lint + build** (from `frontend/`):
   ```powershell
   npm run test -- --run
   npm run test:coverage
   npm run lint
   npm run build
   npm run test:harness
   ```
   - Confirm 0 failures, 0 new lint errors, clean production build, and verify coverage on `dashboardStats.ts`, `Dashboard.tsx`, and all hooks.

3. **Playwright E2E traceability & type verification** (from `frontend/`):
   ```powershell
   node scripts/generate-requirements.mjs
   npm run test:requirements
   npm run test:e2e:types
   ```
   - Confirm `requirements.json` hash matches `requirements_traceability_matrix.md` and every remaining Playwright scenario (`S01`–`S10`, or `S01`–`S06`, `S08`–`S10`) is discoverable and mapped.

### Manual Verification

1. Review the removal/consolidation audit table in the PR description to confirm every deleted or merged test has a named replacement test or explicit non-behavioral rationale (e.g., empty file, Django ORM assignment check).
2. Inspect `git diff --stat perf/speed-up-test-suite..HEAD` to confirm PR stacking hygiene (zero lower-layer commits repeated; clean rebase/stack boundaries).
3. If `Dashboard.tsx` is refactored to use `calculateCompletionStats`, spot-check the Admin Dashboard UI locally (`npm run dev` + backend `runserver`) or via Vitest DOM output to confirm identical rendered percentage and completion count formatting.
