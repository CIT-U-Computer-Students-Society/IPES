---
status: implemented
author: Rafael
created: "2026-12-15"
reviewed: "2026-12-18"
reviewed_branch: dev
reviewed_commit: "cb08b91723ac"
summary: "Mutation results return without waiting for the checkmark. Routes render as soon as they load, and the form builder guards late saves and tracks rule deletions independently."
evidence:
  - "ab50243"
  - frontend/src/hooks/useSpinner.ts
  - frontend/src/components/__tests__/form-builder-spinner.test.tsx
  - frontend/src/components/__tests__/route-loading.test.tsx
remaining: []
---

# Separate IPES spinner feedback from request completion

## Goal / Executive Summary

Keep the animated IPES gear during loading states and show the checkmark only for confirmed user mutations whose trigger remains mounted. Remove the blocking 500 ms `await reveal()` delay from `useSpinnerMutation` and `useSuccessReveal`, eliminate the chained `"Page loaded"` pauses across `RouteBoundary`, layouts, and read-only pages introduced in `9b0cc63`, and fix concurrent rule-deletion state and CSS/reduced-motion edge cases without introducing unnecessary state-machine complexity.

## Critical Items

> [!IMPORTANT]
> Mutation results, cache invalidation, dialog closures, and notifications must execute immediately when requests settle. Never gate application callbacks on an animation timer. Keep duplicate-submit protection tied strictly to the in-flight request (`isPending`).

> [!WARNING]
> Remove the post-load checkmark reveal from `RouteBoundary`, layout auth guards, and read-only page loaders. Suspense resolving only confirms that a route chunk loaded; hiding mounted children with `display: none` for 500 ms chains multiple waits and can display `"Page loaded"` while an API request is still failing. For data loads, rendering the content is the success feedback.

## Open Questions

- For inline buttons that stay mounted after a mutation (e.g., **Save Draft**, **Export Log**, **Add Rule**, **Generate Assignments**), confirm whether a brief non-blocking ~500 ms checkmark state is desired or whether the existing toast alone is sufficient. This plan assumes keeping the non-blocking inline checkmark on mounted buttons while letting closing dialogs rely on their existing toast notifications.

## Proposed Changes

### 1. Simplify spinner hooks and fallback animation

| Scenario | Expected behavior |
| --- | --- |
| Route chunks, layout auth checks, read queries | Render the rotating gear while loading; mount content or redirect immediately when ready (no post-load checkmark hold) |
| Mutation whose button stays mounted | Resolve the TanStack Query `5.105.3` result immediately; trigger a non-blocking, timer-cleaned ~500 ms checkmark reveal |
| Mutation whose dialog closes on success | Close the dialog and fire the existing toast immediately; do not hold the dialog open or add custom toast-icon plumbing |
| Error, retry, or unmount | Cancel pending timers and animations immediately; never show a stale check |
| `prefers-reduced-motion: reduce` | Show a static gear while pending and skip timed reveals entirely |

#### [MODIFY] [useSpinner.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useSpinner.ts)

- Remove `useLoadingPhase`; read queries, layouts, and route boundaries should render `<IpesSpinner />` directly while loading and switch to content immediately on settle.
- Replace the blocking `async reveal()` in `useSuccessReveal` with a synchronous `trigger()` that sets `success` to `true`, schedules a single `setTimeout` (`revealMs = 500`) to clear it, clears any prior timer on re-trigger or unmount, and no-ops when `window.matchMedia('(prefers-reduced-motion: reduce)').matches` is true.
- Update `useSpinnerMutation` so `mutateAsync` returns the underlying TanStack Query result immediately and propagates rejections unchanged. Keep `isPending` equal to `mutation.isPending` (not `mutation.isPending || success`) so buttons stay unlocked after settle, and call `trigger()` as a non-blocking side effect on success.

#### [MODIFY] [IpesSpinner.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ui/IpesSpinner.tsx)

