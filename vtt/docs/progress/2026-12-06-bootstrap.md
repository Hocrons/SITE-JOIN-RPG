# 2026-12-06 — Bootstrap (M0) and spike start (M1)

- Read the brief once; created project memory (CLAUDE.md, docs/*, ADR-0001..0006, specs for visibility,
  multiplayer draft, tabletop integration, requirements traceability).
- Stack decision (provisional): three.js + R3F web client, pure TS domain package, Node server in M2.
- Implemented `packages/world-core`: model, 7 commands, `projectWorld`, `validateWorld`, sample two-floor house.
  The payload-leak test caught a real leak (exempt structure kept the secret `regionId`) — fixed.
- Implemented `apps/client` spike: Sims-like camera with presets and focus, floor selector, roof toggle,
  automatic cutaway (exterior one-sided, interior two-sided), articulated cabinet door (hinge) and lockable
  drawer (slide) with a separate letter entity inside, viewer switch GM/A/B over local simulated authority.
- Headless Firefox screenshots confirmed rendering and per-viewer filtering (assets/). Headless FPS (60, vsync-capped,
  software/headless context) is not a performance measurement.
