---
status: proposed
author: Rafael
created: "2026-12-14"
reviewed: "2026-12-18"
reviewed_branch: dev
reviewed_commit: "cb08b91723ac"
supersedes: docs/generated/implementation_plans/20261214/deleted_account_reregistration_plan_rafael.md
summary: "Registration still creates a session immediately. Users retain a single unique email and an active flag, and memberships lack academic terms."
evidence:
  - backend/apps/users/models.py
  - backend/apps/users/views.py
  - backend/apps/organizations/models.py
remaining:
  - "Implement verified registration and dual-email access, academic terms and rollover, alumni history, and guarded deletion with a re-registration cooldown."
---

# Account Lifecycle, Academic Continuity, and Alumni Overhaul

**IPES feature specification and implementation plan** · 14 December 2026 · Rafael

**Original baseline** — `dev` at `9a9b4ad`. **Explicitly supersedes** [deleted_account_reregistration_plan_rafael.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/generated/implementation_plans/20261214/deleted_account_reregistration_plan_rafael.md).

---

## 1. Goal / Executive Summary

Overhaul how user accounts, organizational tenures, and institutional identities live across IPES—from initial onboarding, across multiple academic years and leadership rotations, through graduation and post-graduation portfolio access, to reversible deactivation, guarded voluntary deletion, and cooldown-protected re-registration.

### Why the Current Model and Previous Plan Fall Short

