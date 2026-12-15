# Separate IPES spinner feedback from request completion

## Goal / Executive Summary

Keep the original IPES gear spinning during visible waits and reveal the checkmark on confirmed success. Remove the 500 ms delay from mutation results and prevent duplicate or premature completion signals across route, layout and page loaders introduced in `9b0cc63`.

The delay is observable in the implementation. Overwriting newer draft edits is a risk identified in review. No lost edits have been reproduced. Cover the sequence with a deterministic test before changing the behavior.

## Critical Items

> [!IMPORTANT]
> Apply results, invalidate caches and handle errors as soon as requests settle. A visual timer must never decide which form, organization or action receives a result. Keep duplicate-submit protection while a request is pending.

> [!WARNING]
> Suspense resolving confirms that code loaded. A page may still be fetching data or redirecting. Show a check only for a completed action or successful data load associated with the current view.

## Proposed Changes

### 1. Define the visual lifecycle

| Event | Expected behavior |
| --- | --- |
| Cached data or request finishes within 150 ms | Render immediately, skip the spinner and check |
| Request remains pending | Show the complete rotating gear without a check |
| Visible request succeeds | Apply the result immediately. Reveal the check in an existing visual slot without blocking interaction |
| Error, cancellation, changed target or unmount | Cancel pending timers and animations. Never show a stale check |
| Reduced motion | Show a static gear during a wait and immediate results with accessible success text |

The 150 ms threshold is a proposed starting value. Keep the existing 140 ms settle and 260 ms check draw for visible successes. Allow up to 500 ms total for feedback when the target stays mounted.

#### [MODIFY] [useSpinner.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useSpinner.ts)

- Make the reveal a synchronous visual trigger. Return the TanStack Query 5.105.3 result immediately after `mutateAsync` resolves and propagate rejection unchanged. Keep `isPending` tied to the request.
- Track a request generation and target identity. Reset on retry, organization change, form change or unmount. Clear timers on cleanup and ignore obsolete completions.
- Expose visual state separately from content readiness. Start the threshold only on an actual pending transition. Skip success on disabled queries, redirects and background refetches with cached content.
- Use the reduced-motion preference in the timing logic as well as the styles. No timer should defer an application callback.

#### [MODIFY] [IpesSpinner.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ui/IpesSpinner.tsx)

Keep the original SVG paths and independent mask IDs. Cancel settling on restart and unmount. Fall back to a stationary check when motion is disabled or the browser lacks animation support. Keep inline icons decorative and announce one text status per operation.

#### [MODIFY] [IpesSpinner.css](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ui/IpesSpinner.css)

Retain the existing motion and reduced-motion styles. Ensure the success gear stops even without Web Animations. Position any transient page feedback outside the content flow with pointer events disabled.

### 2. Protect edits and action identity

#### [MODIFY] [FormBuilder.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/FormBuilder.tsx)

1. Capture organization, form ID and local edit revision at save time. Increment the revision on edits, adds, deletes and reordering.
2. Apply returned questions immediately only when the target and revision still match. Preserve newer work, including unsaved questions, when they differ. Reconcile server-assigned IDs using stable identifiers where available. If identity is ambiguous, retain the draft and require reconciliation before resubmission.
3. Check cache-driven synchronization as well as direct state setters. Ignore late responses after switching forms. Show activation success only after both question sync and activation succeed.
4. Key rule deletion feedback by rule ID. Concurrent requests must never move a check to another row. Keep existing validation, warnings and lock rules.

#### [MODIFY] [ProfileEditorDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ProfileEditorDialog.tsx)

Reset the submitted profile, release the preview and report success immediately. Guard against closing a newly reopened editor when an earlier request resolves.

#### [MODIFY] [AuditLog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/AuditLog.tsx)

Clear the export lock and notify the user immediately after the download is initiated. Skip the check on failed response or blob handling.

#### [MODIFY] [AdminAccomplishments.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/AdminAccomplishments.tsx)

