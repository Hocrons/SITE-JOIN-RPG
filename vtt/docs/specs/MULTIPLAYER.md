# Multiplayer spec (v1 — implemented in M2)

Code: `packages/protocol` (schemas), `apps/server/src/{server,room,repository}.ts`, `apps/client/src/session/network-session.ts`.
Decisions: ADR-0002 (projection), ADR-0006 (runtime/persistence).

## Authority, ordering, consistency

- One `SceneRoom` per loaded scene holds the authoritative `WorldState`. `applyCommand` is pure and synchronous;
  the room applies commands on the event loop → strictly serialized per scene. Double-collect is resolved by order:
  the second request sees the item gone (`NOT_FOUND`, identical to a hidden/missing target).
- Transaction boundary = one command: validate → `saveState` (SQLite, rejects non-increasing revision) → swap
  in-memory state → per-viewer deltas → ack. If persistence fails the in-memory state is unchanged and the client gets `INTERNAL`.
- `revision` increments per applied command. No `baseRevision` checks yet (commands are intent-based, validated
  against current state). Editor edits needing optimistic concurrency will add `expectedRevision` (M3).
- Idempotency: last 200 `requestId`s per connection replay the cached reply without re-applying.
- Rate limit: token bucket per connection (default 30 burst, 15/s) → `RATE_LIMITED`.

## Messages (v1)

```text
C→S hello    { v:1, type:'hello', token, sceneId }                 first message; 10 s timeout
C→S command  { v:1, type:'command', requestId, command: WorldCommand }
C→S ping     { v:1, type:'ping' }
S→C welcome  { v:1, type:'welcome', userId, name, role, sceneId }   role from server-side membership
S→C snapshot { v:1, type:'snapshot', world: ProjectedWorld }        on join/reconnect
S→C delta    { v:1, type:'delta', delta: { fromRevision, toRevision, upserts[], removes[], regionUpserts[], regionRemoves[], floors? } }
S→C ack      { v:1, type:'ack', requestId, revision }               sent after the origin's own delta
S→C error    { v:1, type:'error', requestId?, code, message }       code: NOT_FOUND|FORBIDDEN|INVALID|LOCKED|CONFLICT|RATE_LIMITED|UNAUTHENTICATED|INTERNAL
S→C presence { v:1, type:'presence', users: [{ userId, name, role }] }
S→C pong
```

All client frames: JSON text, ≤ 64 KiB, strict zod schemas (unknown keys rejected, IDs `[A-Za-z0-9_.:-]{1,128}`,
finite numbers). Bad token, unknown scene and non-member all yield the same `UNAUTHENTICATED` + close (no enumeration).

## Sequences

```mermaid
sequenceDiagram
  participant P as Player
  participant S as Server (SceneRoom)
  participant DB as SQLite
  participant G as GM
  P->>S: POST /api/dev/login → token
  P->>S: WS hello(token, scene)
  S-->>P: welcome + snapshot (projected for P) ; presence to all
  P->>S: command open(cabinet-1-door)
  S->>S: validate (visible to P, openable, not locked)
  S->>DB: saveState(rev 2) + audit
  S-->>G: delta (door isOpen)
  S-->>P: delta (door isOpen + shelf items now visible)
  S-->>P: ack r2
  G->>S: command setRegionRevealed(r-cozinha, all)
  S-->>P: delta (kitchen entities upserted, region added)
  Note over P,S: connection lost / server restart
  P->>S: reconnect (backoff 0.5–8 s), re-login if token unknown
  S-->>P: snapshot (latest projected state from DB)
```

## Live GM token commands (UI-1e)

`placeToken {entityId, kind: character|creature, floorId, position, name, size?, hidden?, externalCharacterRef?,
controlledBy?}` and `removeToken {entityId}` are GM-only (`GM_ONLY` in world-core `commands.ts`) and run through
the normal room path (validate → save → per-viewer projected delta). Ids are VTT-owned (`personagem-…`,
`criatura-…`); a sheet is only an `externalCharacterRef`. Creatures start hidden, so players get no delta for them
until revealed. `removeToken` accepts only root characters and drops what they carried where they stood.

## Data separation

Ephemeral: presence, connections, dev tokens (in memory). Durable: scene state JSON + revision, users, memberships,
audit events (SQLite). Scene authoring manifests vs runtime state are separated in M3. GM-private data lives in
`gm` fields and is never projected to players.

## Known limits (tracked)

No WS Origin allow-list, dev tokens never expire, rooms never unload, audit log unbounded (VTT-02A); reconnect always
sends a full snapshot (fine at ~20 KB); single process only.
