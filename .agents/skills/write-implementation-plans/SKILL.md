---
name: write-implementation-plans
description: Use when creating, reviewing, or updating IPES implementation plans, including status checks and supersession.
---

# Skill: Writing Implementation Plans

Read the plan metadata before acting on its proposed changes. The body records the original design and may describe older commands, dependencies, or assumptions. Check current project instructions and follow any replacement plan.

## Plan status and metadata

Start each plan with one YAML frontmatter block before the title. This is the only current status. Use the following example as a format reference and populate it from the plan and the checkout you inspect.

```yaml
---
status: implemented
author: Rafael
created: "2026-12-15"
reviewed: "2026-12-18"
reviewed_branch: dev
reviewed_commit: "cb08b91723ac"
summary: "The frontend typecheck covers application code and tests and runs in PR validation."
evidence:
  - "4b4ea45"
  - frontend/package.json
  - .github/workflows/pr-validate.yml
remaining: []
---
```

| `status` | When to use it |
| --- | --- |
| `proposed` | The design exists, with no implementation found for the proposed changes. |
| `in_development` | Work is actively underway. Cite a current work branch, open PR, or in-progress edits. |
| `partially_implemented` | Some changes are present and specific planned outcomes remain, without evidence of active work. |
| `implemented` | The planned outcomes are present. Explain any equivalent substitutions in the summary. |
| `blocked` | A specific unresolved dependency or decision prevents further work. Record what would unblock it. |
| `superseded` | Another plan explicitly replaces this one. Follow the replacement before resuming work. |
| `cancelled` | An explicit decision ended the work without a replacement. Cite that decision. |

### Reviewing or updating a plan

1. Preserve the original author, creation date, file location, and historical baseline. Use quoted ISO dates (`YYYY-MM-DD`). Record the review date, branch, and quoted short Git SHA actually inspected. Identify any uncommitted work in the summary.
2. Compare the goals, phases, and acceptance criteria with current source, tests, workflows, and history. Check for supersession first. A plan commit, an old branch name, or passing tests alone cannot establish implementation or active development.
3. Summarize the outcome in one or two sentences. List concrete evidence such as repository-relative paths, quoted commit IDs, or PR URLs. Use an empty list when no evidence exists. Keep test results separate from implementation status and claim only checks actually performed.
4. List outstanding work or blockers in `remaining`. Use `[]` when no work remains under this plan. For a replacement, add `superseded_by` to the old plan and `supersedes` to the new one, each with the other plan's repository-relative path. These metadata paths are identifiers, independent of the reviewer's checkout location.
5. Refresh the block on review or when scope or progress changes. When converting an older plan, remove stale status lines and keep its original design. Parse the YAML, check the status value, and verify that evidence and replacement references resolve.

## Directory and File Name Conventions

1. **Location**: All implementation plans must be placed in a directory structured by the creation date:
   `docs/generated/implementation_plans/YYYYMMDD/`
   *where `YYYYMMDD` is the current date (e.g., `20260701` for July 1, 2026).*
2. **Filename**: The filename must be in lowercase, using underscores as word separators, and strictly follow the format:
   `{TITLE}_plan_{author_firstname}.md`
   *Example: `audit_dependencies_plan_rafael.md`*

---

## Required Structure & Document Layout

All implementation plan files must contain the following sections, ordered logically:

### 1. Goal / Executive Summary
Provide a brief, high-level description of what the plan achieves, the background context of why these changes are being proposed, and the immediate target problems.

### 2. User Review Required (Or Critical Items)
Highlight any critical or potentially breaking changes, design decisions, or architectural updates that the user needs to approve. Use GitHub-style markdown alerts:
```markdown
> [!IMPORTANT]
> Critical instructions or dependencies.
> [!WARNING]
> Deprecated features or potential side-effects.
```

### 3. Open Questions (If any)
List any questions or points of ambiguity that need user input or engineering clarification before proceeding with the implementation.

### 4. Proposed Changes
Group all proposed changes logically by components (e.g., backend apps, frontend UI primitives, configuration files). For each specific file, demarcate whether it is newly created, modified, or deleted:

*   `#### [NEW] [file_name](file:///path/to/file)`
*   `#### [MODIFY] [file_name](file:///path/to/file)`
*   `#### [DELETE] [file_name](file:///path/to/file)`

> [!IMPORTANT]
> All files referenced must be formatted as clickable absolute file URLs using the standard `file:///` scheme.

### 5. Verification Plan
Clearly define how the implementation will be tested and validated. This section should be split into two:
*   **Automated Tests**: List any test suites, unit tests, coverage commands, or linters that must be run to ensure code correctness (e.g., `python manage.py test` or `npm run test`).
*   **Manual Verification**: Outline the steps to manually verify the features (e.g., running dev servers, testing specific user paths, verifying visual alignment, checking cookies).

---

## Formatting Guidelines
- Use clean Markdown tables to summarize lists (e.g., lists of packages, endpoints, or DB fields).
- Keep bullet points concise and avoid overly verbose prose.
- Do not use generic placeholders; fill in exact versions, file paths, and test commands.
