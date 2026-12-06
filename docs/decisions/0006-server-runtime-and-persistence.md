# ADR-0006: Server runtime and persistence

- Status: **Proposed** — finalize at start of M2 (VTT-020)
- Date: 2026-12-06

## Proposal

- Node.js + **Fastify** (HTTP) + **ws** (WebSocket) as a single process. NestJS considered: owner knows it,
  but its DI/decorator weight adds little to a single realtime module; revisit if the HTTP surface grows.
- Commands over WebSocket with `{ v, type, requestId, expectedRevision }`; server replies with ack/error and
  pushes per-viewer deltas (see `docs/specs/MULTIPLAYER.md`).
- Persistence behind a `WorldRepository` port. Target: **PostgreSQL** (Docker locally, managed later),
  world state stored as versioned JSONB documents per scene + relational tables for users/campaigns/
  memberships/assets. Local zero-setup alternative: `node:sqlite` adapter for tests/dev.
- Object storage (S3-compatible) for assets; served through authorization-checked URLs, never guessable
  public paths for secret assets.

## Open questions

- Single-document scene state vs normalized entity rows (concurrency granularity). Initial lean: one
  in-memory authoritative state per active scene, persisted as a snapshot + revision with write-behind.
