# M5 plan — private playable MVP (2026-12-06)

> Update 2026-12-06: the owner gave access to the tabletop app (Paratus, SITE-JOIN-RPG) and chose its identity
> (option C). The VTT moved into that repo (`vtt/`). Done: identity bridge, campaign scenes, map rules module,
> Azure VM deploy files. Remaining order: MAP-2 → MAP-3 → VTT-051/052 → VTT-041 → VTT-053 → VTT-064 → VTT-056.
> See docs/BACKLOG.md M5.

Goal: a GM runs a real private session with friends: accounts/campaigns, live GM tools, player HUD, fog brush,
tabletop boundary via port + mock. Exit: scenarios 1–6 and 8 (mock) PASS in E2E; deploy docs for private hosting.

Already covered before M5: scenarios 1, 2, 4, 5, 6 (unit/integration + E2E), scenario 3 partially (reveal, move,
lights; missing: GM spawns NPC/prop live without the editor).

## Owner decision needed (blocks slice 3 only)

**Identity for VTT-050** — the tabletop React app's auth is unknown (VTT-090 blocked). Options:
- **A (recommended)**: own accounts now — email + password stored with scrypt (node:crypto), session cookie,
  campaign invite links; no e-mail service needed (GM shares the link). Library candidate: better-auth (MIT) if
  its SQLite adapter fits `node:sqlite`; otherwise a small vetted implementation. Later, an adapter can trust the
  tabletop app's identity (SSO) without changing campaign/membership tables.
- **B**: invite-link-only (no passwords): each player keeps a device token from the invite. Fastest, weakest.
- **C**: wait for the tabletop repo and reuse its identity from day one.

## Slices (one per session, in order)

1. **VTT-055 TabletopPort v1 + mock + contract tests** (R11, scenario 8 mock). `packages/tabletop-port`: typed
   port (`linkCharacter`, `onTurnUpdate`, `requestCheck`), versioned messages, a mock adapter (in-process +
   HTTP fake), contract test suite reusable against the real adapter later. Errors/retry/idempotency. VTT works
   with the port disabled. Read docs/specs/TABLETOP_INTEGRATION.md first.
2. **VTT-051 + VTT-052 GM live tools + preview-as-player**: spawn NPC/creature/prop from prefabs/assets as live
   commands (server-validated, hidden by default), lock/unlock, lights, pause/resume (players' commands rejected
   while paused), confirm risky actions; GM "Ver como <jogador>" uses the server projection for that member
   (never client-side filtering). Closes scenario 3.
3. **VTT-050 auth/campaigns/invites/lobby/scene switching** (after the decision). Replace dev login outside dev;
   campaign isolation on every query; per-campaign asset/prefab sharing (moves VTT-033 shared library here).
4. **VTT-041 fog brush**: paint/erase reveal masks per region cell (grid cells on floors), projection filters by
   cell; GM brush + shapes; players never receive unrevealed cells' entities.
5. **VTT-053 player HUD**: contextual action menu, inventory panel, clue/document viewer (documents as items with
   text/image pages, server-filtered), notifications.
6. **VTT-054 movement**: grid/free toggle, click-to-move path preview, distance measurement (no rules: speed limits
   stay in the tabletop app), floor change UX.
7. **VTT-057 deploy docs + docker compose** (no provisioning), **VTT-058 `packages/viewport`** extraction.
8. **VTT-056 ambience** (P2): GM music/SFX playlist (owner-provided files), mist toggle.

## Risks

- Auth choice affects every route; slice 3 keeps `WorldRepository` boundaries so dev auth stays for tests.
- Fog brush × region model: cells must compose with regions without breaking existing secrecy tests.
- Scope creep into rules: turn order, HP, checks stay in the tabletop app (ADR-0004).
