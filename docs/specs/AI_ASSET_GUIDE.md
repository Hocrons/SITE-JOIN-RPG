# AI asset guide — prompts, style and generator survey (VTT-046, VTT-070)

Status: v1, 2026-12-06. The app never calls these services (core works without AI). Everything a generator
produces must go through: cleanup in Blender → `asset.json` (wizard or by hand) → `pnpm asset validate` → upload.
See docs/specs/ASSET_PIPELINE.md for the contract.

## What generators do and do not give you

Text/image-to-3D tools output **one fused mesh with baked textures**. Do not expect: separate movable parts,
real interiors (a cabinet is usually a solid block), clean topology, correct pivots, meter scale or collision
meshes. Some tools offer part segmentation or auto-rigging (see survey); results still need checking. Plan to:
split parts, hollow interiors, set origins, scale to meters, name nodes, and decimate to the budget.

## Visual style guide (horror / investigation, original identity)

- Grounded 1970s–1990s Brazilian interiors and objects: worn wood, chipped enamel, yellowed paper, rust,
  ceramic tiles, linoleum, floral wallpaper. Paranormal elements are sparse and wrong-feeling, not gory.
- Stylized-realistic, mid-detail. Readable silhouettes from a top/iso camera at 5–15 m.
- Palette: desaturated browns, olive, dirty cream, cold grey; accents only for the paranormal (deep red,
  sickly green-white glow). No neon, no cartoon outlines.
- PBR, roughness-heavy (0.6–0.95), little metal. Textures ≤ 2048 px (props 512–1024 px), PNG/JPEG.
- Neutral, even lighting in the texture (no baked shadows or highlights): the VTT lights the scene.
- Never copy existing franchises, logos, characters or recognizable sets; prompts describe generic objects.

## Budgets (targets, to benchmark in VTT-061)

| Category | Triangles | Textures |
|---|---|---|
| item / prop | ≤ 5k | 1 × 512–1024 px |
| furniture | ≤ 20k | 1–2 × 1024 px |
| character / creature | ≤ 50k | 1–2 × 2048 px |
| architecture (modular piece) | ≤ 30k | tileable 1024 px |
| environment (whole scene) | ≤ 200k | atlas ≤ 2048 px |

## Prompt templates (copy-ready, English)

Shared suffix (append to every prompt):
`stylized realistic, worn and aged, muted desaturated colors, PBR materials, neutral flat lighting, no baked shadows, clean silhouette, game-ready low poly, single object centered, plain background`

1. **Static prop** — `An old rotary telephone in faded cream bakelite, chipped edges, coiled cord, sitting upright, 1980s Brazilian household, <suffix>`
   After: scale to ~0.22 m wide, origin at base center, category `prop`, no parts.
2. **Hinged cabinet with separate interior** — `A tall 1970s wooden wardrobe with one hinged front door and one drawer at the bottom, door and drawer as separate pieces, hollow interior with one shelf, visible empty space inside, dark varnished wood with scratches, brass handles, front view facing camera, <suffix>`
   After (Blender): separate door/drawer if fused (Edit Mode → P), hollow the body if solid, door origin on
   the hinge edge, drawer origin at its closed position; names `Door`, `Drawer`; height ~1.9 m.
3. **Humanoid** — `A paranormal investigator in a worn trench coat and scarf, holding a flashlight, neutral A-pose, arms slightly away from body, full body, 1.75 m adult, realistic proportions, <suffix>`
   After: A-pose helps auto-rigging; static miniature first (category `character`), skeletons later.
4. **Creature** — `A gaunt shadow-like humanoid creature with elongated limbs and a cracked porcelain mask, ash-grey skin, tattered dark cloth, standing, unsettling but not gory, 2.1 m tall, <suffix>`
   After: category `creature`; keep hidden in unrevealed regions (secrecy is server-side).
5. **Modular wall** — `A modular interior wall segment 2 m wide 3 m tall 0.15 m thick, faded floral wallpaper on one side with water stains, plaster on the other, straight edges for tiling, <suffix>`
   After: exact 2 × 3 × 0.15 m, origin at bottom center; prefer the VTT's own wall builder for layout and
   use these as decorative variants.
6. **Complete scene layout** — `Top-down orthographic floor plan of a small abandoned two-bedroom house: living room, kitchen, office, narrow hallway, bathroom, stairs; furniture outlines, doors and windows marked, scale bar, clean lines, no text labels`
   Use as a 2D reference image to build rooms with the VTT tools — not as a single imported mesh.

## Post-generation checklist (Blender 4.x)

1. Import; apply scale (Ctrl+A → Scale) so 1 unit = 1 m; `tools/blender/convert_to_glb.py --scale 0.01` for cm.
2. Model faces +Y in Blender (= +Z front in glTF/VTT after export); base on the floor, centered (`--origin-floor`).
3. Separate movable parts; set each origin (hinge line / closed position); name nodes in ASCII.
4. Decimate to budget; resize textures; remove hidden faces and unused materials.
5. Export GLB (+Y up, embedded). `pnpm asset optimize` (lossless) then `pnpm asset validate`.
6. Import with the wizard; test-open parts; record license/source/generator honestly.

## Generator survey (VTT-070) — checked 2026-12-06

Confidence: **official** = vendor docs/feature pages; **secondary** = reviews/blogs (conflicting numbers).
Prices and terms change: re-check the vendor's pricing and terms pages before paying or publishing assets.
No paid account was created and no generation was run.

| Tool | What it offers (confidence) | Export | License / cost (confidence) |
|---|---|---|---|
| Meshy | Text/image → 3D; auto-rigging + animation presets for characters (official) | FBX, GLB, USDZ (official) | Free tier output CC BY 4.0 (attribution); paid tiers from ~US$20/month for commercial use without attribution (secondary) |
| Tripo | Text/image → 3D; part segmentation, "generate in parts" (official) | GLB, FBX, OBJ, USD, STL (secondary) | Free output non-commercial/public; paid ~US$20/month+ grants commercial rights (secondary) |
| TRELLIS.2 (Microsoft, open weights) | Image → 3D, run locally (secondary) | GLB | MIT, ~24 GB VRAM GPU (secondary); owner's RTX 3060 Mobile likely insufficient |
| Hunyuan3D 2.1 (Tencent, open weights) | Image → 3D, run locally (secondary) | GLB | Tencent community license: excludes EU/UK/South Korea, MAU cap (secondary) — check before use |
| Blender (manual) | Full control: parts, pivots, cleanup, conversion | GLB | GPL tool; your output is yours |
| Kenney / Quaternius / Poly Haven | Ready assets (furniture, props, textures) | GLB/FBX/textures | CC0 (verify per pack) |

Recommendation: start with CC0 packs + Blender for interactive furniture; use Meshy/Tripo (paid tier, for
commercial-safe terms) for one-off props, creatures and miniatures; keep `license.generator` and `source` filled.

Sources: docs.meshy.ai/en/webapp/guides/animate · meshy.ai/features/ai-auto-rigging ·
tripo3d.ai/features/ai-model-segmentation · secondary: meshy/tripo reviews (aifordigitalmarketing.com,
costbench.com, voyager.so/blog/tripo-ai-review), supavoxel.com/compare/hunyuan3d-vs-trellis-2,
builderai.tools/blog/single-image-to-3d-model-pipeline-2026.
