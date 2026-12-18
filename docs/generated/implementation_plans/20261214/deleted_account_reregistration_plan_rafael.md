---
status: superseded
author: Rafael
created: "2026-12-14"
reviewed: "2026-12-18"
reviewed_branch: dev
reviewed_commit: "cb08b91723ac"
superseded_by: docs/generated/implementation_plans/20261214/account_lifecycle_overhaul_plan_rafael.md
summary: "The account lifecycle overhaul replaces immediate re-registration with a deletion grace period and a cooldown. Follow the replacement plan for this work."
evidence:
  - "74f5656"
remaining: []
---

# Fresh registration after voluntary account deletion

**IPES feature specification and implementation plan** · 14 December 2026 · Rafael

**Original baseline** — `dev` at `9a9b4ad`

> [!WARNING]
> Use the [account lifecycle overhaul](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/generated/implementation_plans/20261214/account_lifecycle_overhaul_plan_rafael.md). Do not implement immediate re-registration separately.

## 1. Goal and executive summary

A student who voluntarily deletes their IPES account should be able to sign up again immediately with the same institutional email. They must verify the mailbox and choose a password. The new account receives a different user ID and starts without access to any previous organization or personal records.

Today, deactivation sets `is_active=False` while the unique email remains on the user. Sign-in then fails and registration rejects the address as a duplicate. An inactive flag alone cannot tell us whether the person chose to leave, a platform administrator disabled access, or a historical reset took place.

**Success criterion** — In one browser journey, a returning student deletes account A, verifies the released address, creates account B, and reaches an empty organization selector. A second browser loses access to A. A's completed evaluations, portfolio records and audit history still reference A. Joining a previous organization requires a new approval for B.

## 2. Critical items for review

> [!IMPORTANT]
> **Only completed voluntary deletion releases an email.** Keep the existing platform administrator's `DELETE /api/users/{id}/` action as deactivation. It retains the email. Existing inactive accounts, including those from earlier resets, keep their reservations until individually reviewed.

> [!WARNING]
> **Registration changes for every public applicant.** Today `POST /api/auth/register/` immediately creates a user and session. The proposed contract requires proof of mailbox ownership before either can exist. Deploy the mail sender and compatible UI before enforcing the new contract. Never enable email release while an old registration endpoint can still create unverified accounts.

> [!IMPORTANT]
> **Deletion is final for the old identity.** The confirmation screen must explain that historical records remain and the person cannot recover access to them through a new registration. This flow is a soft deletion. It makes no promise of erasing personal information already held in history or immutable audit entries.

## 3. Open questions and proposed defaults

| Decision | Proposed default | Who confirms before launch |
|---|---|---|
| Which addresses qualify? | Start with the exact `cit.edu` domain. Confirm accepted domains and whether the local part is case-insensitive with CIT-U. Keep existing sign-ins working for legacy domains. Warn those owners before deletion if their address cannot be used for a new registration. | Institutional IT |
| Who sends verification mail? | Use a managed SMTP sender over TLS and a configured HTTPS application origin. Confirm the sender address, credentials and where the delivery process runs. | Deployment owner |
| Who can voluntarily delete a privileged account? | Require staff and platform superusers to transfer responsibilities and relinquish elevated privileges first. Require a second active admin in each active organization the person administers. | Platform owner |
| What happens to older disabled accounts? | Classify as deactivated. A platform administrator can review the reason, restore an eligible owner through the existing identity, and let that owner confirm deletion. Never infer consent from inactivity, email format or a reset date. | Platform owner |

## 4. Proposed changes

### 4.1 Product rules

| Event or current state | What the returning person can do | Effect on the original account |
|---|---|---|
| Active | Sign in or contact support for password assistance | Keep its email and prevent duplicate registration. |
| Removed from one organization | Sign in and request membership again under normal rules | Keep the same ID, email and other organization access. |
| Deactivated | Ask a platform administrator for reactivation | Keep the email reserved. No public registration or login. |
| Suspended or banned | Request a platform review | Keep the email reserved. Only an explicit decision by a platform superuser can lift the restriction. |
| Voluntarily deleted | Start a fresh, verified registration immediately after commit | Keep the old ID inactive permanently. Replace the login email with a unique non-deliverable alias. |
| Registration pending | Request another link or finish the latest valid request | No user, organizational access or authenticated session exists yet. |

