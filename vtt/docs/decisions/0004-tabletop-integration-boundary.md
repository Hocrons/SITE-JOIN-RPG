# ADR-0004: Tabletop integration boundary (ports and adapters)

- Status: **Accepted (topology pending discovery)**
- Date: 2026-12-06

## Context

The owner has a separate React tabletop-management application (sheets, rules, rounds, initiative). Its
repository, backend, auth and schemas are **not available**. R11 makes eventual integration mandatory.

## Decision

- Bounded contexts: **Tabletop** (sheets, stats, dice, initiative, turns, conditions, rules) vs **World**
  (scenes, floors, transforms, props, spatial interactions, visibility, world items). Details and ownership
  matrix: `docs/specs/TABLETOP_INTEGRATION.md`.
- The VTT talks to tabletop concerns only through a typed port `TabletopPort` (commands/events/errors,
  versioned `tabletop.v1`). MVP ships a **local mock adapter** + contract tests; no production adapter
  against guessed APIs.
- Scene character instances have VTT IDs; `externalCharacterRef = { system, id }` is a reference field.
- Client architecture keeps the viewport embeddable: `apps/client` hosts a `<WorldViewport>` that depends only
  on projected state + callbacks, to be extracted into `packages/viewport` before integration.

## Topology options (decide after discovery)

1. Embed `packages/viewport` React package in the existing app (preferred if React/version constraints fit).
2. Separate deployed VTT with shared auth + deep links/navigation.
3. iframe only as a last resort (lifecycle, auth and accessibility costs).

## Consequences

- VTT remains standalone-runnable. Integration readiness is reported separately from real integration.
- Discovery task VTT-090 is BLOCKED until repository access is granted.
