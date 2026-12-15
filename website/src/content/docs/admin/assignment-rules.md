---
title: 4. Assignment Rules Engine
description: Define who evaluates whom in Form Builder and check generated pairs in the Evaluator Matrix.
---

Open **Form Builder** (`/admin/forms`), select the form and switch to its **Assignments** tab. A rule describes two groups. Each generated assignment names one evaluator and one person they will evaluate.

## Set up a committee peer review

<img class="guide-screenshot" src="/IPES/images/guides/admin/assignment-rules.png" alt="Evaluator and evaluatee filters with self-exclusion, saved rules and assignment generation" />

- <span class="step-badge">1</span> Set **Evaluator** and **Evaluatee** to the same unit, such as Committee on Research. Narrow either group by position if needed. Enable **Exclude self-evaluation** so members do not rate themselves.
- <span class="step-badge step-badge-amber">2</span> Select **Add Rule** and review **Saved Rules**. For separate peer reviews within several committees, add one rule per committee.
- <span class="step-badge step-badge-cyan">3</span> Once the form is **Active** with saved questions, select **Generate Assignments**. IPES skips pairs that already exist for this form.

## Check the generated pairs

Open `/admin/assignments` and select the cycle to see progress and the **Evaluator Matrix**. Check a member’s assigned peers against the committee roster. If someone is missing, verify their active membership and the filters on both sides of the rule in Form Builder.

<div class="guide-video-card">
  <div class="guide-video-header">
    <span class="guide-video-pill">Interactive Video Walkthrough</span>
    <span>Define peer groups and generate their tasks</span>
  </div>
  <video class="guide-video" controls muted playsinline preload="metadata" poster="/IPES/images/guides/admin/assignment-rules.png" aria-label="Define peer groups and generate their tasks">
    <source src="/IPES/videos/guides/admin-form-and-rules.mp4" type="video/mp4" />
    Your browser does not support embedded walkthrough videos.
  </video>
</div>
