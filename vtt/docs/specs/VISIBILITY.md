# Visibility and secrecy spec (v0.1)

Implements R4 under ADR-0002. Code: `packages/world-core/src/projection.ts`.

## Concepts (kept distinct)

| Concept | Where | Security relevance |
|---|---|---|
| Architectural cutaway (walls down, roof off, floors above hidden) | Client only, local camera state | None — operates on already-authorized data |
| Render culling / LOD | Client only | None |
| Narrative secrecy (hidden entities, unrevealed regions, closed contents, GM notes) | Server projection | **Enforced** |
| Line of sight / dynamic FOV | Future (VTT-081), server-side | Will be enforced when added |

## Player projection rules (current)

An entity is **withheld** from a player viewer if any of:

1. `gm.hidden === true` and viewer not in `gm.revealedTo`.
2. It has `regionId` and that region is not revealed to the viewer (`revealedTo === 'all'` or contains userId),
   unless `kind === 'structure'` and `settings.structureConfidential === false`.
3. It has a `slot` (it is content) and its parent container is **closed** (see below).
4. Its parent is withheld (transitively).

A container is **closed** when it has `openable` and `isOpen === false`, or it has `container.coveredBy`
parts and none of those parts is open.

Fields always stripped for players: `gm`. Region list contains only revealed regions (names of unrevealed
regions are secret). GM viewers receive everything.

Errors: commands targeting withheld entities return `NOT_FOUND`, identical to non-existent IDs.

## Historical knowledge

Once data was sent, the client may retain it. Re-hiding removes it from future projections/deltas only.
UI should make it clear to the GM ("jogadores já viram isto").

## Planned

Brush/shape fog (cells per floor), group masks, preview-as-player, asset-URL authorization, exploration history.
