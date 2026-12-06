# ADR-0006: Server runtime and persistence

- Status: **Accepted** (2026-12-06, VTT-020) — supersedes the earlier "Proposed" draft of this ADR
- Date: 2026-12-06

## Context

M2 needs one authoritative server for 1 GM + a handful of players, durable state across restarts, and zero-friction
local setup for an AI-led workflow. Owner knows NestJS/Postgres/Docker/AWS.

## Decision

- **Runtime:** Node.js, **Fastify** for HTTP (health, dev login, later REST) + **ws** attached to Fastify's HTTP
  server at `/ws`. Single process (modular monolith). Run with `tsx` (dev and private MVP); a bundled build can come later.
  NestJS rejected for now: DI/decorators add weight without benefit for one realtime module; revisit if the HTTP API grows.
- **Concurrency:** one `SceneRoom` per active scene holds the authoritative `WorldState`. Commands are applied
  synchronously on Node's event loop → strictly serialized per scene (and per process). No locks needed.
- **Persistence:** `WorldRepository` port. First adapter: **SQLite via built-in `node:sqlite`** (no native deps),
  write-through after every applied command (state JSON + revision) plus an `audit_events` row. Adequate for a
  private single-host deployment (small state, low write rate). **PostgreSQL** adapter is deferred until a hosted
  multi-campaign deployment needs managed backups/replication (VTT-025b).
- **Auth (M2):** dev-only stub: `POST /api/dev/login { userId }` → opaque random token, enabled only with
  `VTT_DEV_AUTH=1`. Token is sent in the first WS message (`hello`), not in the URL (avoids logs). Role comes from
  server-side scene membership, never from the client. Real auth/campaign membership: VTT-050.
- **Limits:** WS `maxPayload` 64 KiB; zod validation of every client message; per-connection token-bucket rate limit;
  request-ID idempotency cache per connection.

## Consequences

- + `pnpm dev:server` works with no Docker. + Tests use a temp-file or in-memory SQLite.
- − Single process only; horizontal scaling would need sticky rooms or a shared bus (not needed at target scale).
- − node:sqlite is synchronous: fine for ~20–200 KB states; benchmark in VTT-061, move to async/Postgres if it shows up.
- Reversibility: high (repository port, protocol independent of storage).
