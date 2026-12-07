# ADR-0007: Reuse-first policy and library map

- Status: **Accepted** (owner request, 2026-12-06)
- Date: 2026-12-06

## Context

The owner asked to prioritize existing tools over building our own. Usage budget is constrained (R-09), and every
custom subsystem costs tokens to build *and* to maintain across sessions.

## Decision

Before implementing any non-trivial capability, check this map (and the ecosystem) for a maintained library or
tool. Build custom only when: (a) it is the product's differentiator or security boundary, (b) no option fits the
constraints (server-side secrecy, React embedding, license), or (c) the integration cost exceeds a small custom
implementation. Record the choice in the task's evidence; new dependencies need license + maintenance check.

Versions/licenses below were checked on npm 2026-12-06; re-check when adopting. "Verify" = capability not yet confirmed.

| Need (task) | Use | Custom part that remains |
|---|---|---|
| Camera, helpers (done) | drei `CameraControls` (camera-controls) | Presets/focus glue |
| Transform gizmos (VTT-031) | drei `TransformControls` / `PivotControls` | Snapping rules, command emission |
| Undo/redo (VTT-030, adopted) | `zustand` + `zundo` (MIT) for editor draft | Edit ops in world-core |
| Editor panels/layout (VTT-036) | `react-arborist` (MIT) hierarchy tree + drag — **adopted**; `dockview` docking — **not adopted in M3** (fixed panels suffice; revisit M5); Radix UI primitives | Inspector forms per component |
| Map UI shell (UI-1, adopted 2026-12-07) | Radix primitives `@radix-ui/react-{tooltip,tabs,dropdown-menu,context-menu,dialog,toggle-group}` (MIT), `react-resizable-panels` (MIT) side panel, `lucide-react` (ISC) icons, `cmdk` (MIT) command palette, `@fontsource-variable/inter` (OFL-1.1) self-hosted font. Versions pinned to releases older than pnpm's minimum release age (no exclusions). | Shell layout, theme tokens, panels |
| Quick dev/debug inspector | `leva` (MIT) — dev only | — |
| Keyboard shortcuts (adopted M3) | `tinykeys` (MIT) | Shortcut map |
| Picking/raycast perf (VTT-061) | `three-mesh-bvh` (MIT), drei `Bvh`, `Instances`, `Detailed` (LOD) | — |
| Perf HUD | `r3f-perf` (MIT), drei `PerformanceMonitor` | — |
| FX, mist, post (VTT-082) | `@react-three/postprocessing` (MIT), drei `Sparkles`/`Cloud`, three fog | Horror presets |
| Audio (VTT-056) | three `PositionalAudio`; `howler` (MIT) for music/UI | GM audio controls |
| Physics/collision (VTT-028/083) | `@react-three/rapier` (license: verify) | Only if movement needs it |
| Pathfinding (VTT-083) | `recast-navigation` (MIT) | — |
| glTF validation/optimization (VTT-040/044) | `@gltf-transform/core` (MIT) — **adopted** for parsing/inspection; `@gltf-transform/functions` + `@gltf-transform/extensions` (MIT) for VTT-044, with `meshoptimizer` (MIT, geometry compression, server + client decoder via three) and `sharp` (Apache-2.0, texture resize, CLI devDependency only, never in the GM's server bundle) — adopted 2026-12-07; Khronos `gltf-validator` **not adopted** (last npm build is a 2024 dev release) | Our `asset.v1` semantic checks |
| GLB → React components | `gltfjsx` (MIT) — tooling only | — |
| FBX/OBJ conversion | Blender CLI (`bpy`) scripts | Thin scripts |
| Free assets | Kenney, Quaternius (CC0), Poly Haven (CC0 textures/HDRIs/models) — verify each license | Provenance records |
| Rigged characters/animations (VTT-080) | Mixamo (Adobe account; verify terms), Quaternius rigged packs | Retarget glue |
| Manifest schema for external AI | zod 4 `z.toJSONSchema` (verify API) | — |
| Auth (VTT-050) | `better-auth` (MIT) self-hosted **or** the tabletop app's identity (decide at VTT-090); AWS Cognito if hosted on AWS | Membership/roles |
| DB access/migrations (M5) | `drizzle-orm` (Apache-2.0) or `kysely` (MIT) over SQLite/Postgres | Repository adapters |
| SQLite backups (VTT-063) | Litestream (verify current status) → S3 | Ops docs |
| HTTP hardening (VTT-02A/060) | `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/static`, `@fastify/multipart` (MIT) | WS Origin check |
| Browser E2E (VTT-029) | `@playwright/test` (Apache-2.0) — **adopted** 2026-12-06 (`e2e/`), replaced editor puppeteer flows | Test scenarios |
| Lint/format | `@biomejs/biome` (no TS compiler API dependency → TS 7 safe, R-07) | Config |
| i18n (VTT-085) | `i18next` (MIT) when a 2nd language is needed | — |
| Client state (as UI grows) | `zustand` (MIT) | — |
| Private deployment (VTT-057) | Docker + Caddy (automatic TLS) | Compose file |
| Rules, sheets, dice, initiative | The owner's tabletop app (ADR-0004) | Port/adapter only |

## Kept custom (deliberately)

- **Projection/secrecy, commands, deltas** (`world-core`): the product's security boundary; small and fully tested.
- **Realtime transport** (`apps/server`, ~400 lines): Colyseus (MIT) was considered; its per-client state filtering
  must be verified and would replace tested code for little gain at 1 GM + ≤6 players. Re-evaluate only if we need
  matchmaking, horizontal scaling or reconnection features we lack.
- **Cutaway logic, articulated-part mapping, fog regions**: no fitting library; thin layers over three.js.

## Existing VTT as base

Evaluated in ADR-0008: owner chose to keep our own app (2026-12-06).
