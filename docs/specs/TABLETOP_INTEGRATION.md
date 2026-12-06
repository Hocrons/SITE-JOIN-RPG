# Tabletop integration spec (v0.1, pre-discovery)

ADR-0004. The existing React tabletop app has **not** been inspected. Everything below is a proposal.

## Ownership matrix (proposed; single source of truth per field)

| Concept | Owner | VTT holds |
|---|---|---|
| Character sheet, attributes, skills, HP/sanity/effort, conditions, abilities, rituals | Tabletop | `externalCharacterRef` only; optional cached display label |
| Dice, checks, results | Tabletop | Request (`check.requested`) + result event for world effects |
| Initiative, rounds, active turn, action/movement budget in combat | Tabletop | Receives `turn.updated`, enforces spatial constraints |
| Scene, floors, transforms, props, containers, world items, visibility | VTT | Authoritative |
| Character *inventory* (abstract) | Tabletop (proposed) | World items until transferred; transfer protocol below |
| Users, campaigns, sessions, membership | **Undecided** — discovery | VTT local until federation decided |
| Authentication | **Undecided** — shared IdP/session preferred | Local dev auth stub |

## Identity

- `SceneCharacter.id` (VTT, stable) ≠ `externalCharacterRef { system: 'tabletop', id }`.
- One external character may link to multiple scene instances (e.g., different scenes) when legitimate.
- `controlledBy` lists VTT user IDs; mapping to tabletop users via federation (TBD).

## Contract `tabletop.v1` (minimal, to implement in VTT-055 with mock)

Commands (VTT → tabletop): `character.link`, `check.request { correlationId, characterRef, skill?, context }`,
`inventory.transferRequest { correlationId, itemRef, from, to }`.
Events (tabletop → VTT): `turn.updated { encounterId, activeCharacterRef, revision }`,
`check.resolved { correlationId, outcome }`, `character.conditionChanged`, `inventory.transferAcked`.
Every message: `{ v: 1, correlationId, issuedAt }`; events carry monotonic `revision` per encounter; consumers
ignore stale revisions; commands are idempotent by `correlationId`.

## Item transfer lifecycle (proposed)

World item (VTT owns) → `transferRequest` → item state `pendingTransfer` (not collectible by others) →
ack: VTT removes world item, tabletop owns inventory entry | failure/timeout: revert to original location.

## Failure handling

Tabletop unavailable → VTT stays usable for exploration; combat-gated actions fall back to GM manual control.

## Discovery questions (VTT-090)

Repository location/access; backend stack; auth mechanism; data schemas for characters/inventory/encounters;
realtime transport; React version/router/state lib; deployment; whether campaigns/users should be shared.
