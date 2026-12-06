# Project agent instructions

This folder (`vtt/`) lives inside the Paratus site repo (root = Next.js + Supabase site; see ../README.md).
The VTT is its own pnpm workspace: run commands from `vtt/`. Map rules: docs/specs/MAP_RULES.md. Deploy: docs/DEPLOY_AZURE.md.

Ordem VTT: original 3D virtual tabletop (horror/investigation, Ordem Paranormal-compatible). Brief: docs/PRODUCT_BRIEF.md.

## Mandatory rules

- Communicate with the owner exclusively in pt-BR; source code and technical identifiers in English. Product UI in pt-BR.
- You are responsible for planning, implementing, testing and documenting the product directly in this repository.
- On a new session, read docs/PROJECT_STATUS.md, inspect Git status and recent history, and consult the relevant entries of docs/BACKLOG.md, docs/ROADMAP.md and docs/ARCHITECTURE.md. Read detailed specs or ADRs only as needed.
- Treat the repository as durable context; do not depend on previous conversations or assume work has been done.
- Before changing code, identify the active task, its acceptance criteria and relevant architectural constraints.
- At each meaningful checkpoint and before ending a task/session, persist actual progress, remaining work, blockers, tests and the next action. Update canonical docs when their facts change.
- Do not mark an unverified feature DONE. Record failed and unrun tests explicitly (PASS / FAIL / NOT RUN / BLOCKED).
- Preserve the owner's changes and do not make costly, destructive, external or irreversible changes without authorization. Local commits are allowed; pushing to the `vtt-3d` branch of the Paratus repo was authorized by the owner (2026-12-06); never push to `main`, deploy, buy or create paid resources without explicit approval.
- Hidden narrative data must be protected by server-side authorization; hiding geometry in the renderer is insufficient.
- Core application workflows must remain usable without integrated AI services.
- Preserve the boundary with the future React tabletop-management integration: the VTT owns spatial/world concerns; do not duplicate the full tabletop rules engine or sheet system. Read docs/specs/TABLETOP_INTEGRATION.md when changing shared-domain contracts.
- Treat subscription usage as constrained: read only relevant files and sections, avoid repeated scans or loading the full brief, use focused tool output and tests, and update documentation incrementally.
- Work on one bounded task or vertical slice at a time. Avoid unnecessary subagents, speculative redesigns, repeated completed work, verbose chat and oversized always-loaded instructions. Preserve necessary testing and security verification.
- Create a compact checkpoint before context resets or model changes; new sessions must resume from repository state, not chat history.
- Reuse first (ADR-0007): before building a capability, check docs/decisions/0007-reuse-first.md for an existing library/tool; build custom only for differentiators/security boundaries or when nothing fits. Check license and maintenance before adding a dependency.
- The original product brief is at docs/PRODUCT_BRIEF.md (pointer to /ORDEM_VTT_MASTER_PROMPT.md); read relevant sections only if requirements need clarification.

## Stack (ADR-0001, provisional until spike gate VTT-012)

- pnpm workspaces monorepo, TypeScript strict, ESM. Node >= 22.
- `packages/world-core`: pure TS domain (scene model, components, commands, visibility projection). No DOM, no Three.js, no I/O.
- `apps/client`: Vite + React + React Three Fiber (three.js). Rendering consumes *projected* state only.
- `packages/protocol`: wire schemas (zod), protocol v1. `apps/server`: Fastify + ws, `SceneRoom`, SQLite (`node:sqlite`) via `WorldRepository` (ADR-0006).

## Commands

```bash
pnpm install          # install workspace deps
pnpm dev              # server (:8787, dev auth) + client (http://localhost:5173, proxies /api and /ws)
pnpm dev:server       # server only; env: PORT, VTT_DB (default apps/server/data/vtt.sqlite), VTT_DEV_AUTH=1
pnpm test             # all unit tests (vitest)
pnpm typecheck        # tsc --noEmit on every package
pnpm build            # production build of all packages/apps
pnpm e2e              # Playwright browser suite (Firefox + Chromium), own ports/DB
pnpm asset validate <dir> | optimize <dir> <out>   # asset package CLI (docs/specs/ASSET_PIPELINE.md)
```

## Architecture invariants

- Domain logic lives in `packages/world-core`; React/Three code must not own world rules.
- Clients receive only `projectWorld(state, viewer)` output; never send full state to players.
- Scene-instance IDs are VTT-owned; external character-sheet IDs are stored as references, never reused as IDs.
- Units: 1 world unit = 1 meter, Y-up, right-handed (glTF convention). Floor elevation from `Floor.elevation`.
- Behaviors are declarative components (Openable, Lockable, Container, Inspectable, Collectible, Movable, Switchable); no user-supplied scripts.
- Every client command is untrusted: validate actor, membership, target, permission and revision.

## Conventions

- Files `kebab-case.ts`, React components `PascalCase.tsx`. Named exports. No default exports except where a tool requires it.
- Tests next to code as `*.test.ts`. Prefer deterministic unit tests for domain logic.
- Commit messages in English, imperative. Local commits only.
- Docs: technical docs in English; README and owner-facing text in pt-BR.

## Where things are

- Status/handoff: docs/PROJECT_STATUS.md · Tasks: docs/BACKLOG.md · Phases: docs/ROADMAP.md
- Architecture: docs/ARCHITECTURE.md · ADRs: docs/decisions/ · Specs: docs/specs/ · Tests: docs/TESTING.md