1. **Overloaded `is_active` boolean**: Today, `User.is_active=False` cannot distinguish a voluntarily departed student, a platform-disabled account, a suspended/banned user, or a deleted identity. Similarly, `OrganizationRole.is_active=False` conflates an officer who honorably completed their term with a member who was dismissed.
2. **Loss of multi-year history**: `Membership` enforces `unique_together = ('user_id', 'unit_id', 'position_id')`, and re-approving a returning officer overwrites `date_start`/`date_end` ([join_requests.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/join_requests.py#L150-L162), [memberships.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/memberships.py#L64-L78)). Meanwhile, [analytics.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/views/analytics.py#L65-L68) and [organizations.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/organizations.py#L516-L611) filter on active memberships and active users, causing historical analytics to silently degrade once past officers leave or graduate.
3. **Post-graduation lockout & mailbox revocation**: Once a student leaves an organization or graduates, they currently lose access to their own verified accomplishments and released evaluation results. Worse, CIT-U institutional `@cit.edu` mailboxes may be deactivated after graduation, permanently locking out alumni if IPES only trusts institutional email.
4. **Clean-slate / identity-laundering risk**: The earlier [deleted_account_reregistration_plan_rafael.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/generated/implementation_plans/20261214/deleted_account_reregistration_plan_rafael.md) allowed immediate deletion and immediate re-registration as a brand-new `User` ID `B`. In a peer-evaluation accountability platform, immediate delete-and-rejoin enables dodging active evaluations or resetting a poor history mid-term.

### Architectural Resolution (Four Pillars)

- **Two-Axis Lifecycle Model**: Decouple **Global Account State** (`active`, `alumni`, `deactivated`, `suspended`, `banned`, `pending_deletion`, `deleted`) from **Per-Organization Relationship State** (`Active`, `Alumni`, `Removed`) and **Term-Scoped Memberships**. A student can be `Alumni` in SSG while remaining `Active` in another organization, and later transition to global `alumni` upon graduation.
- **Persistent Organizations with Explicit Academic Terms**: Organizations persist across years via `AcademicTerm` rows (e.g., `AY 2026-2027`) with explicit Admin-driven **Term Rollover** (plus Platform Admin rescue for orphaned orgs) and non-destructive multi-term `Membership` history.
- **Dual-Email Survival & Unified Verified Mail Pipeline**: Sign-up requires verified institutional email (`@cit.edu`); users can link a verified personal email for dual-email sign-in, self-service password reset, and seamless post-graduation survival if `@cit.edu` is revoked.
- **Guarded Voluntary Deletion & Anti-Laundering Cooldown**: Separate routine org exit and reversible self-deactivation (same User ID on return) from rare voluntary deletion. Deletion is blocked during `Active` evaluations and sole-admin locks, uses a **30-day `pending_deletion` grace period**, and enforces a **90-day (or end-of-active-term) re-registration cooldown** via an HMAC-SHA256 email fingerprint before a fresh User ID `B` can be created.

---

## 2. User Review Required (Or Critical Items)

> [!IMPORTANT]
> **Supersession of Previous Plan**: This specification absorbs and replaces [deleted_account_reregistration_plan_rafael.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/generated/implementation_plans/20261214/deleted_account_reregistration_plan_rafael.md). Do not implement the standalone immediate-deletion plan separately; deliver the four phases below in order so verified email, term history, alumni survival, and guarded deletion share one schema and mail pipeline.

> [!WARNING]
> **Breaking Change to Public Registration Contract**: `POST /api/auth/register/` will no longer create a user and session from an unverified email payload. All public sign-ups must verify institutional mailbox ownership via `POST /api/auth/register/start/` -> `/register/complete` -> `POST /api/auth/register/`. Deploy the mail worker (`deliver_account_mail`) and compatible frontend before flipping `IPES_REQUIRE_VERIFIED_SIGNUP=True`.

> [!IMPORTANT]
> **Jailed Authentication for `pending_deletion` Accounts**: To allow users to sign back in and cancel a scheduled deletion during the 30-day grace window, `User.is_active` remains `True` for `{active, alumni, pending_deletion}` and `False` for `{deactivated, suspended, banned, deleted}`. A global DRF permission/middleware guard (`EnforceAccountStatusMiddleware` / permission gate) **must** block `pending_deletion` sessions from every API route except `GET /api/auth/me/`, `POST /api/auth/logout/`, `GET /api/auth/csrf/`, and `POST /api/auth/delete-account/cancel/`.

> [!WARNING]
> **Irreversibility After 30-Day Finalization**: Once `finalize_pending_deletions` runs after `deletion_scheduled_for`, account `A` is permanently archived (`archived-<uuid>@example.invalid`, unusable password, cleared personal email and avatar). Historical evaluation records, aggregate scores, and immutable audit logs continue referencing `A`'s ID (rendering `"Deleted account"` in UI/exports), and a future re-registration after the cooldown creates an isolated User ID `B`.

---

## 3. Open Questions

| Decision | Proposed Default | Owner to Confirm Before Production Cutover |
|---|---|---|
| **Approved institutional domains & normalization** | Default to exact `cit.edu` domain, trim whitespace, lowercase for comparison while keeping dots/plus-tags intact. Legacy non-`cit.edu` accounts keep signing in and linking personal emails; warn them before self-deletion that their legacy address cannot re-register publicly. | Institutional IT / Platform Owner |
| **SMTP provider & worker hosting** | Managed transactional SMTP over TLS (`EMAIL_USE_TLS=True`) with `python manage.py deliver_account_mail` and daily `python manage.py finalize_pending_deletions` running as supervised background processes/cron jobs. | Deployment Owner |
| **HMAC secret management for `EmailCooldown`** | Separate `IPES_EMAIL_HMAC_KEY` environment secret (distinct from `SECRET_KEY` so Django key rotation does not invalidate active cooldowns). Confirm secret provisioning and backup policy. | Deployment Owner |
| **Portfolio PDF export format** | Ship structured JSON/CSV export from `/api/portfolio/personal-history/export/` plus a clean browser print-to-PDF layout in Phase 3; defer server-side PDF rendering (e.g., WeasyPrint) unless official signed certificates are required later. | Product Owner |

---

## 4. Proposed Changes

### 4.0 Canonical Two-Axis State Model & Transition Rules

#### Axis 1 — Global User Account State (`User.account_status`)

```mermaid
stateDiagram-v2
    [*] --> active: Verified @cit.edu registration
    active --> alumni: Self or Platform Admin graduation
    alumni --> active: Re-verify @cit.edu or Platform Admin reinstate
    active --> deactivated: Self-deactivate or Platform Admin
    alumni --> deactivated: Self-deactivate or Platform Admin
    deactivated --> active: Verified self-reactivate or Platform Admin
    deactivated --> alumni: Verified self-reactivate or Platform Admin
    active --> suspended: Platform Superuser
    alumni --> suspended: Platform Superuser
    deactivated --> suspended: Platform Superuser
    active --> banned: Platform Superuser
    alumni --> banned: Platform Superuser
    deactivated --> banned: Platform Superuser
    suspended --> banned: Platform Superuser
    suspended --> deactivated: Platform Superuser lift
    banned --> deactivated: Platform Superuser lift
    active --> pending_deletion: Owner requests deletion (30d grace)
    alumni --> pending_deletion: Owner requests deletion (30d grace)
    pending_deletion --> active: Owner cancels within 30d
    pending_deletion --> alumni: Owner cancels within 30d
    pending_deletion --> deleted: Scheduled finalization (after 30d)
    deleted --> [*]
```

| Global Status | `is_active` | Can Sign In? | What the User Can Do | Email Reservation | Display in Historical Org Records |
|---|---|---|---|---|---|
| `active` | `True` | Yes (institutional or verified personal email) | Full platform access: join/create orgs, participate in active evaluations, manage portfolio, link personal email, graduate, self-deactivate, schedule deletion. | Institutional + personal reserved | Real name + email (scoped) |
| `alumni` | `True` | Yes (institutional or verified personal email) | Read-only historical access: view/export Personal Portfolio across all past orgs, inspect `Alumni` orgs in read-only mode, link/update personal email, re-verify `@cit.edu` to reinstate `active`, self-deactivate, schedule deletion. **Cannot** join/create new orgs or submit active evaluations. | Institutional + personal reserved | Real name + `"Alumni"` badge |
| `pending_deletion` | `True` (jailed) | Yes — **jailed strictly** to `/account/pending-deletion` | View scheduled finalization date, cancel deletion (restoring `previous_status` without auto-restoring org roles), or log out. All other API endpoints return `403 account_pending_deletion`. | Institutional + personal reserved | Real name (historical only) |
| `deactivated` | `False` | No (`400` generic login failure) | If `deactivation_reason='self_request'`, may trigger verified-email self-reactivation (same User ID). If admin-deactivated, must contact a Platform Admin. | Institutional + personal reserved | Real name (inactive) |
| `suspended` | `False` | No (`400` generic login failure) | Must request Platform Superuser review. Lifting moves to `deactivated` first (two-step). | Institutional + personal reserved | Real name (inactive) |
| `banned` | `False` | No (`400` generic login failure) | Permanent restriction unless explicitly lifted by Platform Superuser to `deactivated`. | Institutional + personal reserved | Real name (inactive) |
| `deleted` | `False` | No (terminal, unusable password) | Terminal archival state. Institutional email replaced by `archived-<uuid>@example.invalid`; personal email & avatar cleared. Cooldown (`90d` or end of active term) enforced via `EmailCooldown` HMAC before a fresh User ID `B` can register. | Released after cooldown | `"Deleted account"`, empty contact email |

#### Axis 2 — Per-Organization Relationship & Term Membership State

| Entity | Field / Status | Semantics & Visibility |
|---|---|---|
| `AcademicTerm` | `Upcoming` / `Active` / `Closed` | Scoped per `Organization`. Partial unique constraint enforces at most one `Active` term per active org. New `Membership`, `EvaluationForm`, and `Accomplishment` rows bind to the org's `Active` term. |
| `OrganizationRole` | `Active` (`is_active=True`) | Active officer or Admin in the org. Appears in Active Organizations switcher; full role-scoped read/write access. |
| `OrganizationRole` | `Alumni` (`is_active=False`) | Honorably completed tenure via Term Rollover, graduation, or explicit Alumni transition. Appears in **Past Organizations (Alumni — Read-Only)** switcher AND Personal Portfolio. Can view own past accomplishments, released results, and past terms—never current roster, active forms, or admin actions. |
| `OrganizationRole` | `Removed` (`is_active=False`) | Explicitly removed/dismissed by an Org Admin. **Hidden** from org switcher and denied org-scoped endpoints (`403`). **Retains** personal read-only access to their own past verified accomplishments and released evaluation summaries via the cross-org `/api/portfolio/personal-history/` endpoint. |
| `Membership` | `Active` / `Completed` / `Ended` | Unique per `(user_id, unit_id, position_id, term)`. Returning to the same position in a new `AcademicTerm` creates a **new row**, preserving exact multi-year tenure history. |

#### Deletion & Cooldown Re-Registration Sequence

```mermaid
sequenceDiagram
    actor Student
    participant UI as IPES SPA
    participant API as Django API
    participant DB as PostgreSQL
    participant Worker as Account Mail and Finalizer
    Student->>UI: Request account deletion with password
    UI->>API: POST /api/auth/delete-account/
    API->>DB: Lock user and orgs, check sole-admin and active evaluations
    DB-->>API: Set pending_deletion (now + 30d), close active roles, bump session_version
    API-->>UI: 200 with deletion_scheduled_for
    Worker-->>Student: Send deletion notice to institutional and personal emails
    Note over Student,Worker: Within 30 days, Student may log in (jailed) and cancel
    Worker->>DB: finalize_pending_deletions (after 30d)
    DB-->>Worker: Store HMAC in EmailCooldown (90d), archive email, wipe personal email and avatar, set deleted
    Note over Student,Worker: After cooldown expires
    Student->>UI: Start fresh registration with @cit.edu
    UI->>API: POST /api/auth/register/start/
    API->>DB: Verify no active reservation and no active EmailCooldown
    API-->>UI: 202 neutral response
    Worker-->>Student: Send one-time registration link
    Student->>UI: Complete registration
    UI->>API: POST /api/auth/register/
    API->>DB: Consume token, create fresh User ID B, log audit flag
    API-->>UI: 201 new session and empty org selector
```

---

### Phase 1: Core Account Identity, States, Dual Email & Verified Auth Pipeline

Target repository versions: Django `>=6.1.4,<6.2` ([requirements.txt](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/requirements.txt)), Mantine `9.8.1` ([package.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/package.json)), PostgreSQL 17. Zero new third-party runtime dependencies.

#### Backend — Data Model & Migrations (`apps.users`)

##### [MODIFY] [backend/apps/users/models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/models.py)

Add lifecycle, dual-email, and session-invalidation fields to `User`:

| Field | Type / Constraints | Purpose |
|---|---|---|
| `account_status` | `CharField(max_length=24, choices=AccountStatus.choices, default='active')` | Global state: `active`, `alumni`, `pending_deletion`, `deactivated`, `suspended`, `banned`, `deleted`. |
| `previous_status` | `CharField(max_length=24, choices=[('active','Active'),('alumni','Alumni')], null=True, blank=True)` | Remembers whether to restore `active` or `alumni` on self-reactivation or deletion cancellation. |
| `status_changed_at` | `DateTimeField(null=True, blank=True)` | Timestamp of last global state transition. |
| `deactivation_reason` | `CharField(max_length=32, null=True, blank=True)` | Controlled enum: `self_request`, `admin_action`, `restriction_lifted`, `legacy_inactive`. |
| `graduated_at` | `DateTimeField(null=True, blank=True)` | Timestamp when account moved to global `alumni`. |
| `deletion_requested_at` | `DateTimeField(null=True, blank=True)` | Timestamp when `pending_deletion` started. |
| `deletion_scheduled_for` | `DateTimeField(null=True, blank=True)` | Finalization deadline (`deletion_requested_at + 30 days`). |
| `deleted_at` | `DateTimeField(null=True, blank=True)` | Terminal archival timestamp. |
| `deletion_reason` | `CharField(max_length=32, null=True, blank=True)` | Controlled enum: `owner_request`, `privacy_erasure`. |
| `email_verified_at` | `DateTimeField(null=True, blank=True)` | Verified institutional email timestamp (left `NULL` on legacy backfill—never fabricated). |
| `personal_email` | `EmailField(null=True, blank=True)` | Optional secondary/alumni email; case-insensitive partial unique index when non-null; rejects institutional domains and `example.invalid`. |
| `personal_email_verified_at` | `DateTimeField(null=True, blank=True)` | Required before `personal_email` can sign in or receive password resets. |
| `preferred_contact_email` | `CharField(max_length=16, choices=[('institutional','Institutional'),('personal','Personal')], default='institutional')` | Auto-switches to `personal` on graduation if `personal_email_verified_at` is set. |
| `session_version` | `PositiveIntegerField(default=0)` | Mixed into `get_session_auth_hash()` when `> 0` (preserving exact Django hash at `0` so existing sessions survive migration). |

- Add DB `CheckConstraint`s enforcing:
  - `account_status` in allowed choices.
  - `is_active=True` iff `account_status in ('active', 'alumni', 'pending_deletion')`.
  - `deletion_scheduled_for` non-null iff `account_status == 'pending_deletion'`.
  - `deleted_at` and `deletion_reason` non-null iff `account_status == 'deleted'`.
  - `personal_email_verified_at` null whenever `personal_email` is null.
- Add case-insensitive functional unique index on `Lower('email')` for approved institutional domains and `Lower('personal_email')` where `personal_email IS NOT NULL`.
- Add `display_name_for_history()` and `contact_email_for_history()` helpers on `User` returning `"Deleted account"` / `""` when `account_status == 'deleted'`.
- Add new supporting models in `apps.users.models`:
  - `AccountEmailAction`: Unified token/queue table for `registration`, `password_reset`, `link_personal_email`, `alumni_reinstate`, and `self_reactivate`. Stores `action_type`, `normalized_email`, `delivery_email`, optional nullable `user` FK (null for `registration`), `generation`, `queue_state` (`queued`/`claimed`/`sent`/`failed`/`consumed`/`invalidated`), `claimed_at`, `attempt_count`, unique nullable `token_digest` (SHA-256 of 32 random bytes), `expires_at`, `consumed_at`, `created_at`. Never stores plaintext tokens or passwords.
  - `AccountNotificationOutbox`: Database-backed queue for transactional non-token notices (graduation confirmation, deletion scheduled, 7-day deletion reminder, deletion finalized, personal email linked alert).
  - `EmailCooldown`: Stores `email_hmac` (64-char hex HMAC-SHA256 of normalized institutional email, indexed), `cooldown_until`, `source_user` (nullable FK `User`, `SET_NULL`, platform audit only), `cleared_by` (nullable FK `User`, `SET_NULL`), `cleared_at`, `clear_reason`.
  - `AuthThrottleBucket`: PostgreSQL-backed atomic rate-limit counter table keyed by `(scope, key_hash, window_start)` so throttling works consistently across Gunicorn workers without Redis.

##### [NEW] [backend/apps/users/migrations/0006_account_lifecycle_expand.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0006_account_lifecycle_expand.py)

Add nullable `account_status`, dual-email/session/lifecycle fields, and the four supporting tables (`AccountEmailAction`, `AccountNotificationOutbox`, `EmailCooldown`, `AuthThrottleBucket`) after [0005_alter_user_display_picture.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0005_alter_user_display_picture.py).

##### [NEW] [backend/apps/users/migrations/0007_backfill_account_status.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0007_backfill_account_status.py)

Batched historical-model data migration: sets `account_status='active'` where `is_active=True`, and `account_status='deactivated'`, `deactivation_reason='legacy_inactive'` where `is_active=False`. Preserves all IDs, passwords, emails, and relationships. Detects and fails fast on normalized institutional-email collisions so operators resolve conflicts manually without silently merging identities.

##### [NEW] [backend/apps/users/migrations/0008_account_lifecycle_constraints.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/migrations/0008_account_lifecycle_constraints.py)

Enforce non-null `account_status` (default `'active'`), state/flag equivalence `CheckConstraint`s, and scoped case-insensitive unique indexes.

#### Backend — Email Pipeline, Auth & Services (`apps.users`, `IPES`)

##### [NEW] [backend/apps/users/email_policy.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/email_policy.py)

Centralize institutional domain matching (`IPES_REGISTRATION_DOMAINS`, default `['cit.edu']`), email normalization (trim + lowercase on approved domains), reserved-domain rejection (`example.invalid`), dual-email lookup (`find_user_by_login_email`), and `compute_email_hmac()` using `IPES_EMAIL_HMAC_KEY`.

##### [NEW] [backend/apps/users/email_actions.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/email_actions.py)

Implement the shared atomic issuance, throttling, verification, consumption, and invalidation service for all 5 `AccountEmailAction` flows:
- `start_registration(email, ip)` -> `202` neutral receipt; suppresses send if reserved by any non-deleted user or blocked by an active `EmailCooldown`; 15-min token in URL fragment `/register/complete#<token>`.
- `complete_registration(token, first_name, last_name, password)` -> locks request, verifies digest/expiry/reservation/cooldown, creates fresh `active` User with `email_verified_at=now`, marks token consumed, invalidates competing generations, logs audit (`re_registered_after_deletion` flag if expired cooldown existed).
- `start_password_reset(email, ip)` -> accepts either institutional or verified personal email; returns neutral `202`; blocks `suspended`, `banned`, `deleted`, and admin-deactivated users; sends 15-min link to `/reset-password#<token>`.
- `complete_password_reset(token, new_password)` -> validates Django password validators, sets password, increments `session_version`, consumes token, logs `user.password_reset`.
- `start_link_personal_email(user, personal_email)` & `confirm_link_personal_email(token)` -> validates personal email is not an institutional domain or already taken, sends 30-min verification link to the personal address, and queues a security alert to the institutional email upon linking.
- `start_self_reactivation(email, ip)` & `complete_self_reactivation(token)` -> only for `deactivated` accounts with `deactivation_reason='self_request'`; restores `previous_status` (`active` or `alumni`) on the **same User ID** without restoring org memberships.
- `start_alumni_reinstatement(user)` & `complete_alumni_reinstatement(token)` -> for global `alumni` accounts returning to school; sends 15-min verification link strictly to their institutional `@cit.edu` address; transitions `alumni -> active`.
- `invalidate_pending_actions(normalized_email=None, user=None)` -> called on every email claim, email change, password change, or status disablement.

##### [NEW] [backend/apps/users/middleware.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/middleware.py)

Add `AccountLifecycleGuardMiddleware` (placed immediately after `AuthenticationMiddleware` in `settings.py`): if `request.user.is_authenticated` and `request.user.account_status == 'pending_deletion'`, allow only `/api/auth/me/`, `/api/auth/logout/`, `/api/auth/csrf/`, and `/api/auth/delete-account/cancel/`; reject all other `/api/` requests with `403` and `{'code': 'account_pending_deletion', 'deletion_scheduled_for': ...}`.

##### [NEW] [backend/apps/users/management/commands/deliver_account_mail.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/management/commands/deliver_account_mail.py)

Database-backed delivery worker (`--once` and polling daemon mode) processing both `AccountEmailAction` and `AccountNotificationOutbox`. Claims rows in short transactions, rechecks generation/eligibility, sends via Django SMTP outside locks, recovers stale claims, caps retries at 3 with exponential backoff, and purges consumed/expired tokens after 24 hours. Never logs tokens or plaintext recipient addresses.

##### [MODIFY] [backend/apps/users/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/serializers.py)

- Update `UserSerializer` to expose `account_status`, `email_verified_at`, `personal_email`, `personal_email_verified_at`, `preferred_contact_email`, `graduated_at`, `deletion_scheduled_for`, and split `memberships` (active) + `past_organizations` (`Alumni` org summaries, read-only).
- Update `LoginSerializer` to authenticate by either normalized `email` or normalized verified `personal_email`, rejecting `deactivated`/`suspended`/`banned`/`deleted` with the generic `'Invalid email or password'` message.
- Add dedicated serializers for `RegistrationStartSerializer`, `RegistrationCompleteSerializer`, `PasswordResetStartSerializer`, `PasswordResetCompleteSerializer`, `PersonalEmailLinkSerializer`, `TokenConfirmSerializer`, `SelfDeactivateSerializer`, `DeleteAccountRequestSerializer`, `GraduateAccountSerializer`.
- Make all lifecycle fields read-only on `UserProfileUpdateSerializer` and `UserViewSet` general updates.

##### [MODIFY] [backend/apps/users/views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/views.py)

Add CSRF-protected actions to `AuthViewSet` (all `never_cache`):

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/auth/register/start/` | Anonymous | Request verified `@cit.edu` registration link (`202` neutral). |
| `POST /api/auth/register/` | Anonymous | Complete registration with verification token + name + password (`201` + session). |
| `POST /api/auth/password-reset/start/` | Anonymous | Request password reset to institutional or verified personal email (`202` neutral). |
| `POST /api/auth/password-reset/confirm/` | Anonymous | Set new password and bump `session_version` (`200`). |
| `POST /api/auth/reactivate/start/` | Anonymous | Request self-reactivation link for self-deactivated accounts (`202` neutral). |
| `POST /api/auth/reactivate/confirm/` | Anonymous | Restore self-deactivated account to `previous_status` (`200`). |
| `POST /api/auth/personal-email/start/` | Authenticated (`active`/`alumni`) | Link/change personal email and send verification link (`202`). |
| `POST /api/auth/personal-email/confirm/` | Authenticated or token-bound | Verify and activate `personal_email` (`200`). |
| `DELETE /api/auth/personal-email/` | Authenticated (`active`/`alumni`) | Unlink personal email (requires password; blocked for `alumni` if they opt to keep personal email as primary unless confirmed). |
| `POST /api/auth/graduate/` | Authenticated (`active`) | Self-service graduation (`active -> alumni`). |
| `POST /api/auth/reinstate/start/` | Authenticated (`alumni`) | Send `@cit.edu` re-verification link for returning students (`202`). |
| `POST /api/auth/reinstate/confirm/` | Authenticated (`alumni`) | Re-verify `@cit.edu` and transition `alumni -> active` (`200`). |
| `POST /api/auth/deactivate-account/` | Authenticated (`active`/`alumni`) | Reversible self-deactivation (password + confirmation; sole-admin & active-eval guards; `204` + logout). |
| `POST /api/auth/delete-account/` | Authenticated (`active`/`alumni`) | Schedule 30-day `pending_deletion` (password + confirmation; sole-admin & active-eval guards; `200`). |
| `POST /api/auth/delete-account/cancel/` | Authenticated (`pending_deletion`) | Cancel scheduled deletion within 30 days and restore `previous_status` (`200`). |

##### [MODIFY] [backend/apps/users/admin.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/admin.py)

Disable physical deletion (including bulk delete). Restrict global status transitions (`deactivate`, `suspend`, `ban`, `lift_restriction`, `reactivate`, `graduate_users`, `reinstate_alumni`, `clear_email_cooldown`) to Platform Superusers with explicit reason, sole-admin safety check, and `AuditLog` writes. Prevent direct raw edits to `is_active`, `account_status`, `deleted_at`, and `archived-*@example.invalid` rows.

##### [MODIFY] [backend/IPES/settings.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/settings.py)

##### [MODIFY] [backend/IPES/api.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/api.py)

##### [MODIFY] [sample.env](file:///D:/_src/PyCharm%20Projects/IPES/IPES/sample.env)

Add `AccountLifecycleGuardMiddleware`, configure `IPES_REGISTRATION_DOMAINS`, `IPES_PUBLIC_APP_ORIGIN`, `IPES_EMAIL_HMAC_KEY`, `IPES_DELETION_GRACE_DAYS=30`, `IPES_RE_REGISTRATION_COOLDOWN_DAYS=90`, `IPES_REQUIRE_VERIFIED_SIGNUP`, `IPES_ALLOW_SELF_DELETE`, SMTP TLS settings, and fail-closed startup check (reject `IPES_ALLOW_SELF_DELETE=True` when `IPES_REQUIRE_VERIFIED_SIGNUP=False` or `IPES_EMAIL_HMAC_KEY` is missing).

##### [MODIFY] [backend/apps/audit/utils.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/utils.py)

Add `AuditActions` constants: `USER_PASSWORD_RESET`, `USER_PERSONAL_EMAIL_LINKED`, `USER_PERSONAL_EMAIL_REMOVED`, `USER_GRADUATED`, `USER_REINSTATED`, `USER_SELF_DEACTIVATED`, `USER_SELF_REACTIVATED`, `USER_SUSPENDED`, `USER_BANNED`, `USER_RESTRICTION_LIFTED`, `USER_DELETION_SCHEDULED`, `USER_DELETION_CANCELLED`, `USER_DELETED`, `EMAIL_COOLDOWN_CLEARED`, `TERM_CREATED`, `TERM_ROLLED_OVER`, `ORG_MEMBER_GRADUATED_ALUMNI`, `ORG_MEMBER_REMOVED`, `ORG_ADMIN_RESCUED`. Never write plaintext passwords, verification tokens, or original-to-alias email mappings in audit strings.

---

### Phase 2: Academic Terms, Multi-Year Membership History & Rollover Governance

#### Backend — Schema & Migrations (`apps.organizations`, `apps.evaluations`, `apps.portfolio`)

##### [MODIFY] [backend/apps/organizations/models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/models.py)

1. **New `AcademicTerm` model**:
   - `organization` (FK `Organization`, CASCADE, `related_name='terms'`)
   - `name` (`CharField(max_length=100)`, e.g., `"AY 2026-2027"`)
   - `start_date` (`DateField`), `end_date` (`DateField(null=True, blank=True)`)
   - `status` (`TextChoices`: `Upcoming`, `Active`, `Closed`)
   - `closed_at` (`DateTimeField(null=True, blank=True)`), `closed_by` (FK `User`, `SET_NULL`, null=True)
   - Constraints: `UniqueConstraint(fields=['organization', 'name'])`, `CheckConstraint(end_date >= start_date)`, and partial `UniqueConstraint(fields=['organization'], condition=Q(status='Active'), name='one_active_term_per_org')`.
2. **Update `OrganizationRole`**:
   - Add `Status(TextChoices)`: `ACTIVE = 'Active'`, `ALUMNI = 'Alumni'`, `REMOVED = 'Removed'`.
   - Add `status` (`CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)`), `status_changed_at` (`DateTimeField(null=True, blank=True)`), `ended_term` (FK `AcademicTerm`, `SET_NULL`, null=True).
   - Add `CheckConstraint` keeping `is_active == (status == 'Active')` in lockstep.
3. **Update `Membership`**:
   - Add `term` (FK `AcademicTerm`, `PROTECT`, `related_name='memberships'`, non-null after backfill).
   - Add `Status(TextChoices)`: `ACTIVE = 'Active'`, `COMPLETED = 'Completed'`, `ENDED = 'Ended'`.
   - Add `status` (`CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)`).
   - Replace `unique_together = ('user_id', 'unit_id', 'position_id')` with `UniqueConstraint(fields=['user_id', 'unit_id', 'position_id', 'term'], name='membership_unique_per_term')` and `CheckConstraint` enforcing `is_active == (status == 'Active')`.
   - Validate in `clean()` that `term.organization_id == unit_id.organization_id_id`.

##### [NEW] [backend/apps/organizations/migrations/0018_academic_terms_and_role_states.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/migrations/0018_academic_terms_and_role_states.py)

##### [NEW] [backend/apps/organizations/migrations/0019_backfill_terms_and_role_states.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/migrations/0019_backfill_terms_and_role_states.py)

##### [NEW] [backend/apps/organizations/migrations/0020_term_membership_constraints.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/migrations/0020_term_membership_constraints.py)

Expand after [0017_domain_constraints.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/migrations/0017_domain_constraints.py): create one initial `AcademicTerm` per existing `Organization` from `period_year_start`/`period_year_end`, link existing `Membership` rows to that term, map active `OrganizationRole`/`Membership` rows to `Active` and inactive rows to `Alumni` (for closed orgs) or `Removed`/`Ended` (for individual inactive rows), then enforce non-null `term`, per-term uniqueness, and status/flag constraints.

##### [MODIFY] [backend/apps/evaluations/models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/models.py)

##### [NEW] [backend/apps/evaluations/migrations/0012_evaluation_form_term.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/migrations/0012_evaluation_form_term.py)

##### [MODIFY] [backend/apps/portfolio/models.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/models.py)

##### [NEW] [backend/apps/portfolio/migrations/0009_accomplishment_term.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/migrations/0009_accomplishment_term.py)

Add nullable `term` FK (`AcademicTerm`, `SET_NULL`) to `EvaluationForm` and `Accomplishment`, backfilled to each organization's initial term and auto-set to the active term on creation.

#### Backend — Rollover Service, Lock Ordering & Analytics Fix

##### [NEW] [backend/apps/organizations/lifecycle.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/lifecycle.py)

Centralize atomic organization & term transitions with strict deadlock-free lock order (**Users in ascending ID order -> Organizations in ascending ID order -> AcademicTerms -> OrganizationRoles -> Memberships -> JoinRequests**):
- `rollover_organization_term(org_id, actor, new_term_data, continuing_members, graduating_user_ids, force_cancel_active_forms=False)`:
  - Rejects if any `EvaluationForm` in the closing term is still `Active` unless `force_cancel_active_forms=True` (default blocks so admins release results first).
  - Requires at least one active `Admin` in `continuing_members` (or explicitly promoted).
  - Transitions outgoing `OrganizationRole` rows to `Alumni` (`is_active=False`, `ended_term=closing_term`) and outgoing `Membership` rows to `Completed` (`is_active=False`, `date_end=max(today, date_start)`).
  - Closes old `AcademicTerm`, creates/activates new `AcademicTerm`, syncs `Organization.period_year_start`/`period_year_end`, and creates fresh `Active` `Membership` rows bound to the new term for continuing officers (preserving prior term rows untouched!).
  - For users flagged in `graduating_user_ids`, queues a friendly `AccountNotificationOutbox` email prompting them to link a personal email and transition to global `Alumni`.
  - Allows Platform Superusers to execute **orphaned org rescue** if an org has zero active admins remaining.
- `transition_member_to_alumni(org_id, target_user_id, actor)` vs. `remove_member_from_organization(org_id, target_user_id, actor)`: cleanly distinguishes honorable departure (`OrganizationRole.Status.ALUMNI`, `Membership.Status.COMPLETED`) from removal (`OrganizationRole.Status.REMOVED`, `Membership.Status.ENDED`), both cancelling pending/in-progress assignments on non-released forms.

##### [NEW] [backend/apps/organizations/views/terms.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/terms.py)

Add `AcademicTermViewSet` (list/retrieve for `Active` and `Alumni` members; create/update for org Admins) and register under [backend/apps/organizations/urls.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/urls.py).

##### [MODIFY] [backend/apps/organizations/views/organizations.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/organizations.py)

##### [MODIFY] [backend/apps/organizations/views/memberships.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/memberships.py)

##### [MODIFY] [backend/apps/organizations/views/join_requests.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/views/join_requests.py)

##### [MODIFY] [backend/apps/organizations/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/serializers.py)

##### [MODIFY] [backend/apps/organizations/signals.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/signals.py)

- Auto-create initial `AcademicTerm` when creating a new `Organization`.
- Block global `alumni` accounts from `join_by_code`, `OrganizationViewSet.create`, and `JoinRequest.approve` (`403` explaining they must re-verify `@cit.edu` to reinstate student status first).
- Expose `POST /api/organizations/organizations/{id}/rollover-term/`, `POST /api/organizations/organizations/{id}/mark-member-alumni/`, and update `remove-member` to set `status='Removed'`.
- Bind new `Membership` rows to the org's `Active` term (never overwriting a closed term's historical row!).
- Update `analytics_summary` and `unit_completion_stats` to accept optional `?term_id=` (defaulting to active term) and query memberships belonging to that term without dropping graduated/alumni users via `user_id__is_active=True`.
- Scope [signals.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/signals.py) auto-assignment to `EvaluationForm`s in the same `term` (or untagged active forms) and active `account_status='active'` users only.

##### [MODIFY] [backend/apps/evaluations/views/analytics.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/views/analytics.py)

Fix `compute_form_analytics` so evaluatee unit labels resolve from `Membership` rows matching `form.term` (falling back to date-overlapping memberships in that org) rather than `Membership.is_active=True`, and use `User.display_name_for_history()` so deleted accounts render as `"Deleted account"` while alumni keep their real names.

---

### Phase 3: Alumni Survival, Personal Leadership Portfolio & Read-Only Org Access

#### Backend — Historical Access & Cross-Org Portfolio

##### [MODIFY] [backend/apps/organizations/access.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/access.py)

Add `readable_historical_organization(request)` alongside `active_organization(request)`:
- `active_organization(request)` continues requiring `OrganizationRole(status='Active')`, `Organization(is_active=True)`, and `request.user.account_status == 'active'`.
- `readable_historical_organization(request)` permits `OrganizationRole(status__in=['Active', 'Alumni'])` (including archived organizations) for read-only (`GET`/`HEAD`/`OPTIONS`) personal history views only. Explicitly rejects `OrganizationRole(status='Removed')` (`403`).

##### [NEW] [backend/apps/portfolio/views/personal_history.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/views/personal_history.py)

Add org-header-free personal archive endpoints (available to both `active` and `alumni` global users, including users with 0 active orgs and users who were `Removed` from an org):
- `GET /api/portfolio/personal-history/`: Returns authenticated user's complete leadership timeline across all organizations and `AcademicTerm`s (`Active`, `Alumni`, `Removed` tenures), all of their own `Accomplishment` records (highlighting `Verified` count), and all `Released` evaluation aggregate scores where they were the `evaluatee_id` (strictly anonymized—never exposing evaluator identities or individual responses).
- `GET /api/portfolio/personal-history/export/?format=json|csv`: Exports the same verified leadership record using `sanitize_csv_cell` from [utils.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/utils.py#L66-L88).

##### [MODIFY] [backend/apps/portfolio/urls.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/urls.py)

##### [MODIFY] [backend/apps/portfolio/views/accomplishments.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/views/accomplishments.py)

##### [MODIFY] [backend/apps/evaluations/views/assignments.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/views/assignments.py)

- Allow `readable_historical_organization` on `GET /api/evaluations/assignments/my_performance/` and read-only own `GET /api/portfolio/accomplishments/my/` so `Alumni` org entries work seamlessly in read-only mode while blocking any `POST`/`PUT`/`PATCH`/`DELETE` mutations (`403`).

##### [MODIFY] [backend/apps/audit/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/serializers.py)

##### [MODIFY] [backend/apps/audit/views.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/audit/views.py)

##### [MODIFY] [backend/apps/evaluations/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/serializers.py)

##### [MODIFY] [backend/apps/portfolio/serializers.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/serializers.py)

Route user display names and emails through `User.display_name_for_history()` and `User.contact_email_for_history()`. Preserve historical audit action strings untouched; never correlate archived email strings to a newly registered User ID `B`.

---

### Phase 4: Guarded Deactivation, Pending-Deletion Grace Period & Finalization

#### Backend — Global Lifecycle Service & Finalizer

##### [NEW] [backend/apps/users/account_lifecycle.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/account_lifecycle.py)

Implement centralized, row-locked lifecycle transitions (using consistent lock ordering: target `User` -> affected `Organization`s in ascending ID order -> `OrganizationRole`s -> `Membership`s -> `JoinRequest`s):

1. `graduate_user(target_user, actor, request=None)`:
   - Checks sole-admin invariant across all active orgs (returns `409` if user is the last active Admin of any active org).
   - Blocks self-graduation if the user has pending/in-progress assignments on an `Active` evaluation form (returns `409 active_evaluations_blocking`).
   - Transitions all active `OrganizationRole`s to `Alumni` and active `Membership`s to `Completed`, cancels any non-completed assignments on non-released forms, rejects pending `JoinRequest`s, sets `account_status='alumni'`, `graduated_at=now`, switches `preferred_contact_email='personal'` if a verified personal email exists, queues graduation confirmation mail, writes global + per-org audit logs.
2. `self_deactivate_account(user, current_password, request=None)`:
   - Rejects staff/superusers (`403`), sole active org admins (`409`), and users participating in an `Active` evaluation form (`409`).
   - Saves `previous_status = user.account_status`, sets `account_status='deactivated'`, `is_active=False`, `deactivation_reason='self_request'`, increments `session_version`, closes active org roles (`Alumni` if retiring cleanly or inactive) and pending join requests, cancels non-completed assignments, invalidates pending tokens, writes audit logs, and logs out current session. Keeps institutional & personal emails reserved for same-ID self-reactivation.
3. `schedule_account_deletion(user, current_password, confirm_delete, request=None)`:
   - Rate-limits password attempts via `AuthThrottleBucket`.
   - Rejects staff/superusers (`403`), sole active org admins (`409`), and users with any assignment (as evaluator or evaluatee) in an `Active` unreleased `EvaluationForm` (`409 active_evaluations_blocking`).
   - Under lock: saves `previous_status = user.account_status`, sets `account_status='pending_deletion'`, `deletion_requested_at=now`, `deletion_scheduled_for=now + 30 days`, increments `session_version` (invalidating all other browsers), closes active org roles/memberships, rejects pending join requests, cancels non-completed assignments, invalidates pending tokens, writes audit logs, queues deletion-scheduled notification (to both institutional & verified personal emails), and refreshes current session into the jailed `pending_deletion` state (or logs out cleanly with clear confirmation UI).
4. `cancel_scheduled_deletion(user, request=None)`:
   - Requires `account_status == 'pending_deletion'` and `now < deletion_scheduled_for`.
   - Restores `account_status = user.previous_status or 'active'`, clears `deletion_requested_at`/`deletion_scheduled_for`, writes `user.deletion_cancelled` audit log. Does **not** auto-restore closed org roles/memberships (prevents race/abuse; `active` users rejoin via normal approval).
5. `finalize_single_pending_deletion(user_id)`:
   - Locks `User`, rechecks `account_status == 'pending_deletion'` and `now >= deletion_scheduled_for`.
   - Computes `email_hmac = compute_email_hmac(user.email)` and upserts `EmailCooldown(email_hmac=email_hmac, cooldown_until=max(now + 90 days, latest_org_active_term_end), source_user=user)`.
   - Replaces `user.email` with `archived-<uuid4().hex>@example.invalid`, clears `email_verified_at`, `personal_email`, `personal_email_verified_at`, schedules avatar deletion on commit, removes groups/user_permissions, calls `user.set_unusable_password()`, increments `session_version`, sets `account_status='deleted'`, `is_active=False`, `deleted_at=now`, `deletion_reason='owner_request'`, invalidates all pending email actions, queues final confirmation email (captured into outbox *before* clearing address, without storing plaintext address on `User` or `AuditLog`), and writes `user.deleted` audit event.
6. `platform_set_account_status(target_user, new_status, reason, actor, request=None)`:
   - Handles Platform Superuser `deactivated`, `suspended`, `banned`, `restriction_lifted` (to `deactivated`), and `reactivated` transitions with sole-admin guard, `session_version` bump, and full audit trail.

##### [NEW] [backend/apps/users/management/commands/finalize_pending_deletions.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/management/commands/finalize_pending_deletions.py)

Idempotent batch command (run daily via cron/scheduler; supports `--dry-run` and `--send-reminders`):
- Sends a 7-day reminder notification to accounts where `deletion_scheduled_for` is within 7 days and reminder not yet sent.
- Finalizes all `pending_deletion` accounts past `deletion_scheduled_for` using `finalize_single_pending_deletion`.
- Purges expired `EmailCooldown` rows only after retention window (or keeps expired rows inert for audit metrics).

---

### Frontend Changes (React 18 + Mantine 9 + React Hook Form + Zod)

#### Auth, Recovery & Account Lifecycle Routes

##### [MODIFY] [frontend/src/lib/api.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/lib/api.ts)

- Exclude `/auth/password-reset`, `/auth/reactivate`, `/auth/personal-email`, `/auth/graduate`, `/auth/reinstate`, `/auth/deactivate-account`, `/auth/delete-account`, and `/portfolio/personal-history` from `X-Organization-Id` header injection.
- Reset CSRF cache on auth state transitions and handle `204 No Content` safely without JSON parsing.
- Add global `account_pending_deletion` (`403`) response handling so any stale tab immediately redirects to `/account/pending-deletion`, plus same-origin `BroadcastChannel` sign-out sync (carrying no PII).

##### [MODIFY] [frontend/src/hooks/useUsers.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useUsers.ts)

##### [MODIFY] [frontend/src/hooks/useOrganizations.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/useOrganizations.ts)

##### [MODIFY] [frontend/src/hooks/usePortfolio.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/hooks/usePortfolio.ts)

Add typed TanStack Query hooks & mutations for:
- `useStartRegistration`, `useCompleteRegistration`, `useStartPasswordReset`, `useConfirmPasswordReset`, `useStartSelfReactivation`, `useConfirmSelfReactivation`
- `useLinkPersonalEmail`, `useConfirmPersonalEmail`, `useUnlinkPersonalEmail`, `useGraduateAccount`, `useStartAlumniReinstatement`, `useConfirmAlumniReinstatement`
- `useSelfDeactivateAccount`, `useScheduleAccountDeletion`, `useCancelScheduledDeletion`
- `useAcademicTerms`, `useRolloverTerm`, `useMarkMemberAlumni`
- `usePersonalHistory` (cross-org portfolio + export helper)

##### [MODIFY] [frontend/src/pages/Register.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/Register.tsx)

##### [NEW] [frontend/src/pages/CompleteRegistration.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/CompleteRegistration.tsx)

##### [NEW] [frontend/src/pages/ForgotPassword.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/ForgotPassword.tsx)

##### [NEW] [frontend/src/pages/ResetPassword.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/ResetPassword.tsx)

##### [NEW] [frontend/src/pages/PendingDeletionGate.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/PendingDeletionGate.tsx)

- `/register`: Email-only institutional sign-up start with neutral `202` receipt and resend cooldown timer.
- `/register/complete` and `/reset-password`: Read `#<token>` once into React state and immediately strip the fragment via `window.history.replaceState`; validate names/password with Zod + React Hook Form; never store tokens in `localStorage` or query keys.
- `/account/pending-deletion`: Dedicated jailed view displaying exact deletion date, consequences, **"Cancel Deletion & Restore Account"** action, and **"Sign Out"** action.