**State transitions.** Only `active` maps to `is_active=True`. Platform superusers can move an active account to `deactivated`, `suspended` or `banned`. Lifting a suspension or ban moves the account to `deactivated` first. Reactivation is a separate, audited decision. It restores login for the same ID and leaves organization access subject to review. Only the authenticated owner of an active account can transition it to `deleted`. That state is terminal. A registration request has its own lifetime outside the user status model.

**History and permissions.** Identify people by immutable user ID throughout reports, permissions and audit joins. Never restore or join two identities by email, name, avatar or username. The new account receives a new username and password hash, with no prior sessions, roles, staff flags, groups, permissions, memberships, requests, assignments, responses, accomplishments or profile picture. Existing organizations follow their usual approval process. Creating a new organization still grants its creator the normal role.

**Scope limits.** Keep password validation, CSRF, host-only HttpOnly cookies and existing organization authorization. Self-service password recovery, permanent erasure, bulk release of inactive addresses and verification of all existing accounts are separate projects. A restriction on one mailbox cannot establish whether another mailbox belongs to the same person.

### 4.2 User journey and API contract

```mermaid
sequenceDiagram
    actor Student
    participant UI as IPES
    participant API as Django
    participant DB as PostgreSQL
    participant Mail as Mail delivery
    Student->>UI: Confirm deletion with current password
    UI->>API: POST /api/auth/delete-account/
    API->>DB: Lock A, check eligibility and archive A atomically
    DB-->>API: Commit and release address
    API-->>UI: 204, clear current session
    Student->>UI: Enter institutional email
    UI->>API: POST /api/auth/register/start/
    API->>DB: Check reservation and queue eligible requests
    API-->>UI: 202, neutral instructions
    Mail->>DB: Claim eligible request and store token digest
    Mail-->>Student: Send one-time verification link
    Student->>UI: Open link and choose name and password
    UI->>API: POST /api/auth/register/ with proof
    API->>DB: Consume proof and create B in one transaction
    API-->>UI: 201, new session and empty memberships
```

| Request | Input and success | Failure behavior |
|---|---|---|
| `POST /api/auth/delete-account/` | Authenticated self only. Accept `current_password` and `confirm_delete=true`. Return `204` after commit and logout. | `400` for invalid confirmation or password, `403` for missing session, CSRF or restricted account, `409` for a required admin handoff. No partial changes. |
| `POST /api/auth/register/start/` | Anonymous, `email` only. A syntactically valid institutional address gets `202` and the same response for eligible, reserved and recently requested addresses. Reuse for resend. | `400` for invalid syntax or unsupported domain. Apply IP limits independently of account existence. Never return account status or an email-availability flag. |
| `POST /api/auth/register/` | Anonymous, `verification_token`, `first_name`, `last_name` and `password`. Derive email only from the verified request. After commit, log in the new user and return the existing `201` response with `user` and `message`. | `400` with one invalid-link message for missing, expired, replaced, consumed or conflicting proof. Ordinary field errors keep a valid link usable until expiry. No fallback to email-only registration. |

Require `X-CSRFToken` on every POST. Start and completion are anonymous actions, each protected by the same explicit CSRF checks as login. Ignore any organization selector when determining a global identity. Reject supplied user IDs, email overrides at completion, role, status and privilege fields. Reject registration from an already authenticated session without switching identities. Return `429` with `Retry-After` for IP throttling. Use `503` for a globally unavailable registration service, independent of the address.

| UI moment | Suggested copy |
|---|---|
| Confirm deletion | **Delete my IPES account** — You’ll lose access to all organizations and past results. IPES retains historical records. Signing up again creates a separate account. |
| Last organization admin | Assign another active administrator before deleting your account. |
| Request accepted | If this address is eligible, we’ll send a link. Already registered? Sign in or contact support. |
| Invalid or expired link | This link can’t be used. Request a new link to continue. |
| New account | Your account is ready. Request to join an organization to get started. |