- Retain the original SVG paths and independent `useId()` gradient/mask IDs.
- Keep the smooth 140 ms Web Animations settle when `element.getAnimations()` is available, cancelling on restart or unmount, and skip WAAPI settling when `prefers-reduced-motion: reduce` is active.

#### [MODIFY] [IpesSpinner.css](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ui/IpesSpinner.css)

- Retain existing keyframes and `@media (prefers-reduced-motion: reduce)` rules.
- Add `[data-ipes-spinner="success"] .ipes-gear { animation: none; }` so the gear stops cleanly even in environments without Web Animations support.

### 2. Remove blocking delays and fix mutation state bugs

#### [MODIFY] [FormBuilder.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/FormBuilder.tsx)

1. Remove the `useLoadingPhase` wrapper on `formsLoading`; render `<IpesSpinner className="w-8 h-8" />` directly while `formsLoading` is true.
2. Guard `setLocalQuestions(synced.questions)` in `performSaveDraft` and `performActivateForm` with a lightweight form-ID and local-edit-version check (or disable question inputs while `isSavingDraft`) so a late save response cannot overwrite edits made mid-flight or after switching forms. Do not build a complex ID-reconciliation workflow.
3. Replace the single `deletingRuleId: number | null` state and shared `deleteRuleMutation.success` check with a per-rule `deletingRuleIds: Set<number>` (using the raw `useDeleteRule()` mutation) so deleting two rules concurrently never flashes a checkmark on the still-pending row or clears its spinner early.

#### [MODIFY] [ProfileEditorDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ProfileEditorDialog.tsx)

- Remove `await profileFeedback.reveal()` from `handleSave`'s `onSuccess` so `toast.success(...)`, `setIsEditing(false)`, `setPreview(undefined)`, and `reset(...)` run immediately (`changeOpen` already prevents closing while `isPending` is true).
- Replace `useLoadingPhase(open && isUserLoading, ...)` with plain `isUserLoading || !user` rendering `<IpesSpinner className="w-8 h-8" />`.

#### [MODIFY] [AuditLog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/AuditLog.tsx)

- Replace `await exportFeedback.reveal()` with synchronous `exportFeedback.trigger()` so `toast.success(...)` fires and `isExporting` clears immediately after initiating the CSV download (`api.get` and `response.blob()` already reject into `catch` before feedback runs).
- Replace `useLoadingPhase` with plain `isLoading` rendering `<IpesSpinner className="h-8 w-8" />`.

#### [MODIFY] [AdminAccomplishments.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/AdminAccomplishments.tsx)

- Replace `useLoadingPhase` with plain `isLoading` rendering `<IpesSpinner className="w-6 h-6 mx-auto" />`.
- With `useSpinnerMutation` no longer blocking, `handleVerify` closes the dialog and triggers the existing success toast immediately while retaining `verifyAccomplishment.isPending` duplicate-submit protection and preserving notes on error.

#### [MODIFY] [Accomplishments.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/officer/Accomplishments.tsx)

- Replace `useLoadingPhase` with plain `isLoading` rendering `<IpesSpinner className="w-8 h-8" />`.
- Dialogs close and fire the existing toast immediately on create/update success while keeping inputs and error messages intact on failure.

### 3. Remove chained route and layout holds

#### [MODIFY] [RouteLoading.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/RouteLoading.tsx)

- Restore a simple loading-only `<RouteLoading />` fallback component rendering `<IpesSpinner className="w-9 h-9" />` and `"Loading page…"`. Remove `RouteBoundary`, `PendingRoute`, the `display: none` wrapper, and the `"Page loaded"` timer.

#### [MODIFY] [App.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/App.tsx)

#### [MODIFY] [AuthLayout.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/layout/AuthLayout.tsx)

- Replace `<RouteBoundary>` with `<Suspense fallback={<RouteLoading />}>`.

#### [MODIFY] [AdminLayout.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/layout/AdminLayout.tsx)