##### [MODIFY] [frontend/src/pages/Login.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/Login.tsx)

Update email label/copy to accept either Institutional or linked Personal email, add **"Forgot password?"** link and **"Reactivate a deactivated account?"** link, and route `pending_deletion` logins directly to `/account/pending-deletion`.

#### Alumni Portal, Selector, Account Security & Admin Term Rollover

##### [MODIFY] [frontend/src/pages/SelectOrganization.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/SelectOrganization.tsx)

- Display **Active Organizations** and **Past Organizations (Alumni — Read-Only)** separately.
- Add prominent **"My Leadership Portfolio & History"** CTA (always accessible, even with 0 active orgs).
- When `user.account_status === 'alumni'`, display a **"Graduated / Alumni Account"** badge, hide Join/Create Org buttons, and offer a **"Returning Student? Re-verify @cit.edu"** action.
- Add an **"Account & Security"** link next to Edit Profile.

##### [NEW] [frontend/src/pages/PersonalPortfolio.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/PersonalPortfolio.tsx)

##### [NEW] [frontend/src/pages/AccountSettings.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/AccountSettings.tsx)

##### [NEW] [frontend/src/components/DeleteAccountDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/DeleteAccountDialog.tsx)

##### [NEW] [frontend/src/components/GraduateAccountDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/GraduateAccountDialog.tsx)