Bind verification and rejection to the selected record and action. Preserve notes on failure. Close the successful dialog immediately and use its existing success notification for the check if the button unmounts.

#### [MODIFY] [Accomplishments.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/officer/Accomplishments.tsx)

Apply the same rule for create, update and resubmit. Keep errors and inputs visible on failure. Confirm notification support before adding an icon and avoid duplicate announcements.

### 3. Coordinate code loading and page data

#### [MODIFY] [RouteLoading.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/RouteLoading.tsx)

Use a delayed loading-only Suspense fallback. Remove the hidden content wrapper and the success timer on fallback cleanup. Mount resolved children immediately and retain navigation during nested loads.

#### [MODIFY] [AdminLayout.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/layout/AdminLayout.tsx)

#### [MODIFY] [OfficerLayout.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/layout/OfficerLayout.tsx)

Show loading feedback during user lookup. Hand off to the page as soon as membership is validated. Avoid a separate intermediate success announcement and let redirects proceed immediately.

#### [MODIFY] [Analytics.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/Analytics.tsx)

#### [MODIFY] [Results.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/officer/Results.tsx)

Include the selected form and organization in the operation identity. Require explicit success from all enabled queries for the current selection. Use a single nonblocking feedback slot for each page. Apply this pattern to the form list, audit history, profile and both accomplishment lists above.

### 4. Regression coverage

#### [NEW] [spinner-mutations.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/spinner-mutations.test.tsx)

Use deferred promises and Vitest 5.1.0 fake timers. Assert that the caller receives the result before advancing the reveal clock. Cover a second edit during save, a form switch, repeated rule deletions, rejection, retry and teardown. Verify that earlier timers cannot clear a newer status.

#### [MODIFY] [IpesSpinner.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/IpesSpinner.test.tsx)

Cover the threshold boundary, cached data, reduced motion, absent animation APIs, interrupted reveals and independent SVG IDs. Verify that content is usable throughout the check.

#### [MODIFY] [route-loading.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/route-loading.test.tsx)

Resolve a lazy module before its data. Assert a subsequent API failure produces no success state. Cover nested navigation and fast routes. Replace the extended timeout with deterministic control of pending work.

#### [MODIFY] [accomplishment-review-notes-reset.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/accomplishment-review-notes-reset.test.tsx)

Check pending duplicate protection, immediate successful closure, one confirmation and preserved notes after failure. Remove the expectation that a completed dialog stays disabled for the animation.

#### [MODIFY] [admin-audit.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/admin-audit.test.tsx)

Advance the threshold explicitly before asserting spinner visibility. Test export success, failure and rapid retries.

## Verification Plan

### Automated Tests

- From the frontend directory run `npm run test -- --run spinner-mutations IpesSpinner route-loading accomplishment-review-notes-reset admin-audit`. Demonstrate the timing regression before the fix and verify it passes afterward.
- Run `npm run test -- --run`, `npm run lint`, `npm run build` and `npx --no-install tsc --noEmit -p tsconfig.app.json`. Compare compiler diagnostics with the parent commit. Require zero new errors and zero total once the separate TypeScript plan lands.
- From the repository root, run `docker compose --env-file backend/test.env.example -f compose.test.yml up -d --wait`. In PowerShell, switch to the backend directory, activate the virtual environment with `. .\\.venv\\Scripts\\Activate.ps1`, then run `python manage.py test`. Use only the isolated PostgreSQL service.

### Manual Verification

1. Run `npm run dev` in the frontend directory. Throttle requests, save a draft, immediately edit another question, then switch forms. Confirm no lost edits or stale success. Save again and reload to check for duplicate questions.
2. Navigate to Analytics with a slow API and a fast route module. Verify one visible wait and no premature check. Repeat with a failed request, cached data and a different organization.
3. Submit a profile change and review an accomplishment. Double-click while pending, verify one request, then check that successful feedback never holds focus in a closed dialog.
4. Enable reduced motion and repeat with keyboard navigation. Verify no forced delay, focus loss, spinning or duplicate screen-reader announcements.