#### [MODIFY] [OfficerLayout.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/layout/OfficerLayout.tsx)

- Replace `<RouteBoundary>` around `<Outlet />` with `<Suspense fallback={<RouteLoading />}>`.
- Replace `useLoadingPhase` with plain `isLoading` rendering `<IpesSpinner className="w-8 h-8" />` so confirmed renders and `<Navigate>` redirects proceed immediately.

#### [MODIFY] [Analytics.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/Analytics.tsx)

#### [MODIFY] [Results.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/officer/Results.tsx)

- Replace `useLoadingPhase` with plain `isLoading` rendering `<IpesSpinner className="w-8 h-8" />`.

### 4. Focused regression coverage

#### [MODIFY] [IpesSpinner.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/IpesSpinner.test.tsx)

- Replace `useLoadingPhase` tests with unit tests for `IpesSpinner`, `useSuccessReveal`, and `useSpinnerMutation` using Vitest `5.1.0` fake timers:
  - Loading gear vs. success checkmark rendering and independent SVG gradient/mask IDs.
  - `useSpinnerMutation` returns the resolved result immediately before advancing timers and propagates rejections without setting `success`.
  - Timer cleanup on unmount and re-trigger, reduced-motion skip, and CSS stop attribute when `getAnimations` is absent.

#### [NEW] [form-builder-spinner.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/form-builder-spinner.test.tsx)

- Cover two real regressions with deferred promises:
  1. Draft save resolves without a 500 ms wait and does not overwrite edits made during save or after switching forms.
  2. Deleting two assignment rules concurrently tracks each row independently without flashing a checkmark on the still-pending row.

#### [MODIFY] [route-loading.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/route-loading.test.tsx)

- Remove the extended `{ timeout: 2500 }` workaround added in `9b0cc63` and verify that resolved lazy routes mount immediately without a `"Page loaded"` delay while preserving admin navigation.

#### [MODIFY] [accomplishment-review-notes-reset.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/accomplishment-review-notes-reset.test.tsx)

- Restore immediate dialog closure assertions (`expect(screen.queryByRole('dialog')).not.toBeInTheDocument()`) after `Verify` resolves, while keeping pending duplicate-submit protection and note retention after failure.

#### [MODIFY] [admin-audit.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-audit.test.tsx)

- Keep `[data-ipes-spinner="loading"]` coverage for `isLoading` and verify CSV export clears `isExporting` and shows the toast immediately without a 500 ms delay.

## Verification Plan

### Automated Tests

- From `frontend/`, run targeted tests:
  ```powershell
  npm run test -- --run IpesSpinner form-builder-spinner route-loading accomplishment-review-notes-reset admin-audit
  ```
- From `frontend/`, run the full frontend checks:
  ```powershell
  npm run test -- --run
  npm run lint
  npm run build
  npx --no-install tsc --noEmit -p tsconfig.app.json
  ```
  Confirm zero new TypeScript diagnostics compared to `9b0cc63` (and zero total once the companion TypeScript plan lands).
- Before opening a PR (per `AGENTS.md`), run the backend suite against the isolated PostgreSQL test service from the repository root (`docker compose --env-file backend/test.env.example -f compose.test.yml up -d --wait`, then `python manage.py test` in `backend/` with `.venv` activated).

### Manual Verification

1. Run `npm run dev` in `frontend/`. Throttle network requests, navigate between Admin Dashboard, Analytics, and Audit Log, and confirm a single gear spinner during loads with no `"Page loaded"` delay or chained checkmarks.
2. In Form Builder, save a draft (confirm immediate toast and inline `"Saved"` check without blocking), edit a question while a slow save is in flight, and delete two rules back-to-back to verify row-isolated spinners.
3. Verify an accomplishment and save a profile edit; confirm immediate dialog close / edit-mode exit and toast notification, then repeat with `prefers-reduced-motion: reduce` enabled to confirm static gear and zero timed hold.
