# Visual check (spike)

`spike-flow.mjs` drives the **dev server** (`pnpm dev`, http://127.0.0.1:5173) in headless Firefox through
`puppeteer-core` (WebDriver BiDi, no browser download) and saves screenshots. It uses the dev-only
`window.__vttDebug` hook (absent from production builds).

Not a project dependency yet (kept out of the lockfile on purpose). To run:

```bash
mkdir -p /tmp/vtt-shot && cd /tmp/vtt-shot && npm init -y && npm i puppeteer-core
cp <repo>/tools/visual-check/spike-flow.mjs . && node spike-flow.mjs /tmp/vtt-shot
```

Requires a system Firefox at `/usr/bin/firefox`. Will be replaced by a proper browser E2E suite (VTT-029).

## Multiplayer scripts (M2)

Require `pnpm dev` running (server + client). `VTT_DB` should point to a throwaway database.

- `mp-reveal.mjs <outdir>` — GM and player B tabs; GM reveals the kitchen; checks B's entity count and a forbidden GM command.
- `mp-reconnect.mjs <dbdir>` — kills the server process, restarts it with `<dbdir>/e2e.sqlite`, checks Offline → Online and preserved revision.
- `mp-late-server.mjs <dbdir>` — opens the page with the server down, then starts it; checks the client recovers.

- `editor-flow.mjs <outdir>` — GM enters the editor, edits X in the inspector, Ctrl+Z / Ctrl+Shift+Z, Ctrl+D duplicate,
  publishes; checks player B receives the new snapshot. Prints PASS/FAIL lines.

- `gizmo-flow.mjs <outdir>` — drags the real translate arrow and rotate ring (found by hover via the dev-only
  `window.__vttGizmo`/`__vttProbe` hooks) and checks snap, axis locks and one undo step per drag.

- `build-flow.mjs <outdir>` — GM builds a room (new hidden region), an exterior wall and a door by clicking in the
  view, publishes; checks undo steps and that player B receives the update.

- `outliner-prefab-flow.mjs <outdir>` — outliner select/F2 rename/Del, region rename, save prefab, place it in the
  hidden kitchen, publish; player B must lose only the deleted table (copy stays secret).

- `autosave-flow.mjs` — outliner chunk not loaded before the editor opens; draft survives reload (recover prompt);
  storage cleared after publish.

Run each script once per fresh `VTT_DB` (several of them publish and change the scene).

To stop `pnpm dev` started by an agent as a background task, use the task-stop tool, not a `ps`/kill filter.

Caution: the reconnect scripts find the server via `ps` (args containing `tsx` and `src/main.ts`). Run them from a
separate command, never from a shell whose own command line contains those words, or it will kill that shell.
