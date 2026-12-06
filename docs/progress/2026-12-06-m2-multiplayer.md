# 2026-12-06 — M2 multiplayer slice

- Accepted ADR-0006 (SQLite via node:sqlite instead of starting with Postgres: zero setup, adequate for private single-host).
- Added protocol package, delta diffing, Fastify + ws server with SceneRoom, SQLite repository, dev auth.
- WS-level tests cover scenarios 1/2/3/6 plus reconnect, restart persistence, authz, idempotency and rate limiting.
- Client now networked by default; headless multi-tab E2E confirmed live reveal, forbidden GM command, server restart recovery.
- Bug found by E2E: client gave up if the server was down at page load → added retry with backoff.
- Tooling lesson: scripts that kill processes by command-line match must not run from a shell whose own command line
  contains the same words (killed the agent's shell twice).
