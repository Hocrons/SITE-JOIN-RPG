# ASSET_PIPELINE spec (M4)

Status: **v1 draft, 2026-12-06**. Decisions: ADR-0005 (glTF/GLB + `asset.v1`), ADR-0007 (reuse).
Tasks: VTT-040..046, VTT-070. Acceptance: scenario 4 of the brief.

## Flow

external tool (Blender, Meshy, Tripo, Kenney…) → local cleanup/conversion to GLB (VTT-044 CLI/Blender script)
→ `asset.json` manifest (by hand, CLI or import wizard) → **upload** (GM) → server validation + inspection report
→ asset version stored → wizard preview / part setup (VTT-043) → **prefab** (`prefab.v1`, existing library)
→ placement as usual. No AI service is called by the app.

## Conventions (ADR-0005)

- GLB only at runtime (glTF 2.0 binary, buffers and images embedded). Meters, +Y up, right-handed, front = +Z,
  origin at the floor contact point, centered on X/Z.
- Articulated parts are **separate named nodes**; a node's origin is its pivot (hinge line or slide start).
  Names: ASCII `[A-Za-z0-9_.-]`, unique in the file.
- Allowed required extensions: `KHR_materials_emissive_strength`, `KHR_texture_transform`, `KHR_materials_unlit`,
  `KHR_mesh_quantization`, `EXT_meshopt_compression` (client decodes with three's MeshoptDecoder, 2026-12-07),
  `KHR_texture_basisu` (KTX2 images, `image/ktx2`; client KTX2Loader with the Basis transcoder Vite ships).
  Others (e.g. Draco) are rejected (warn when only used).

## `asset.v1` manifest

```jsonc
{
  "format": "asset.v1",
  "id": "gaveteiro-antigo",          // [a-z0-9-]{3,64}, unique on the server
  "name": "Gaveteiro antigo",
  "category": "furniture",           // furniture|prop|item|character|creature|architecture|environment
  "file": "model.glb",               // relative, .glb, no '..', no absolute/URL
  "dimensions": [0.9, 1.2, 0.45],    // expected bounds (m); report warns if the GLB differs > 10 %
  "license": { "id": "CC0-1.0", "author": "…", "source": "https://…", "generator": "Blender" },
  "parts": [                          // optional; each becomes a child entity of the placed root
    { "node": "Door", "name": "Porta", "openable": { "motion": "hinge", "axis": [0,1,0], "openAmount": -1.9 } },
    { "node": "Drawer", "name": "Gaveta", "openable": { "motion": "slide", "axis": [0,0,1], "openAmount": 0.3 },
      "container": { "slots": ["inside"] }, "lockable": { "locked": false } }
  ],
  "root": { "container": { "slots": ["shelf"] }, "inspectable": { "title": "…", "description": "…" } }
}
```

A container (root or part) may list `"coveredBy": ["Door", …]`: part nodes that must be openable parts; the placed
container's `coveredBy` points at those part entities, so its contents stay hidden from players until one of them is
open (a cabinet whose door is a separate part). A part may be only a container (e.g. a cabinet bay floor) with no
motion of its own.

Runtime state (open/locked, contents, region) never lives in the manifest. `license.id` is an SPDX id or
`LicenseRef-own` / `LicenseRef-proprietary`; required. Unknown keys are rejected (no executable content).

## Server validation (upload, GM only)

- Hard limits: GLB ≤ 32 MiB, manifest ≤ 64 KiB, ≤ 512 nodes, textures ≤ 4096 px, no external URIs,
  parse with `@gltf-transform/core` (MIT); errors are returned as a list, nothing is stored on failure.
- Budgets (warnings, initial targets to benchmark — VTT-061): triangles item/prop 5k, furniture 20k,
  character/creature 50k, architecture 30k, environment 200k; textures > 2048 px; > 8 materials.
- Every `parts[].node` must exist; parts may not nest inside each other; dimensions vs bounds (warn).
- Report (stored with the version): triangles, bounds, node list with pivot position relative to the root,
  textures, warnings. Files stored content-addressed (`<sha256>.glb`) under `VTT_ASSETS` (default `data/assets`).

## Delivery and secrecy

- `GET /api/assets/:id/:version/model.glb`: the uploader (GM), or any member of a scene whose **projection for
  that user** references the asset. A monster in an unrevealed room is not downloadable by players (uniform 404).
- Responses `Cache-Control: private, max-age=31536000, immutable` (versions never change).

## Scene model

`visual: { kind: 'asset', assetId, version, size, node?, exclude? }` — `size` is the bounding box (used for
footprints/clearance like procedural sizes); a part entity renders only `node` (moved so its pivot is the entity
origin); the root renders the file without the `exclude`d part nodes. Missing/failed files render a labeled
placeholder box (never blocks the scene).

Categories `character` and `creature` become **tokens** when placed (kind `character`, `movable`, `creature.size`
guessed from `dimensions` by `sizeFromDimensions`, characters get a private inventory, creatures start hidden), so
they follow the book map rules and can be linked to a site sheet in the inspector (2026-12-06).

## CLI and Blender (VTT-044)

- `pnpm asset validate <folder> [--json]`: the server's upload checks on a local package (asset.json + GLB); the
  GLB must resolve inside the folder (symlinks included). Exit 0 valid, 1 invalid, 2 usage.
- `pnpm asset optimize <folder> <new-folder> [--dry-run] [--texturas=<px>|--sem-limite-textura] [--sem-meshopt] [--ktx2]`:
  dedup/weld/prune into a new folder; textures larger than the category cap are shrunk (item 512, architecture
  2048, everything else 1024; `TEXTURE_CAP_PX`; textures within the cap are never re-encoded), then lossless meshopt
  geometry compression (vertex reorder + `EXT_meshopt_compression`, no quantization). Node transforms are never
  changed (part pivots stay exact). Refuses in-place or existing output; fails if a part node would disappear.
  Why: every texture is uploaded uncompressed (2048² ≈ 22 MB of GPU memory with mipmaps, 4096² ≈ 90 MB); on an
  integrated GPU that is system RAM. Necroterio HD: 52 → 34 MB.
  `--ktx2` (opt-in): GPU-compressed textures via KTX-Software `toktx` (PATH, `VTT_TOKTX` or
  `~/.local/opt/ktx-software-*`): normal maps UASTC+zstd, everything else ETC1S. Measured on necroterio HD
  (2026-12-07): same FPS on Iris Xe and RTX 3060, but 49 vs 33 MB, load ~4× slower (transcoding) and +300 MB JS
  heap, so it is **not the default**; use it only when GPU memory is the limit (very large scenes).
- `blender -b -P tools/blender/convert_to_glb.py -- in.fbx out.glb [--dry-run] [--scale 0.01] [--origin-floor]`.
- Prompts, style guide and generator survey: docs/specs/AI_ASSET_GUIDE.md.

## Import wizard (VTT-043)

'Assets 3D' → 'Assistente de importação (só o GLB)': the GLB is parsed **in the browser** for preview only (refused
before parsing if it references external/data URIs). Named glTF nodes are listed (three's sanitized names are
mapped back through `userData.name`, so Blender names like `Door.001` work); names containing door/porta/lid/tampa
or drawer/gaveta are pre-marked as hinge/slide parts. The GM sets name, id, category, license (SPDX or
`LicenseRef-own`), author, source, generator, shelf, description and per part motion/axis/amount (degrees or m),
container, locked; 'Testar abertura' animates the parts in the preview (assumes unrotated part parents).
Unit (> 30 m) and Z-up hints show immediately. 'Validar' runs the server dry run (the server stays the authority);
'Baixar asset.json' exports the manifest. Scale/axis are not rewritten in the browser: fix and re-export (hints say how).

## Thumbnails

256 px PNGs made in the GM's browser: assets from the wizard preview (crop around the model, sent with the upload as
`thumbnail`), prefabs from the live viewport when saved (crop around the object) or copied from their asset. Server
accepts only PNG ≤ 256 KiB and ≤ 512 px (signature + IHDR check), stored in SQLite next to the row; asset thumbs use
the GLB's authorization, prefab thumbs owner-only. Missing thumbnails show an empty box. Imports via
'asset.json + GLB' (no preview) have none.

## Later slices

Wizard part editing + preview (VTT-043), CLI + Blender conversion (VTT-044), more reference assets (VTT-045),
prompt/style guide (VTT-046), LOD/compression, skeletal characters.
