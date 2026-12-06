# ADR-0002: Server-authoritative world with per-viewer projection

- Status: **Accepted**
- Date: 2026-12-06

## Context

R4/R8 require that secrets (hidden entities, closed container contents, clues, GM notes) never reach
unauthorized clients — not in snapshots, deltas, reconnects, asset URLs or logs. Client-side hiding is
insufficient. Group size is small (1 GM + 4–6 players), interactions are discrete (not twitch gameplay).

## Options considered

1. **Full state to all clients, hide in renderer** — simplest, leaks secrets. Rejected.
2. **Server-authoritative state + per-viewer projection** — server keeps the full world; each client gets
   `projectWorld(state, viewer)`; deltas are computed by diffing successive projections per viewer.
3. **Per-player encrypted payloads** — complex, still needs server-side authorization. Rejected.
4. **Event sourcing / CRDT** — unnecessary for small groups and discrete commands; harder to filter. Rejected for MVP.

## Decision

Option 2. Rules:

- The authoritative `WorldState` lives only on the server. Commands are validated (actor, membership, role,
  target existence *as visible to the actor*, permission, expected revision) and applied by pure functions
  in `packages/world-core`.
- `projectWorld(state, viewer)` is the single choke point for what a viewer may know. It removes hidden
  entities, contents of closed/unrevealed containers, GM-only fields (notes, secret flags) and private asset
  references. Unknown/hidden targets produce the same error as non-existent ones (`NOT_FOUND`) to avoid probing.
- Deltas = diff(previous projection, new projection) per viewer, so removals on re-hide also work.
- GM "preview as player" uses the same projection function with that player's viewer context.
- Non-secret architectural geometry may be sent and masked visually only when the scene marks map structure
  as non-confidential (see `docs/specs/VISIBILITY.md`). Default: unrevealed regions' entities are withheld.
- Previously revealed data cannot be "unknown" by a client; the system tracks current visibility, not memory.

## Consequences

- + Security property is testable with pure unit tests on `projectWorld`.
- + Same function serves snapshots, reconnect resync, GM preview and asset-access checks.
- − Server CPU per change is O(viewers × entities) for diffing; acceptable at target scale, revisit with
  spatial indexing if benchmarks require.
- Reversibility: low cost to keep; high cost to remove later (it is a security boundary).
