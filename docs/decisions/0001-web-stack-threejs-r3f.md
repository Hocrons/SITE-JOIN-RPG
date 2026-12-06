# ADR-0001: Web client with three.js + React Three Fiber

- Status: **Accepted (provisional)** — confirm at spike gate VTT-012
- Date: 2026-12-06

## Context

The VTT needs: browser-friendly multiplayer distribution, a Sims-like camera with cutaways, articulated
interactive objects, an in-app scene editor, server-enforced secrecy, and — mandatory (R11) — eventual
integration into the owner's existing **React** tabletop application. Development is AI-led by one owner
(TS/React/Node expertise). Graphics target is stylized horror/investigation, not AAA realism.

## Options considered

| Criterion | three.js + R3F | Babylon.js | PlayCanvas | Godot (web export) | Unity WebGL | Unreal |
|---|---|---|---|---|---|---|
| React integration (R11) | Native components; embeddable package | Possible (react-babylonjs, less used) | Imperative, wrapper needed | iframe/canvas, separate lifecycle | iframe/canvas, heavy | Pixel streaming only |
| Browser load / distribution | Small, tree-shakable | Medium | Small | Large WASM, slower start | Very large, slow start | Not viable in browser |
| Editor inside the product | Must build (we need a GM-facing editor anyway) | Must build (Inspector is dev-only) | Cloud editor is for devs, not GMs | Godot editor is dev-only | Dev-only | Dev-only |
| glTF/GLB, PBR, shadows | Mature (GLTFLoader, KTX2, Draco, Meshopt) | Mature, more built-in | Mature | Good | Good | Good |
| Physics | Optional add-on (Rapier) | Havok plugin | Ammo | Built-in | Built-in | Built-in |
| AI-led maintainability | Huge corpus of examples, plain TS | Good TS, smaller corpus | Smaller corpus | GDScript/C# + separate toolchain | C#, binary scenes, licensing | C++/Blueprints, heavy |
| Licensing / cost | MIT | Apache-2.0 | MIT engine | MIT | Proprietary terms | Proprietary royalty terms |
| Shared TS domain with server | Same language end to end | Same | Same | No | No | No |

Facts above reflect general, long-standing characteristics of these engines; specific version features
were not re-verified from official sources in this session (marked as assumption A-01 in `docs/RISKS.md`).
Current npm versions observed on 2026-12-06: three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9.

## Decision

Use **three.js** via **React Three Fiber** (plus selected **drei** helpers) for the client renderer, Vite for
bundling, TypeScript everywhere. Keep world rules in a renderer-agnostic package (`packages/world-core`), so
the renderer is an adapter consuming projected state.

Babylon.js is the credible fallback (more built-in features) if the spike exposes blocking gaps in
three.js (e.g., shadow/light performance in multi-floor interiors). Desktop engines are rejected for the
MVP mainly due to React integration cost and browser distribution friction.

## Consequences

- + Direct path to an embeddable React viewport package for the existing tabletop app.
- + One language across client, server, domain and contract tests.
- − We build the editor, gizmos, cutaway logic and asset tooling ourselves (partially offset by drei).
- − Physics/navmesh are add-ons; we only add them when justified (R5).
- Reversibility: medium. Domain/protocol packages survive a renderer swap; `apps/client/src/scene/*` would be rewritten.

## Evidence / gate

Spike VTT-010..VTT-012: two-floor building, orbit camera with presets, wall/roof cutaway, articulated cabinet
and drawer with a separate item, frame-time observation on owner hardware.
