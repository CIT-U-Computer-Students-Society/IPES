---
title: 6. Cycle Progress & Results Release
description: Monitor participation, export analytics and release an active form’s results to evaluatees.
---

## Follow the form lifecycle

```mermaid
flowchart LR
    Draft -->|Activate Form| Active
    Active -->|Deactivate Form| Draft
    Active -->|Release Results| Released
```

The form moves through **Draft → Active → Released**. Before release, **Deactivate Form** returns an active form to **Draft** for editing. Reactivate it before releasing results.

## Check participation

Use the [Evaluator Matrix](/IPES/admin/assignment-rules/) at `/admin/assignments` to find unfinished tasks. Open **Analytics** (`/admin/analytics`) to review the cycle as a whole.

<img class="guide-screenshot" src="/IPES/images/guides/admin/analytics-overview.png" alt="Analytics dashboard with participation, scores, unit comparisons, cycle selector and export menu" />

- <span class="step-badge step-badge-cyan">1</span> Compare **Participation Rate** and **Overall Score**. If participation is low, more submissions may change the score.
- <span class="step-badge">2</span> Review **Performance by Unit** and **Top Performers** for the selected cycle.
- <span class="step-badge step-badge-amber">3</span> Check the cycle selector before using **Export** to download a CSV or JSON report.

## Release results

In **Form Builder** (`/admin/forms`), open the active form’s menu under **All Forms** and choose **Release Results**.

<img class="guide-screenshot" src="/IPES/images/guides/admin/release-results.png" alt="Confirmation dialog naming the form and explaining the effect of releasing results" />

- <span class="step-badge">1</span> Check the form title and the release details. Choose **Cancel** if members still need to submit responses.
- <span class="step-badge step-badge-amber">2</span> Choose **Yes, Release Results** to stop further responses and make [scorecards](/IPES/officer/results/) visible to evaluatees.

A released form cannot return to Draft. Check the [audit log](/IPES/admin/audit-logs/) for the release event.

<div class="guide-video-card">
  <div class="guide-video-header">
    <span class="guide-video-pill">Interactive Video Walkthrough</span>
    <span>Review analytics, release results and check the audit log</span>
  </div>
  <video class="guide-video" controls muted playsinline preload="metadata" poster="/IPES/images/guides/admin/analytics-overview.png" aria-label="Review analytics, release results and check the audit log">
    <source src="/IPES/videos/guides/admin-cycle-release-audit.mp4" type="video/mp4" />
    Your browser does not support embedded walkthrough videos.
  </video>
</div>
