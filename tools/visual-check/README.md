# Visual check (spike)

`spike-flow.mjs` drives the **dev server** (`pnpm dev`, http://127.0.0.1:5173) in headless Firefox through
`puppeteer-core` (WebDriver BiDi, no browser download) and saves screenshots. It uses the dev-only
`window.__vttDebug` hook (absent from production builds).

Not a project dependency yet (kept out of the lockfile on purpose). To run:

```bash
mkdir -p /tmp/vtt-shot && cd /tmp/vtt-shot && npm init -y && npm i puppeteer-core
cp <repo>/tools/visual-check/spike-flow.mjs . && node spike-flow.mjs /tmp/vtt-shot
```

Requires a system Firefox at `/usr/bin/firefox`. Will be replaced by a proper Playwright E2E suite (VTT-027).
