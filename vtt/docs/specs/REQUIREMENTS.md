# Requirements traceability (v0.1)

Source: brief R1–R11 and acceptance scenarios 1–8. Priority: P0 = MVP must, P1 = MVP should, P2 = post-MVP.

| Req | Summary | Priority | Tasks | Acceptance |
|---|---|---|---|---|
| R1 | 3D world, Sims camera, floors, cutaways, scale | P0 | VTT-011, 032, 061 | Scenario 2; VTT-011 AC |
| R2 | Interactive objects, articulated interiors, containment | P0 | VTT-010, 011, 042, 045 | Scenarios 1, 6 |
| R3 | GM controls (prep + live), undo for editor | P0 | VTT-030..037, 051, 052 | Scenario 3 |
| R4 | Fog/visibility enforced server-side | P0 | VTT-010, 023, 027, 041, 052, 060; 081 deferred | Scenario 2 |
| R5 | Characters & movement | P0 (basic) / P2 (rigs, navmesh) | VTT-028, 054; 080, 083 deferred | Scenario 3 |
| R6 | Scene editor, prefabs, manifest | P0 | VTT-030..036 | Scenario 5 |
| R7 | External AI asset pipeline | P0 (contract/import) / P1 (CLI, prompts) | VTT-040, 042..046, 070 | Scenario 4 |
| R8 | Multiplayer, persistence, reconnect | P0 | VTT-020..027, 050, 063 | Scenarios 1, 6 |
| R9 | UI/UX, accessibility | P0 | VTT-011, 050..053, 062 | Manual UX checklist (TBD in UX.md) |
| R10 | Immersion; rules via tabletop boundary | P1 (light/ambience) / P2 (FX) | VTT-037, 056, 082; VTT-R01 | — |
| R11 | Tabletop integration readiness | P0 (port+mock) / blocked (real) | VTT-055, 058, 090, 091 | Scenario 8 |
| — | Resumable AI-led workflow | P0 | VTT-001 | Scenario 7 |

## Scenario → test mapping

| Scenario | Automated (planned) | Manual |
|---|---|---|
| 1 Interactive interior | world-core unit tests (VTT-010) ✔ started; WS tests (VTT-027) | Spike checklist |
| 2 Free camera without spoilers | projection tests; WS payload inspection | Two browsers |
| 3 Live GM control | WS authz tests | Live session |
| 4 Asset pipeline | validator tests (VTT-040) | Import wizard |
| 5 Editor round trip | manifest round-trip tests (VTT-034) | Editor |
| 6 Concurrent multiplayer | double-collect unit test ✔ started; WS race test | — |
| 7 Agent resumption | — | Fresh session with continuation prompt |
| 8 Integration readiness | contract tests with mock (VTT-055) | — |
