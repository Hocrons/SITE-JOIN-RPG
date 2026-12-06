# Architecture

Status: initial architecture (2026-12-06). Sections marked *(planned)* are not implemented yet.
Decisions: `docs/decisions/`. Detailed specs: `docs/specs/`.

## 1. Product assessment

**Feasible** as an incremental web product if scope is staged. The hard, differentiating parts are:
(1) server-enforced secrecy with a free camera, (2) articulated interiors with real containment,
(3) a GM-usable editor + asset import pipeline. Rendering quality is *not* the main risk; stylized horror
interiors work well with baked-ish lighting, few shadowed lights and fog.

Differentiators vs Foundry/TaleSpire/Tabletop Simulator/Dungeon Alchemist (workflow-level review, from
general knowledge, not re-verified): Sims-like cutaway interiors with real 3D containers whose contents are
withheld server-side; GM-first investigation tooling (clues, documents, evidence); asset contract designed
for external AI generation; integration with the owner's existing tabletop app instead of a built-in rules engine.

Non-goals (MVP): rules engine, character sheets, dice/initiative (owned by the tabletop app, R10/R11);
first-person mode; skeletal animation/retargeting; dynamic line-of-sight; physics simulation; native AI
generation; public multi-tenant scale; mobile UI.

## 2. System context

```mermaid
flowchart LR
  GM[Game Master browser] -- HTTPS/WSS --> VTT
  P[Players browsers] -- HTTPS/WSS --> VTT
  subgraph VTT[Ordem VTT - standalone]
    C[Client SPA: React + R3F]
    S[Server: Node modular monolith]
    DB[(PostgreSQL)]
    OS[(Object storage: assets)]
    C <--> S
    S --> DB
    S --> OS
  end
  EXT[External AI / Blender tools] -. offline GLB + manifest .-> VTT
  TT[Existing React tabletop app] -. future: TabletopPort v1 .-> S
```

Standalone mode: everything above except `TT`. Integrated mode (future, ADR-0004): `TT` connects through the
port; character sheets, turns and rolls come from `TT`.

## 3. Containers and modules

```mermaid
flowchart TB
  subgraph client[apps/client]
    UI[React UI shell: panels, HUD, GM tools]
    VP[WorldViewport: R3F scene, camera, cutaway, picking]
    LS[Session store: projected state + pending commands]
  end
  subgraph core[packages/world-core]
    M[Model: floors, entities, components, regions]
    CMD[Commands: validate + apply]
    PRJ[projectWorld state, viewer]
    SC[Scene manifest + validation]
  end
  subgraph server[apps/server]
    WS[WebSocket gateway]
    SES[Session rooms: authoritative state per scene]
    REPO[WorldRepository port -> SQLite now, Postgres later]
    TP[TabletopPort -> mock adapter - planned M5]
  end
  UI --> LS --> VP
  LS --> CMD
  WS --> SES --> CMD
  SES --> PRJ
  SES --> REPO
  SES --> TP
```

Dependency direction: apps → packages. `world-core` has no DOM/three/IO dependencies.
Default client mode is networked (`network-session.ts`). `?local=1` keeps the M1 in-browser simulated authority for
offline demos (not secure). `?user=<id>` picks the dev user per tab.

## 4. World model (implemented in `packages/world-core/src/model.ts`)

- `WorldState { id, revision, floors[], entities{}, regions{}, settings }`.
- `Floor { id, name, index, elevation, height }` — elevation in meters.
- `Entity { id, kind, name, floorId, parentId, slot?, transform, visual, components, regionId?, controlledBy?, externalCharacterRef?, gm }`
  - `kind`: `structure | prop | item | character`.
  - Hierarchy: `parentId` = transform parent. A child **with `slot`** is *content* of the parent's
    `container` compartment; a child **without `slot`** is a *part* (door, drawer).
  - `transform`: local to parent (`position`, `rotation` Euler XYZ radians, `scale`).
  - `visual`: `{ kind: 'procedural', shape, size, color }` or `{ kind: 'asset', assetId, version, size, node?, exclude? }` (M4, docs/specs/ASSET_PIPELINE.md).
  - `components` (declarative, validated): `openable { motion: hinge|slide, axis, openAmount, isOpen }`,
    `lockable { locked }`, `container { slots[], coveredBy[] }`, `inspectable { description }`,
    `collectible {}`, `movable {}`.
  - `gm` (never sent to players): `{ hidden, notes, revealedTo? }`.