### 4.3 Persist account state and migrate existing users

Target the repository’s Django `>=6.1.4,<6.2` range in [requirements.txt](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/requirements.txt) and Mantine `9.8.1` in [package.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/package.json). Use PostgreSQL 17 for isolated verification. The design adds no third-party runtime dependency.

#### [MODIFY] [backend/apps/users/models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/models.py)

- Add `session_version` as a non-negative integer defaulting to zero. Add `account_status` with `active`, `deactivated`, `suspended`, `banned` and `deleted`. Add nullable `deleted_at`, a controlled `deletion_reason` of `owner_request` for voluntary deletion, and nullable `email_verified_at`. Do not invent verification timestamps for existing users.
- Keep Django's `is_active` field and unique `email`. Add checks for the allowed statuses, the active flag equivalence and deletion metadata present exactly for deleted rows. Generate `archived-` plus a fresh UUID and `@example.invalid` on deletion. Reject the reserved domain on every normal email write.
- Use a common email comparison rule across registration, login, administration and database uniqueness. Proposed for confirmed case-insensitive institutional domains — trim surrounding whitespace and lowercase for comparison. Preserve the deliverable address. Keep dots and plus tags intact. Apply a matching functional unique index only to approved domains. Keep exact-address handling for other legacy domains.
- Add `RegistrationRequest`, keyed by normalized email, with delivery address, generation, queue state, claim time, attempt count, unique nullable token digest, expiry and consumption time. The table contains neither a user ID nor a password. Enforce one current generation per address and index pending deliveries and expiry.

#### [NEW] [backend/apps/users/migrations/0006_account_lifecycle.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0006_account_lifecycle.py)

Expand the schema after [0005_alter_user_display_picture.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0005_alter_user_display_picture.py). Start with a nullable status, add the remaining metadata and request table, and deploy code that writes both status and flag. Read a missing status from `is_active` until backfill finishes.

#### [NEW] [backend/apps/users/migrations/0007_backfill_account_status.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0007_backfill_account_status.py)

Use historical models and batches. Set missing statuses to `active` if enabled and `deactivated` otherwise. Preserve all IDs, existing email values, permissions, passwords and relationships. Report counts and conflicting IDs for normalized address collisions. Stop before enforcing uniqueness if collisions exist. Resolve them through a reviewed process without automatically merging identities or releasing addresses.

#### [NEW] [backend/apps/users/migrations/0008_account_constraints.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0008_account_constraints.py)

After retiring old writers, repeat the missing-status and collision checks under a controlled write pause. Add non-null status with default `active`, consistency checks and the scoped unique index. Check fixtures and management commands that currently pass only `is_active=False`. Test the migration against synthetic mixed-status data on PostgreSQL.

### 4.4 Delete one identity safely

#### [NEW] [backend/apps/users/account_lifecycle.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/account_lifecycle.py)

Implement one service for voluntary deletion and a separate entry point for platform status changes. Share the transaction and revocation logic. The deletion service must perform the following steps in order.

