# ADR-0005: glTF 2.0 / GLB as canonical runtime asset format

- Status: **Accepted (provisional)** — details in `docs/specs/ASSET_PIPELINE.md` before M4
- Date: 2026-12-06

## Decision

- Runtime assets are GLB (glTF 2.0 binary): meters, +Y up, right-handed, front facing +Z (glTF convention).
- Each asset has a versioned JSON manifest (`asset.v1`) validated by schema: identity, version, category,
  dimensions, license/provenance, articulated nodes (hinge/slide axis, limits), compartments, anchors,
  collision proxies, default behavior components. No executable content.
- FBX/OBJ are accepted only through an offline conversion step (Blender CLI), never loaded at runtime.
- Procedural reference assets (built in code) are used until the import pipeline exists; they follow the
  same node/pivot conventions so they can be replaced by GLBs.

## Consequences

- Vendor-neutral: any external generator (Meshy, Tripo, Blender, etc.) is acceptable if output is converted
  and annotated. Generator capabilities/licenses must be verified from official sources at VTT-070 (not yet done).