##### [NEW] [frontend/src/components/TermRolloverDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/TermRolloverDialog.tsx)

##### [MODIFY] [frontend/src/components/ProfileEditorDialog.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/ProfileEditorDialog.tsx)

##### [MODIFY] [frontend/src/components/layout/OfficerLayout.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/layout/OfficerLayout.tsx)

##### [MODIFY] [frontend/src/pages/admin/Organization.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/Organization.tsx)

##### [MODIFY] [frontend/src/pages/admin/Users.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/pages/admin/Users.tsx)

##### [MODIFY] [frontend/src/App.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/App.tsx)

- `PersonalPortfolio.tsx` (`/portfolio`): Cross-org timeline of tenures by Academic Term, filterable verified accomplishments, released evaluation score cards, JSON/CSV export, and print-friendly stylesheet.
- `OfficerLayout.tsx`: Support `readOnlyAlumni` mode (`/alumni/org/:orgId/*` or read-only banner when active org role is `Alumni`), hiding active evaluation queues and write controls while preserving personal accomplishments and released results views.
- `AccountSettings.tsx` (`/account/settings`): Tabs/sections for **Emails & Login** (link/verify/remove personal email), **Academic Status** (graduate to Alumni / re-verify `@cit.edu` to reinstate), and **Deactivation & Deletion** (clearly contrasting reversible Self-Deactivation vs. 30-day Scheduled Deletion, surfacing sole-admin handoff and active-evaluation blockers inline).
- `admin/Organization.tsx` & `admin/Users.tsx`: Academic Term switcher, Active / Alumni / Removed member tabs, **"Mark as Alumni"** vs. **"Remove Member"** actions, and the guided **Term Rollover Wizard** (`TermRolloverDialog.tsx`) enforcing admin handoff and warning on unclosed active evaluation forms.

