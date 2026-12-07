# Map interface (UI-1) — spec

Status: slices a–e done 2026-12-07. Owner decisions: "dark glass" look, live GM-only token commands,
delivery in slices with screenshots. Research basis: canvas-first editors (Figma/Spline, Lucid "fixed /
contextual / modal" UI layers), Roll20 left toolbar after its redesign research, Foundry "hide UI", Unity
selection-driven actions menu.

## Layout (`apps/client/src/App.tsx`, `ui/shell/*`)

- **Map fills the stage**; UI floats over it as glass islands (`.glass`).
- **Top bar** (`.topbar`): title, scene picker, new scene, editor bar while editing (status, undo, redo,
  Publicar, Sair do editor — `editor/EditorPanel.tsx` `EditorBar`), connection, presence avatars, dev-only
  chip with revision/entities (also used by E2E as `.mono`).
- **Tool rail** (`ui/shell/ToolRail.tsx`, left): play = Selecionar, Régua, Focar; GM = Editar cena. Editor =
  Mover/Girar + build tools 1–9. Icon buttons keep the old texts as accessible names and tooltips with the key.
- **Contextual chip** (`.tool-options`): active build tool hint and options (exterior wall, room region),
  placing hint, ruler result.
- **View dock** (`ui/shell/ViewDock.tsx`, bottom): floors (named buttons) with up/down, camera presets, wall
  modes, roof, menu with reduced motion and the shortcut list.
- **Combat banner**: whose turn / meters left (`rules/overlay.ts` `combatStatus`), also in the rules tab.
- **Toasts** (`ui/shell/Toasts.tsx`): latest event for a few seconds; the full list is in "Registro".
- **Side panel** (`ui/shell/SidePanel.tsx`, right, `react-resizable-panels`, collapsible, 300–620 px): tabs
  stay mounted (hidden when inactive) so the rules overlay keeps working.
  - Play: Seleção · Regras · Mesa (GM, `ui/panels/TablePanel.tsx`) · Personagem (player: inventory) · Registro.
  - **Mesa** (GM): "Na mesa" list of character tokens (`ui/table-tokens.ts`, projected state only) with filters
    Todos/Jogadores/NPCs/Criaturas/Ocultos and per token focus, reveal/hide, remove (inline confirmation);
    "Adicionar personagem" / creature → next floor click places it (Esc cancels). Regions: reveal to all, hide,
    or "Revelar a…" the real players (token controllers + people online, never the GM).
  - Editor: Propriedades (inspector) · Cena (floors, outliner, layers, lighting, snap, files) · Biblioteca
    (prefabs, assets) · Registro.
  - Narrow panel (< 470 px, container query): inactive tabs show only the icon (text kept for screen readers).
- **GM map menu** (right click without dragging, play mode; `ui/shell/MapContextMenu.tsx`, Radix dropdown at the
  pointer; right-drag still pans): floor → add character / hidden creature / a sheet of the campaign (Paratus) /
  measure from here; token or object → focus, reveal/hide, measure, remove (characters, confirmed).
  Players get no menu; the server refuses `placeToken`/`removeToken` from them anyway.
- **Ruler**: rail button; points on the floor or on a character/object (measures from where it stands).
- **Command palette** (Ctrl+K anywhere, or "Buscar ação" in the top bar, `ui/shell/CommandPalette.tsx`, `cmdk`):
  actions from `ui/actions.ts` `buildActions` (pure; GM/editor actions only for the GM; characters from the
  projected state only). Filter `matchAction`: every typed word must appear, accents ignored.
- **Focus mode** (`\` or the rail button): hides top bar, dock, chip and side panel; rail and combat banner stay.
- Panel open/closed, focus mode and the active tab per mode persist in `localStorage`
  (`ui/shell/layout-prefs.ts`, key `vtt.ui.layout.v1`).

## Theme (`styles.css`)

Tokens in `:root` (colors, radii, shadow, blur, motion). Amber accent for active/primary, red only for
danger, purple for GM secrets, green for "your turn". Inter (self-hosted). Transitions 150 ms, off with
`prefers-reduced-motion`. Focus ring always visible on keyboard focus.

## Rules for new UI

- Text in pt-BR in `ui/strings.ts`; icon-only buttons through `ui/kit/IconButton.tsx` (label = accessible name).
- GM-only menus are convenience: authorization stays on the server (commands are validated there).
- Keep controls reachable without the side panel where they act on the map (rail/dock/context menu).

## Tests

- Unit: `ui/shell/layout-prefs.test.ts`, `ui/actions.test.ts`.
- E2E: `gm-table.spec.ts` (live tokens, map menu, hidden creature never reaches the player, reveal to one player),
  `ui-shell.spec.ts` (collapse/expand, focus mode, persistence, palette, player sees no GM actions).
- `ui-perf.spec.ts` (`UI_PERF=1`) prints the frame rate with glass on/off (2026-12-07: 22 vs 23 fps, headless).
- E2E: tabs are opened with `openTab(page, name)` (e2e/tests/helpers.ts); `ui-screens.spec.ts` captures
  screenshots for review (`UI_SHOTS=<label>`).
