---
name: "OpenSpec focused-change policy"
description: "Require bounded OpenSpec changes with explicit order and dependencies."
applyTo: '**'
---

# OpenSpec focused-change policy

Apply these rules when the repository contains `openspec/config.yaml` or the user requests OpenSpec.

## Scope

- Use one proposal for one observable, reviewable outcome.
- Limit proposal artifacts, delta specs, design decisions, tasks, code, and tests to that outcome.
- Place adjacent improvements and follow-up work in separate proposals.
- Keep implementation tasks short, ordered, and traceable to requirements or required technical work.
- Update proposal artifacts before continuing when implementation changes a requirement or design decision.

## Change IDs and ordering

Name every change in kebab-case with this convention.

`{feature name}-{stage name or number}-{cleartext title of the change}`

Use numbered stages for strict execution order.

- `checkout-01-define-order-contracts`
- `checkout-02-create-order-api`
- `checkout-03-connect-payment-provider`

Use named stages for domain-oriented work and declare dependencies explicitly.

- `checkout-foundation-define-order-contracts`
- `checkout-api-add-idempotency`
- `checkout-ui-add-payment-state`

For a large implementation, define an ordered chain of focused proposals before applying code. Record each proposal's direct dependencies, predecessor, successor, delivered outcome, and handoff conditions. Apply dependent proposals only after their prerequisites are verified and archived or otherwise available in the main specs.

## Workflow gates

- Explore reads and investigates. It produces no implementation code.
- Propose creates and reviews the plan. It produces no implementation code.
- Apply starts after the proposal, specs, design when needed, and tasks are coherent and validated.
- Verify compares requirements, scenarios, tasks, tests, and implementation when the workflow is enabled.
- Archive starts after implementation evidence and OpenSpec validation are complete.
- Run repository quality checks against the affected scope plus required regressions.

Use the `openspec-focused-workflow` skill for command selection, artifact review, validation, implementation, verification, archive, and proposal-chain handoffs.