---

### Documentation & Phased Delivery Order

##### [MODIFY] [docs/API_Design.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/API_Design.md)

##### [MODIFY] [docs/Manifesto.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/Manifesto.md)

##### [MODIFY] [docs/SETUP.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/SETUP.md)

##### [MODIFY] [docs/TESTING.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/TESTING.md)

| Rollout Step | Scope & Exit Criteria |
|---|---|
| **Step 1 — Phase 1 Schema & Verified Auth** | Audit existing DB for normalized email collisions and sole-admin orgs. Run `users` migrations `0006`–`0008`. Deploy `deliver_account_mail` worker, dual-email login, personal email linking, and password reset. Flip `IPES_REQUIRE_VERIFIED_SIGNUP=True` once test inbox passes. Keep `IPES_ALLOW_SELF_DELETE=False`. |
| **Step 2 — Phase 2 Academic Terms & Rollover** | Run `organizations` migrations `0018`–`0020`, `evaluations` `0012`, `portfolio` `0009`. Verify historical form analytics match pre-migration scores and Term Rollover preserves prior `Membership` rows. |
| **Step 3 — Phase 3 Alumni & Personal Portfolio** | Enable self-service & admin graduation, `@cit.edu` reinstatement, `/portfolio` cross-org history, and read-only `Alumni` org views. |
| **Step 4 — Phase 4 Guarded Deactivation, 30d Deletion & Cooldown** | Deploy daily `finalize_pending_deletions` cron and flip `IPES_ALLOW_SELF_DELETE=True`. Verify jailed `pending_deletion` session, cancellation, post-30d archival, and 90d HMAC cooldown enforcement. |

