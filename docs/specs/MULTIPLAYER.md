# Multiplayer spec (v0.1 draft — finalize in VTT-020/021)

## Authority and ordering

- One authoritative `WorldState` per active scene on the server; commands for a scene are processed
  sequentially (single queue) → no intra-scene races; double-collect resolved by order (second gets `NOT_FOUND`/`CONFLICT`).
- `revision` increments per applied command. Clients send `baseRevision` for optimistic preview; server does
  not reject on stale base unless the command declares `requireFresh` (e.g., editor edits on same entity).
- Idempotency: `requestId` (UUID) cached per connection for a short window; duplicate → same ack.

## Messages (v1)

```text
C→S command  { v, requestId, type, payload, baseRevision }
S→C ack      { v, requestId, revision }
S→C error    { v, requestId, code: NOT_FOUND|FORBIDDEN|INVALID|LOCKED|CONFLICT|RATE_LIMITED, message }
S→C snapshot { v, revision, world: ProjectedWorld }
S→C delta    { v, fromRevision, toRevision, upserts: ProjectedEntity[], removes: id[], regions? }
S→C presence { v, users: { id, name, role, online }[] }   (ephemeral, not persisted)
```

## Sequences

```mermaid
sequenceDiagram
  participant P as Player
  participant S as Server
  participant G as GM
  P->>S: command open(cabinet-door)
  S->>S: validate (member, visible, not locked) + apply
  S-->>P: ack r42
  S-->>P: delta r41→r42 (door isOpen, shelf items now visible)
  S-->>G: delta r41→r42 (door isOpen)
  G->>S: command revealRegion(room-2, all)
  S-->>P: delta (room-2 entities upserted)
  P--xS: disconnect
  P->>S: reconnect(session token)
  S-->>P: snapshot r43 (projected)
```

## Data separation

Ephemeral: presence, cursors, camera. Durable: world state (snapshot + revision), audit log. Scene definition
(authoring manifest) vs runtime state are stored separately (M3). Private GM state lives in `gm` fields, never projected.
