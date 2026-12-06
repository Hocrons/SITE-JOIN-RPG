# Changelog

Verified changes only, grouped by milestone/date.

## M0/M1 — 2026-12-06

- VTT-001: Project memory and architecture docs, ADR-0001..0006. (docs)
- VTT-002: pnpm monorepo, TypeScript 7 strict, vitest, Vite 8 client. `pnpm test`/`typecheck`/`build` PASS.
- VTT-010: `@vtt/world-core` — world model, commands (open/close/collect/move/setHidden/setRegionRevealed/setLocked),
  per-viewer projection, integrity validation, sample house. 16 unit tests PASS. Fixed region-ID leak found by tests.
- VTT-011 (partial): R3F spike client with camera presets/focus, floors, roof, wall cutaway, articulated cabinet
  and drawer, viewer switch. Verified by headless screenshots; manual checklist on owner hardware pending (VTT-012).
