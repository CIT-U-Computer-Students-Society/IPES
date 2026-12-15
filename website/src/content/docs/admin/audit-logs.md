---
title: 7. Audit Trail Inspection
description: Search the organization’s audit trail for form lifecycle events and accomplishment decisions.
---

Open **Audit Log** (`/admin/audit-log`) in the organization where the action occurred.

## Find a decision

<img class="guide-screenshot" src="/IPES/images/guides/admin/audit-logs.png" alt="Audit search and action filter above the timestamped event table" />

- <span class="step-badge">1</span> Search by user, action or IP address. Narrow **All Actions** to the event you need.
- <span class="step-badge step-badge-cyan">2</span> Read **Timestamp**, **User**, **Action** and **IP Address** together in the immutable audit table. Check the event details against the form or accomplishment you’re investigating.

## Match events to actions

| Action code | What happened |
| --- | --- |
| `evaluation.form_published` | An administrator activated a form. |
| `evaluation.form_unpublished` | An administrator returned an active form to Draft. |
| `evaluation.results_released` | An administrator released results to evaluatees. |
| `accomplishment.verified` | A reviewer verified an entry. |
| `accomplishment.rejected` | A reviewer rejected an entry. |

To confirm when a scorecard became available, look for the results release event. The earlier activation event marks when the form became active.

<div class="guide-video-card">
  <div class="guide-video-header">
    <span class="guide-video-pill">Interactive Video Walkthrough</span>
    <span>Trace a results release in the audit log</span>
  </div>
  <video class="guide-video" controls muted playsinline preload="metadata" poster="/IPES/images/guides/admin/audit-logs.png" aria-label="Trace a results release in the audit log">
    <source src="/IPES/videos/guides/admin-cycle-release-audit.mp4" type="video/mp4" />
    Your browser does not support embedded walkthrough videos.
  </video>
</div>