---

## 5. Verification Plan

### Automated Tests

#### New Backend Test Suites

##### [NEW] [backend/apps/users/tests/test_account_lifecycle_states.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_account_lifecycle_states.py)

##### [NEW] [backend/apps/users/tests/test_dual_email_and_verified_auth.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_dual_email_and_verified_auth.py)

##### [NEW] [backend/apps/users/tests/test_deletion_grace_and_cooldown.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_deletion_grace_and_cooldown.py)

##### [NEW] [backend/apps/users/tests/test_account_lifecycle_migrations.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_account_lifecycle_migrations.py)

##### [NEW] [backend/apps/organizations/tests/test_academic_terms_and_rollover.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_academic_terms_and_rollover.py)

##### [NEW] [backend/apps/portfolio/tests/test_personal_history_and_alumni_access.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/portfolio/tests/test_personal_history_and_alumni_access.py)

| Test Category | Required Assertions |
|---|---|
| **Global State Machine & Jail** | Verify every allowed and disallowed transition in `AccountStatus`. Confirm `pending_deletion` user can access ONLY `/auth/me/`, `/auth/logout/`, `/auth/csrf/`, `/auth/delete-account/cancel/` and gets `403 account_pending_deletion` on org/evaluation/portfolio endpoints. |
| **Dual Email & Recovery** | Register with verified `@cit.edu`, link verified personal email, sign in with personal email, reset password via personal email, assert `session_version` bumps and old browser cookie fails. Reject linking an institutional domain or already-owned personal email. |
| **Academic Terms & Rollover** | Roll over `AY 2025-2026` -> `AY 2026-2027`: verify returning officer in same `(unit, position)` gets a **second** `Membership` row while prior term row retains original dates; outgoing officers become `Alumni`; rollover blocks if an `Active` form exists (unless confirmed) or if zero incoming admins are selected; historical form analytics still show outgoing officers' original units. |
| **Graduation & Reinstatement** | Self-graduate blocks on sole-admin or active evaluations; succeeds after handoff, sets `alumni`, switches contact preference to verified personal email, blocks joining new orgs. Re-verifying `@cit.edu` reinstates `alumni -> active` without restoring old org roles. |
| **Alumni vs. Removed Portfolio** | `Alumni` user sees past org in read-only mode AND full `/api/portfolio/personal-history/`. `Removed` user gets `403` on org-scoped endpoints but **retains** their own verified accomplishments & anonymized released results via `/api/portfolio/personal-history/`. Neither can see current roster or evaluator identities. |
| **Deletion Grace, Finalizer & Cooldown** | Scheduling deletion blocks on active evaluations / sole admin / staff; sets 30d window; cancelling restores `previous_status` without reviving org roles. Running `finalize_pending_deletions` after 30d archives email to `archived-<uuid>@example.invalid`, wipes personal email & avatar, writes `EmailCooldown` HMAC, and renders `"Deleted account"` in serializers/exports. Registration start suppresses sends during 90d cooldown; after cooldown expiry (or Platform Admin override), fresh User ID `B` is created with zero access to `A`'s records. |
| **PostgreSQL Contention (`TransactionTestCase`)** | Race two final registration completions, simultaneous deletion by the only two org admins, join-request approval vs. deletion scheduling, and concurrent term rollover vs. assignment submission. Assert zero deadlocks and strict invariants. |
| **Migrations** | Test `users` `0006`–`0008` and `organizations` `0018`–`0020` on synthetic mixed-state PostgreSQL data (active, legacy inactive, multi-org, case-colliding emails, soft-deleted orgs). |