- `Region { id, floorId, name, revealedTo: 'all' | userId[] }` — manual fog regions (rooms). Brush/shape fog
  masks are planned (VTT-041) and will map to regions/cells.

Containment invariant: an entity has exactly one location (`parentId`+`slot` or world root). Moves are
atomic single-state transitions; the server serializes commands per scene, so double-collect is impossible.

## 5. Visibility (ADR-0002, spec `docs/specs/VISIBILITY.md`)

`projectWorld(state, viewer)` returns `ProjectedWorld` for a `Viewer { userId, role: 'gm' | 'player' }`.
Player projection removes: GM-hidden entities, entities in unrevealed regions, contents of closed containers,
descendants of removed entities, and the `gm` field; `structure` entities in unrevealed regions are kept only
if `settings.structureConfidential === false`. Camera cutaways are purely visual and run on projected data.

## 6. Realtime protocol *(implemented M2, spec `docs/specs/MULTIPLAYER.md`)*

Client → server: `hello`, `command { requestId, command }`, `ping`. Server → client: `welcome`, `snapshot`,
per-viewer `delta`, `ack`, `error`, `presence`. Reconnect = fresh projected snapshot. Write-through SQLite persistence
per command (ADR-0006).

## 7. Client rendering *(M1 spike)*

- R3F `<Canvas>`; procedural meshes per entity, nested `<group>` per hierarchy so drawers carry their items.
- Camera: orbit/pan/zoom (drei `OrbitControls`/`CameraControls`), presets top/iso/perspective, smooth transitions.
- Cutaways (`apps/client/src/scene/view-settings.ts`): floors above the selected floor hidden; roof toggle;
  exterior walls lowered to a stub when the camera is outside them (one-sided), interior walls lowered when they
  face the camera from either side (two-sided). All local, never changes authoritative state.
- Spike-only: `apps/client/src/session/local-session.ts` simulates the server in-browser (full state in client
  memory — NOT a security boundary); replaced by the WS store in M2.
- Articulated parts animate toward `openAmount` (hinge angle / slide distance) with damping.

## 8. Data model beyond the world *(planned M2/M5)*

Relational: `users`, `campaigns`, `campaign_members(role)`, `scenes(campaign_id, manifest_version)`,
`scene_states(scene_id, revision, state jsonb)`, `assets`, `asset_versions(manifest jsonb, storage_key, license)`,
`prefabs`, `sessions`, `audit_events(actor, command, result, at)`. Details when implemented.

## 9. Security summary *(threat model expands in M6)*

Untrusted clients; per-command authz; projection as single data choke point; uniform `NOT_FOUND` for hidden
targets; asset URLs authorized per viewer; upload limits (size, node/triangle/texture counts), no scripts in
imports, path traversal checks in manifests; rate limits per socket; campaign isolation on every query.

## 10. Performance plan *(targets, unmeasured)*

Target: 60 FPS on owner hardware (RTX 3060 Mobile) and ≥30 FPS on integrated GPUs (Iris Xe) for a 2–3 floor
house with ~300 entities; ≤4 shadow-casting lights; instancing for repeated modules; KTX2 textures; lazy floor
loading. Benchmarks: VTT-061. No numbers are measured yet.

## 11. Deployment *(planned)*

Local: `pnpm dev` (+ Docker Postgres in M2). Private deployment: one container (server serves static client) +
managed Postgres + S3-compatible storage; costs to be estimated with explicit assumptions before any provisioning.
