# Changelog

Verified changes only, grouped by milestone/date.

## M0/M1 — 2026-12-06

- VTT-001: Project memory and architecture docs, ADR-0001..0006. (docs)
- VTT-002: pnpm monorepo, TypeScript 7 strict, vitest, Vite 8 client. `pnpm test`/`typecheck`/`build` PASS.
- VTT-010: `@vtt/world-core` — world model, commands (open/close/collect/move/setHidden/setRegionRevealed/setLocked),
  per-viewer projection, integrity validation, sample house. 16 unit tests PASS. Fixed region-ID leak found by tests.
- VTT-011 (partial): R3F spike client with camera presets/focus, floors, roof, wall cutaway, articulated cabinet
  and drawer, viewer switch. Verified by headless screenshots; manual checklist on owner hardware pending (VTT-012).

## M2 — 2026-12-06

- VTT-020: ADR-0006 accepted (Fastify + ws, SQLite via node:sqlite, dev auth stub).
- VTT-021: `@vtt/protocol` v1 — strict zod schemas for hello/command/ping; typed server messages. 2 tests PASS.
- VTT-023: `diffProjections`/`applyDelta` in world-core (re-hide produces removes). 2 tests PASS.
- VTT-022/024/025: `@vtt/server` — SceneRoom (serialized commands, per-viewer deltas, presence), dev login, membership
  roles, SQLite write-through persistence + audit, idempotency cache, token-bucket rate limit, 64 KiB frame cap.
- VTT-027: WS integration suite (scenarios 1, 2, 3, 6, reconnect, restart persistence, authz, idempotency, rate limit). 8 PASS.
- VTT-026: client network session (snapshot/deltas, auto-reconnect with re-login, presence, status), `?user=`/`?local=1`,
  Vite proxy, `pnpm dev` runs server + client. Fixed: client never retried when the server was down at page load.