1. Resolve the target exclusively from `request.user`. Rate-limit password attempts per user and IP. Check the current password, explicit confirmation and active status. Reject staff and superusers. Recheck under the user lock that the password hash and status are unchanged.
2. Inside `transaction.atomic()` lock the user, affected organizations in ascending ID order and the relevant role, membership and request rows. Derive organizations from that user's relationships. Check the final administrator count under lock. Return a handoff conflict before changing anything if any active organization would lose its last active administrator.
3. Deactivate all of this user's active roles and memberships. End memberships on the later of today and their start date. Reject outstanding pending join requests with a system audit reason. Preserve resolved requests. For each affected organization, call `cancel_member_assignments` from [lifecycle.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/lifecycle.py) using the user ID and organization ID. Preserve completed submissions, released results, responses and accomplishments.
4. Invalidate outstanding proofs for the previous address, replace it with the alias, set `deleted_at`, `deletion_reason`, `account_status=deleted` and `is_active=False`, and clear any previous verification timestamp. Call `set_unusable_password()` on A. Remove direct permission and group grants. Keep historical foreign keys and the user row. Never copy the old login or profile onto B.
5. Write lifecycle audit events within the transaction. After success, call Django `logout(request)` and clear client state. The changed password hash invalidates other authenticated sessions when used. Check actual access from another browser, since a stored session row alone does not establish access. See [Django session invalidation](https://docs.djangoproject.com/en/6.1/topics/auth/default/#session-invalidation-on-password-change).
6. Handle a repeated request without changing the alias or logging another deletion. A failed password, handoff conflict or database failure must leave the original email, account and memberships intact.

For reversible deactivation or moderation, keep the email and deletion fields untouched. Invalidate existing sessions permanently on the transition, including after reactivation. Use a per-user session version incorporated into Django's session authentication hash, with the existing hash preserved for version zero. Increment it when disabling access. Reinstatement never re-enables earlier roles, memberships or pending assignments automatically.

#### [MODIFY] [backend/apps/users/views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/views.py)

Add the CSRF-protected, authenticated `delete-account` action to `AuthViewSet` and route `perform_destroy` through the platform deactivation service. Keep the existing platform permission and organization-scoped lookup on managed users. The organization list excludes inactive roles, so use the restricted Django administration interface for platform review of disabled accounts. Deny password resets and generic account edits on deleted records.

#### [MODIFY] [backend/apps/users/admin.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/admin.py)

Disable physical deletion, including bulk deletion. Restrict status actions to platform superusers with an explicit target, reason and confirmation. Prevent direct changes to flags, deletion fields and reserved addresses. Preserve the existing self-deactivation guard. Audit administrative transitions and require a safe handoff when a platform action affects a sole administrator.

#### [MODIFY] [backend/apps/organizations/views/organizations.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/organizations.py)

#### [MODIFY] [backend/apps/organizations/views/join_requests.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/join_requests.py)

#### [MODIFY] [backend/apps/organizations/views/memberships.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/memberships.py)

Use a consistent lock order in competing operations. Lock target users in ID order before organizations, then role, membership and request rows. Revalidate actor authority and target eligibility after acquiring locks. Cover organization creation, join, approval, role change, removal and membership reactivation. A concurrent approval must either finish before deletion and be revoked or see an inactive account and fail. Keep the ordinary membership save path and the activation signal in [signals.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/signals.py). Removing a member stays confined to the selected organization.

#### [MODIFY] [backend/apps/audit/utils.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/utils.py)

Add `user.deleted`, `user.suspended`, `user.banned` and `user.restriction_lifted` constants. Reuse existing creation, login and activation events. Log through `log_action()` with actor, affected ID, operation and controlled reason. Record a global event and separate organization events for access changes, each containing only its own organization's context. Keep existing audit rows immutable. Exclude passwords, tokens, original addresses and alias mappings from new lifecycle events. Monitor the helper's error logs because it suppresses insert exceptions.

### 4.5 Verify the mailbox before creating an account

#### [NEW] [backend/apps/users/registration.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/registration.py)

- **Request.** Apply the shared email rule. Use a common response path and shared, atomic rate-limit counters across processes. Suggested starting limits are one accepted send per address per minute, five per hour and 30 requests per IP per hour. Count address attempts regardless of account status. Suppress sends for reserved addresses. Return the neutral response without waiting on SMTP.
- **Issue.** Replace the previous generation on an accepted resend. Generate 32 random bytes, URL-safe encode them, save only a SHA-256 digest and expire it 15 minutes after issue. Build the link from the configured origin and the `/register/complete` route with the proof in a URL fragment. Opening the link never consumes it. Exclude proof values from logs, analytics, exceptions and audit data.
- **Complete.** Validate the proof, names and new password using the email from the request and Django's password validators. Within one transaction lock and recheck the current generation, digest, expiry, consumption and address reservation. Create a fresh non-privileged user with a generated username and `email_verified_at`, then mark the proof consumed. Let the database enforce uniqueness in a race. Handle conflicts after rollback using the same invalid-link response. Never attach the proof to an existing user. Establish a session only after a successful commit.
- **Invalidate stale requests.** Every email claim or release, including platform provisioning and address changes, must invalidate pending proofs for those addresses. A proof issued before an account was created and deleted cannot be reused after deletion. Test concurrent completion and sender retries against this rule.

These choices follow [OWASP email ownership verification](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html#email-ownership-verification) and [OWASP guidance on registration responses](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-and-error-messages).

#### [MODIFY] [backend/apps/users/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/serializers.py)

Separate public start, completion and owner-deletion serializers from privileged `UserCreateSerializer`. The public start serializer must never trigger the model's duplicate-email validator. Keep login failures generic, reject inactive users and apply the agreed comparison rule. Make lifecycle fields read-only for general updates and reject status-changing input, including direct `is_active` writes. Preserve existing platform authorization for provisioning and email edits. Invalidate prior verification when an administrator changes a live email.

#### [MODIFY] [backend/IPES/api.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/api.py)

Expose the new public start and completion routes in the API directory. Implement both actions in [views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/views.py) using the existing router in [urls.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/urls.py). Keep CSRF protection and `never_cache` on the viewset.

#### [NEW] [backend/apps/users/management/__init__.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/management/__init__.py)

#### [NEW] [backend/apps/users/management/commands/__init__.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/management/commands/__init__.py)

#### [NEW] [backend/apps/users/management/commands/deliver_registration_mail.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/management/commands/deliver_registration_mail.py)

Provide a database-backed delivery command with `--once` for local verification and continuous polling for deployment. Claim queued requests in a short transaction, recheck eligibility and generation, and send outside the lock. Recheck generation on completion so a late worker cannot overwrite a resend. Recover stale claims, cap retries at three with backoff, invalidate failed generations, and let the user request a new link. Purge expired or consumed request data after 24 hours. Monitor delivery failure counts and queue age without logging recipients. No separate message broker is required.

#### [MODIFY] [backend/IPES/settings.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/settings.py)

#### [MODIFY] [sample.env](file:///D:/_src/PyCharm%20Projects/IPES/IPES/sample.env)

#### [MODIFY] [docs/SETUP.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/SETUP.md)

Document `IPES_REGISTRATION_DOMAINS`, `IPES_PUBLIC_APP_ORIGIN`, `DEFAULT_FROM_EMAIL`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` and `EMAIL_USE_TLS`. Use a shared PostgreSQL-backed throttle table for counters and expiry, included in the expansion migration. Run the delivery command as a supervised process. Check `python manage.py deliver_registration_mail --once` with the private test mailbox before enabling the flow. Set bounded mail timeouts, reject untrusted link origins and fail closed when delivery is unavailable. Describe mail worker startup and the two rollout switches below. Leave credentials out of version control.

### 4.6 Keep historical records understandable

#### [MODIFY] [backend/apps/audit/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/serializers.py)

#### [MODIFY] [backend/apps/audit/views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/views.py)

#### [MODIFY] [backend/apps/organizations/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/serializers.py)

#### [MODIFY] [backend/apps/evaluations/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/serializers.py)

#### [MODIFY] [backend/apps/portfolio/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/serializers.py)

#### [MODIFY] [backend/apps/portfolio/views/accomplishments.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/views/accomplishments.py)

Use a shared display helper on the user model for deleted identities. Render “Deleted account” wherever an old email would have served as a name. Return an empty contact string for archived addresses in list views, detail serializers and CSV exports. Keep stable IDs, scores and authorization rules. Leave historical audit action text unchanged, even if older events contain an address. Never look up the current owner of that address to populate historical data.

### 4.7 Update the React experience

#### [MODIFY] [frontend/src/components/ProfileEditorDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ProfileEditorDialog.tsx)

#### [NEW] [frontend/src/components/DeleteAccountDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/DeleteAccountDialog.tsx)

Expose **Delete account** from the shared profile editor, including the organization selector for users without a membership. Use the Mantine-backed dialog adapters, React Hook Form and Zod for current password and acknowledgment. Provide a clear cancel action, keyboard focus return, accessible server errors, handoff guidance and a disabled submit while pending. A failed request leaves the person signed in. Clear the password on close.

#### [MODIFY] [frontend/src/pages/Register.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/Register.tsx)

#### [NEW] [frontend/src/pages/CompleteRegistration.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/CompleteRegistration.tsx)

#### [MODIFY] [frontend/src/App.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/App.tsx)

- Start `/register` with email only. Follow the neutral receipt with a resend timer, change-address option and a sign-in link. Do not present a successful request as account creation.
- Under `AuthLayout`, read the fragment at `/register/complete` once into memory and immediately replace the history entry without the fragment. Require deliberate submission. Missing proof after refresh offers a new link. Do not auto-submit on page load.
- Use React Hook Form and Zod for name, password and confirmation. Surface Django's common-password and similarity errors next to the password field without losing the valid proof. Validate the chosen password independently of the archived identity.

#### [MODIFY] [frontend/src/hooks/useUsers.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useUsers.ts)

#### [MODIFY] [frontend/src/lib/api.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/lib/api.ts)

Add TanStack mutations for start, complete and delete. Route calls through the shared client. The `/auth/register` prefix already covers start and completion. Include the deletion path in the organization-header exclusion and CSRF cache reset. Use a same-origin sign-out notification for other tabs, with no account data in the message. Handle `204` without JSON parsing. Keep verification tokens and passwords out of persisted browser storage, query keys, diagnostic logs and retained mutation state. Reset sensitive mutation inputs promptly.

On deletion, cancel in-flight queries, clear the query cache, clear organization state via `clearOrganizationState()` in [OrganizationContext.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/contexts/OrganizationContext.tsx), remove legacy profile keys and replace the page with `/login`. On completion, clear stale identity and organization state before caching the new user at `["users", "current"]` and navigating to `/select-organization`. In other tabs, clear stale private views when the session ends. Back navigation must not restore the previous person's data.

### 4.8 Delivery order and recovery

#### [MODIFY] [docs/API_Design.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/API_Design.md)

#### [MODIFY] [docs/Manifesto.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/Manifesto.md)

#### [MODIFY] [docs/TESTING.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/TESTING.md)

Document the status table, permission boundaries, endpoint contracts, deployment switches, synthetic mail setup and recovery procedure. Deliver changes in this order.

| Step | Work and exit condition |
|---|---|
| 1. Prepare | Check normalized-email collisions, active and inactive totals, privileged users and sole administrators. Rehearse the migrations and recovery on synthetic PostgreSQL. Confirm a restorable deployment backup. Keep self-deletion off. |
| 2. Migrate | Expand, deploy dual writes, backfill and enforce constraints. Compare row counts, identifiers and relationships. Validate platform review and deactivation without releasing any legacy address. |
| 3. Verify sign-up | Configure delivery and deploy the new UI and API together. Set `IPES_REQUIRE_VERIFIED_SIGNUP=True`. Confirm all running API instances reject the old payload and the full flow succeeds with a test inbox. Keep existing login available. |
| 4. Enable deletion | Set `IPES_ALLOW_SELF_DELETE=True` only after step 3. Reject the unsafe switch combination at startup. Monitor delivery latency, retries, duplicate conflicts, audit errors, handoff failures and registration completion counts. |
| 5. Retire compatibility | Remove the unverified registration path after cutover. Allow operators to pause the two registration endpoints together during mail outages. Record actual migration and verification evidence. |

**Recovery.** Disable self-deletion first. If delivery or proof validation fails, pause registration and invalidate affected proofs. Keep existing sign-in working. Roll back to a compatible build that understands the expanded schema and still requires verification. Once an address has been released, never automatically reassign it, reactivate the archived ID, copy permissions, or reverse a data migration over newer registrations. Reconcile affected IDs under platform review and fix forward.

## 5. Verification plan

### Automated tests

#### [NEW] [backend/apps/users/tests/test_account_lifecycle.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_account_lifecycle.py)

#### [NEW] [backend/apps/users/tests/test_verified_registration.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_verified_registration.py)

#### [NEW] [backend/apps/users/tests/test_account_lifecycle_migrations.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_account_lifecycle_migrations.py)

| Case | Required evidence |
|---|---|
| Owner deletes A | Two sessions, two organizations, outstanding requests and mixed assignments. Assert old cookies fail, roles and memberships end, pending work closes and completed work, responses, portfolio and old audit IDs survive. |
| Wrong credentials or authority | Missing CSRF, wrong password, absent confirmation, forged target, staff, superuser, last admin and injected write failure leave A unchanged. Platform deactivation retains the email. Reactivation cannot revive an old session. |
| Reserved address | Active, disabled, suspended and banned states return the same public receipt as a free address. They produce no usable proof. Check normalized variants, disallowed domains, aliases, whitespace and throttle windows. |
| Delivery and proof | Use Django's in-memory outbox. Test worker retry, stale claims, resend, expiry, one-time use, invalid digest, email substitution, malformed proof, weak password retry and absence of credentials in responses and logs. |
| Fresh identity B | Verify a new ID, authenticated cookie session, empty organization list and no inherited permissions. A's private data stays inaccessible after B rejoins. B gains only explicitly approved access. |
| Contention | Use PostgreSQL `TransactionTestCase`, independent connections and synchronization barriers. Race two final submissions, a resend against completion, approval against deletion, and simultaneous deletion by the only two admins. Assert exactly one new identity per email and at least one eligible admin per affected active organization. |
| Migration | Cover enabled, disabled, privileged, pre-aliased and case-colliding legacy rows. Verify counts, referential integrity and rejected illegal flag/status combinations. Repeating backfill never releases an email. |

#### [MODIFY] [backend/apps/users/tests/test_session_security.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_session_security.py)

#### [MODIFY] [backend/apps/users/tests/test_password_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_password_validation.py)

#### [MODIFY] [backend/apps/users/tests/test_global_account_authorization.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_global_account_authorization.py)

Use verified requests in successful registration and weak-password tests. Assert no authenticated session at start, correct CSRF handling on each endpoint, the original `201` cookie contract at completion and rejection of the obsolete public payload. Keep tenant-admin denial tests and platform provisioning coverage. Set up another active admin for successful deactivation and test sole-admin rejection separately.

#### [MODIFY] [backend/apps/organizations/tests/test_analytics_tenant_scoping.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_analytics_tenant_scoping.py)

#### [MODIFY] [backend/apps/organizations/tests/test_join_request_atomic_approval.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_join_request_atomic_approval.py)

#### [MODIFY] [backend/apps/organizations/tests/test_membership_access_guard.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_membership_access_guard.py)

#### [MODIFY] [backend/apps/organizations/tests/test_reactivation_access_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_reactivation_access_validation.py)

#### [MODIFY] [backend/apps/evaluations/tests/test_generation_analytics.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/tests/test_generation_analytics.py)

Update inactive-user fixtures and direct queryset updates to set both fields consistently. Keep role, membership and organization flags independent. Preserve all existing denial assertions.

#### [NEW] [frontend/src/components/__tests__/account-lifecycle.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/account-lifecycle.test.tsx)

#### [MODIFY] [frontend/src/components/__tests__/session-auth.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/session-auth.test.tsx)

Cover accessible confirmation and cancel, error focus, duplicate clicks, stale organization and query state, cross-tab logout, neutral start and resend, expired proof recovery and password correction. Assert that only completion primes the user cache and that old data is absent after navigation.

#### [MODIFY] [backend/IPES/settings_test.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/settings_test.py)

Set the verification and self-deletion switches explicitly in isolated settings. Keep the existing in-memory Django email backend for unit tests and a synthetic application origin. Override any delivery settings inherited from the host before loading production configuration. No SMTP credentials or external calls are needed.

#### [MODIFY] [backend/IPES/settings_e2e.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/settings_e2e.py)

#### [MODIFY] [backend/apps/e2e_support/management/commands/seed_e2e.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/e2e_support/management/commands/seed_e2e.py)

#### [MODIFY] [backend/apps/e2e_support/management/commands/snapshot_e2e.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/e2e_support/management/commands/snapshot_e2e.py)

#### [MODIFY] [frontend/e2e/helpers/database.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/e2e/helpers/database.ts)

#### [MODIFY] [frontend/e2e/specs/auth-and-tenancy.spec.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/e2e/specs/auth-and-tenancy.spec.ts)

Extend the seed command’s scenario allowlist to include `S12` and use its synthetic member for `S12 @expanded`. The retired portfolio scenario keeps its historical ID `S11`. Enable the example.test domain only for the isolated run. Use Django's file mail backend in a run-private directory and execute the delivery command once through the test helper under `IPES.settings_e2e` with the validated run database and ownership token. The test helper reads only the matching synthetic message. No public inbox route or real mail.

Exercise deletion and verified registration through the UI. Capture the old ID and new profile ID. Extend read-only, organization-scoped snapshots to show A's inactive status, closed membership and preserved history. Verify B's empty memberships through the authenticated profile and confirm an old organization request fails. Keep mail files, proof strings and passwords out of attachments. Disable traces and video for this flow, redact navigation URLs in reports and clean up the private mailbox on teardown.

#### [MODIFY] [docs/testing/requirements_traceability_matrix.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements_traceability_matrix.md)

#### [MODIFY] [frontend/scripts/generate-requirements.mjs](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/scripts/generate-requirements.mjs)

#### [MODIFY] [docs/testing/requirements.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements.json)

Map `S12` to `F01-FR01` and a new `F01-FR05` for deletion and verified return. Preserve `F01-FR04`, `F01-NFR02` and `F01-NFR03` coverage. Regenerate the registry from the matrix and criteria. Only claim the behavior actually exercised in the browser.

**Commands for the implementing change** — Run these from the repository root in PowerShell. The Compose service is disposable. Django and Playwright must each provision their own isolated database. Follow [TESTING.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/TESTING.md) and [compose.test.yml](file:///D:/_src/PyCharm%20Projects/IPES/IPES/compose.test.yml) with [test.env.example](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/test.env.example). Use the activated environment for [manage.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/manage.py).

```powershell
docker compose --env-file backend/test.env.example -f compose.test.yml up -d --wait

Set-Location backend
. .\.venv\Scripts\Activate.ps1
python manage.py makemigrations --check --dry-run --settings=IPES.settings_test
python manage.py test apps.users apps.organizations apps.evaluations
python manage.py test
flake8 .

Set-Location ..\frontend
npm run test -- --run
npm run lint
npm run build
node scripts/generate-requirements.mjs
npm run test:requirements
npm run test:e2e:types
npm run test:e2e
$env:IPES_E2E_EXPANDED = '1'
try {
    npm run test:e2e -- --grep=S12
} finally {
    Remove-Item Env:IPES_E2E_EXPANDED
}
```

### Manual verification

1. Use an isolated environment with synthetic addresses and a private test inbox. Sign in as a member in two browsers. Record A's ID, two memberships, completed evaluation and portfolio entry.
2. Cancel deletion, enter a wrong password, and try again as a sole admin. Confirm the messages, keyboard focus and absence of changes. Transfer the role to another active admin and repeat successfully.
3. Confirm both sessions lose access and no cached dashboard returns via Back. Inspect A through authorized administration. Verify the old ID, inactive flag, archived email and historical records.
4. Request a new registration with the original address. Check the neutral receipt and lack of a session. Resend after the countdown. Confirm the earlier link fails and a weak password gives a password-specific error on the valid link.
5. Finish registration with a valid password. Confirm B has a different ID, no organizations and no access to A's data. Retry the consumed link from a signed-out browser. Confirm no extra account appears.
6. Request membership and approve B for one organization. Confirm only the newly approved role is visible and A's historical data remains separate. Repeat the address request for a disabled and a banned user. Neither receives a usable registration link.

**Baseline on 14 December 2026.** At `9a9b4ad`, `python manage.py test` passed all 358 backend tests on isolated PostgreSQL 17.12. `npm run test -- --run` passed 148 frontend tests across 28 files. No feature code or new scenarios were executed for this specification.

**Release evidence** — Record suite results, migration counts, redacted browser evidence, the two distinct synthetic IDs, old-session rejection and mail delivery results. Verify the new behavior with the cases above.
