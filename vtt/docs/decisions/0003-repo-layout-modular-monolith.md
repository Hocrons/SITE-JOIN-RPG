# ADR-0003: pnpm monorepo, modular monolith

- Status: **Accepted**
- Date: 2026-12-06

## Decision

Single repository, pnpm workspaces:

```text
packages/world-core   # pure domain: types, components, commands, projection, scene manifest validation
packages/protocol     # (M2) wire message schemas (zod), versioned
packages/tabletop-port# (M2/M5) integration port + mock adapter + contract tests (see ADR-0004)
apps/client           # Vite + React + R3F; later split an embeddable `packages/viewport` (R11)
apps/server           # (M2) Node server: HTTP + WebSocket, persistence adapter
tools/                # (M4) asset validation CLI, Blender scripts
```

One deployable server process (modular monolith) + static client. No microservices, queues, Redis or
Kubernetes until a measured need exists.

## Consequences

- Shared types between client/server without publishing packages.
- Dependency direction: apps → packages; `world-core` depends on nothing app-specific.
- TypeScript 7 (native compiler) is used for typechecking; if a tool requires the TS 5 compiler API
  (e.g., typescript-eslint), pin that tool separately (risk R-07).