#### Existing Backend & E2E Test Updates

##### [MODIFY] [backend/apps/users/tests/test_session_security.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_session_security.py)

##### [MODIFY] [backend/apps/users/tests/test_password_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_password_validation.py)

##### [MODIFY] [backend/apps/users/tests/test_global_account_authorization.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/users/tests/test_global_account_authorization.py)

##### [MODIFY] [backend/apps/organizations/tests/test_analytics_tenant_scoping.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_analytics_tenant_scoping.py)

##### [MODIFY] [backend/apps/organizations/tests/test_join_request_atomic_approval.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_join_request_atomic_approval.py)

##### [MODIFY] [backend/apps/organizations/tests/test_membership_access_guard.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_membership_access_guard.py)

##### [MODIFY] [backend/apps/organizations/tests/test_reactivation_access_validation.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/organizations/tests/test_reactivation_access_validation.py)

##### [MODIFY] [backend/apps/evaluations/tests/test_generation_analytics.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/evaluations/tests/test_generation_analytics.py)

##### [MODIFY] [backend/IPES/settings_test.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/settings_test.py)

##### [MODIFY] [backend/IPES/settings_e2e.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/IPES/settings_e2e.py)

##### [MODIFY] [backend/apps/e2e_support/management/commands/seed_e2e.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/e2e_support/management/commands/seed_e2e.py)

