# Risks and assumptions

| ID | Risk | Impact | Likelihood | Mitigation | Status |
|---|---|---|---|---|---|
| R-01 | Secret leakage through payloads, asset URLs, reconnects, logs | High | Medium | ADR-0002 projection choke point; payload-inspection tests (VTT-027, VTT-060) | Open |
| R-02 | Articulated interiors hard to author from AI-generated meshes (single closed mesh) | High | High | Asset contract with named nodes/pivots; import wizard node mapping; procedural reference assets | Open |
| R-03 | GM editor scope explodes | High | High | Modular pieces, prefabs, strict M3 scope, prioritize workflows from scenario 5 | Open |
| R-04 | Multi-floor interiors with shadows too slow on integrated GPUs | Medium | Medium | Light/shadow budget, cutaway culling, benchmarks VTT-061, quality presets | Open |
| R-05 | Integration with unknown tabletop app conflicts (auth, IDs, React versions) | High | Medium | Port/adapter, external refs, embeddable viewport, discovery VTT-090 | Open (blocked on access) |
| R-06 | Concurrency bugs (duplicate items, stale actions) | High | Medium | Per-scene serialized command queue, single-location containment invariant, tests | Open |
| R-07 | TypeScript 7 native compiler incompatible with tools needing TS compiler API (lint plugins) | Low | Medium | Pin TS 5.x only for such tools if needed | Open |
| R-08 | IP/trademark issues using "Ordem Paranormal" publicly | Medium | Medium | Original assets/names; legal review before public release (VTT-092) | Open |
| R-09 | Claude usage budget limits progress | Medium | High | Compact docs, bounded tasks, checkpoints | Open |
| R-10 | Asset uploads as attack vector (zip bombs, huge textures, path traversal) | High | Medium | Limits and validation (VTT-040, VTT-060), no scripts | Open |
| R-11 | Client bundle 1.2 MB (331 KB gzip) in spike; slow first load on weak connections | Medium | High | Code-split viewport/editor, lazy-load drei helpers, measure in VTT-061 | Open |

## Assumptions (to verify)

- A-01: Engine comparison in ADR-0001 is based on general knowledge, not re-verified official docs this session.
- A-02: Target group: 1 GM + 4–6 players; owner to confirm.
- A-03: Map structure (walls/floors) is **not** confidential by default; per-scene flag allows withholding it.
- A-04: Desktop browsers (Chromium/Firefox recent) with WebGL2 are the target; WebGPU optional later.
- A-05: The tabletop app uses React (stated); version, state management and backend unknown.
