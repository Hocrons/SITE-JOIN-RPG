# 2026-12-06 — M3 slice 1: editor draft, undo/redo, scene.v1

- Owner chose to keep our own app (ADR-0008 Accepted). EDITOR.md v1 written: GM edits a local draft, publishes over
  HTTP (GM-only), server re-validates and sends per-viewer snapshots.
- Done: VTT-030 v1, VTT-034 v1 (see CHANGELOG). New deps: zustand, zundo, tinykeys (MIT).
- Verified: unit/integration tests (43 PASS), typecheck, build, `tools/visual-check/editor-flow.mjs` 8/8 PASS.
  Screenshot: assets/2026-12-06-editor-gm.png.
- Not run: manual editor use with real mouse on owner hardware.
- Next: VTT-031 gizmos (drei TransformControls) + grid snap, then VTT-032 structure builder.

## Slice 2 (same day): gizmos
- VTT-031 partial: TransformControls translate/rotate with snap; one undo step per drag. gizmo-flow 8/8 PASS with
  real handle drags (ring found via hover). Screenshot: assets/2026-12-06-gizmo-translate.png.
- Finding: pressing on empty space orbits the camera (expected), so missed handle picks look like camera moves.

## Slice 3 (same day): structure builder
- VTT-032 v1: walls, rooms (+hidden region), doors, windows; build-flow 6/6 PASS.
  Screenshots: assets/2026-12-06-build-gm.png, assets/2026-12-06-build-playerB.png (player sees layout, room fogged).

## Slice 4 (same day): outliner + prefabs
- VTT-036 v1 (react-arborist) and VTT-033 v1 (server prefab library). outliner-prefab-flow 9/9 PASS.
  Screenshot: assets/2026-12-06-outliner-prefab-gm.png. Secrecy fix: region follows the room under moved/placed objects.
- Found while testing: react-arborist v5 uses Enter/Backspace (added F2/Del); first-focus scroll jump (documented).

## Slice 5 (same day): lazy outliner + autosave
- VTT-039 and VTT-035 done; all 5 browser flows PASS on a fresh DB. Lesson: lazy-loading the small inspector caused
  a ~1 s first-selection delay in headless; only the heavy outliner is lazy now.