##### [MODIFY] [backend/apps/e2e_support/management/commands/snapshot_e2e.py](file:///D:/_src/PyCharm%20Projects/IPES/IPES/backend/apps/e2e_support/management/commands/snapshot_e2e.py)

#### Frontend Unit & Playwright E2E Tests

##### [NEW] [frontend/src/components/__tests__/account-lifecycle-overhaul.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/account-lifecycle-overhaul.test.tsx)

##### [MODIFY] [frontend/src/components/__tests__/session-auth.test.tsx](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/src/components/__tests__/session-auth.test.tsx)

##### [MODIFY] [frontend/e2e/helpers/database.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/e2e/helpers/database.ts)

##### [MODIFY] [frontend/e2e/specs/auth-and-tenancy.spec.ts](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/e2e/specs/auth-and-tenancy.spec.ts)

##### [MODIFY] [docs/testing/requirements_traceability_matrix.md](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements_traceability_matrix.md)

##### [MODIFY] [frontend/scripts/generate-requirements.mjs](file:///D:/_src/PyCharm%20Projects/IPES/IPES/frontend/scripts/generate-requirements.mjs)

##### [MODIFY] [docs/testing/requirements.json](file:///D:/_src/PyCharm%20Projects/IPES/IPES/docs/testing/requirements.json)

Add expanded Playwright scenarios (`S12` Verified Registration + Dual Email + Password Reset, `S13` Academic Term Rollover + Multi-Year History + Alumni Portfolio, `S14` Guarded Deletion Grace Period + Cancel + Post-Finalization Cooldown & Fresh ID `B`) using Django's run-private file mail backend with zero secrets persisted in traces/reports.

#### Verification Commands (Windows PowerShell, Repository Root)

```powershell
# 1. Start isolated PostgreSQL test service
docker compose --env-file backend/test.env.example -f compose.test.yml up -d --wait

# 2. Backend migrations, targeted & full test suites, and linting
Set-Location backend
. .\.venv\Scripts\Activate.ps1
python manage.py makemigrations --check --dry-run --settings=IPES.settings_test
python manage.py test apps.users apps.organizations apps.evaluations apps.portfolio apps.audit
python manage.py test
flake8 .

# 3. Frontend tests, linting, production build, requirements check, and Playwright E2E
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
    npm run test:e2e -- --grep="S12|S13|S14"
} finally {
    Remove-Item Env:IPES_E2E_EXPANDED
}
```

### Manual Verification

1. **Onboarding & Dual Email Survival**: Start an isolated stack with synthetic `@example.test` / `@cit.edu` test domains and file/SMTP test inbox. Register a student via `/register` -> `deliver_account_mail --once` -> `/register/complete`. Link a personal email in `/account/settings`, verify it, sign out, and confirm sign-in and `/forgot-password` both succeed using the personal email while old browser sessions are invalidated on password reset.
2. **Multi-Year Term Rollover**: Create an organization with `AY 2025-2026`, assign officers, complete and release an evaluation, and verify accomplishments. Run the **Term Rollover Wizard** into `AY 2026-2027` keeping one returning officer in the exact same `(unit, position)` and transitioning one outgoing officer to `Alumni`. Confirm:
   - Returning officer has two distinct term-scoped `Membership` records.
   - `AY 2025-2026` form analytics still show the outgoing officer's original unit (not `"Unknown"`).
   - Outgoing officer sees the org under **Past Organizations (Alumni — Read-Only)** and sees their full history in `/portfolio`.
3. **Graduation & Returning Student Reinstatement**: As the outgoing officer (with a linked personal email), complete **Mark as Graduated** in `/account/settings`. Confirm global status is `alumni`, Join/Create Org buttons are hidden, `/portfolio` export works with 0 active orgs, and re-verifying `@cit.edu` reinstates `active`.
4. **Removed Member Fairness**: Have an Org Admin remove a different member (`Removed` status). Confirm the org disappears from their switcher and org endpoints return `403`, while `/portfolio` still displays their own verified accomplishments and anonymized released results.
5. **Reversible Self-Deactivation vs. 30-Day Guarded Deletion**:
   - Test that both self-deactivation and scheduled deletion are **blocked** while the user is a sole org admin or has an assignment on an `Active` evaluation form.
   - After clearing blockers, test self-deactivation + verified-email self-reactivation (same User ID restored).
   - Schedule deletion, sign in from another browser, verify the jailed `/account/pending-deletion` gate blocks all normal API routes, and test **Cancel Deletion**.
   - Re-schedule deletion, advance `deletion_scheduled_for` in the test DB, run `python manage.py finalize_pending_deletions`, confirm `archived-<uuid>@example.invalid`, `"Deleted account"` in historical org views/exports, blocked re-registration during the 90-day cooldown, and clean fresh User ID `B` registration after cooldown expiry.
