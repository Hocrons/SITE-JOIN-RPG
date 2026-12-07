import type { EditorTool } from '../editor/actions';
import type { CameraPreset, WallMode } from '../scene/view-settings';
import { t } from './strings';

/**
 * Every action of the map, by name, for the command palette (Ctrl+K, UI-1d). Pure: what exists depends only on
 * the context (GM or player, editor or play, what the viewer can see). Shortcut texts shown here are the same
 * keys handled by the tinykeys map in App.tsx.
 */
export interface Action {
  id: string;
  label: string;
  group: string;
  keys?: string;
  keywords?: string[];
  run(): void;
}

export interface ActionContext {
  isGm: boolean;
  editing: boolean;
  floors: Array<{ index: number; name: string }>;
  view: { floorIndex: number; preset: CameraPreset; wallMode: WallMode; showRoof: boolean; reducedMotion: boolean };
  tabs: Array<{ id: string; label: string }>;
  panelOpen: boolean;
  focusMode: boolean;
  glass: boolean;
  rulerOn: boolean;
  hasSelection: boolean;
  /** Characters the viewer can see (projected state only). */
  characters: Array<{ id: string; name: string; hidden?: boolean }>;
  /** GM only: fog regions. */
  regions: Array<{ id: string; name: string; revealed: 'all' | 'some' | 'none' }>;
  editorTools: Array<{ tool: EditorTool; label: string }>;
  do: {
    view(patch: Partial<ActionContext['view']>): void;
    tab(id: string): void;
    panel(open: boolean): void;
    toggleFocusMode(): void;
    glass(on: boolean): void;
    toggleRuler(): void;
    focusSelection(): void;
    goTo(id: string): void;
    enterEditor(): void;
    place(kind: 'character' | 'creature'): void;
    tool(tool: EditorTool): void;
    undo(): void;
    redo(): void;
    revealRegion(id: string, to: 'all' | 'none'): void;
  };
}

const KEY = /^(.*) \((.+)\)$/;
const splitKey = (text: string) => {
  const m = KEY.exec(text);
  return m ? { label: m[1]!, keys: m[2]! } : { label: text, keys: undefined };
};

export function buildActions(c: ActionContext): Action[] {
  const g = t.palette.groups;
  const out: Action[] = [];
  const add = (a: Omit<Action, 'keys'> & { keys?: string | undefined }) => out.push(a.keys ? (a as Action) : { ...a, keys: undefined });

  // camera & view
  for (const p of Object.keys(t.presets) as CameraPreset[]) {
    const { label, keys } = splitKey(t.presets[p]);
    add({ id: `camera-${p}`, group: g.view, label: `${t.palette.camera}: ${label}`, keys, run: () => c.do.view({ preset: p }) });
  }
  for (const m of Object.keys(t.wallModes) as WallMode[]) {
    add({ id: `walls-${m}`, group: g.view, label: `${t.ui.wallsShort}: ${t.wallModes[m]}`, keywords: ['paredes', 'parede'], run: () => c.do.view({ wallMode: m }) });
  }
  add({ id: 'roof', group: g.view, label: c.view.showRoof ? t.palette.hideRoof : t.palette.showRoof, keys: 'R', run: () => c.do.view({ showRoof: !c.view.showRoof }) });
  add({ id: 'reduced-motion', group: g.view, label: c.view.reducedMotion ? t.palette.motionOn : t.palette.motionOff, run: () => c.do.view({ reducedMotion: !c.view.reducedMotion }) });
  add({ id: 'glass', group: g.view, label: c.glass ? t.palette.glassOff : t.palette.glassOn, run: () => c.do.glass(!c.glass) });
  for (const f of c.floors) {
    if (f.index === c.view.floorIndex) continue;
    add({ id: `floor-${f.index}`, group: g.floors, label: `${t.palette.goFloor}: ${f.name}`, keywords: ['andar', 'piso'], run: () => c.do.view({ floorIndex: f.index }) });
  }

  // panel & layout
  add({ id: 'panel', group: g.panel, label: c.panelOpen ? t.ui.hidePanel : t.ui.showPanel, run: () => c.do.panel(!c.panelOpen) });
  add({ id: 'focus-mode', group: g.panel, label: c.focusMode ? t.ui.exitFocus : t.ui.focusMode, keys: '\\', run: c.do.toggleFocusMode });
  for (const tab of c.tabs) add({ id: `tab-${tab.id}`, group: g.panel, label: `${t.palette.openTab}: ${tab.label}`, run: () => c.do.tab(tab.id) });

  // play
  if (!c.editing) {
    add({ id: 'ruler', group: g.tools, label: c.rulerOn ? t.ui.rulerClose : t.ui.ruler, keywords: ['medir', 'distância'], run: c.do.toggleRuler });
    if (c.hasSelection) add({ id: 'focus-selection', group: g.tools, label: t.focusShort, keys: 'F', run: c.do.focusSelection });
    for (const ch of c.characters) {
      add({ id: `goto-${ch.id}`, group: g.characters, label: `${t.palette.goTo}: ${ch.name}${ch.hidden ? ` (${t.palette.hidden})` : ''}`, keywords: ['personagem', 'token'], run: () => c.do.goTo(ch.id) });
    }
    if (c.isGm) {
      add({ id: 'place-character', group: g.gm, label: `${t.table.addCharacter}…`, keywords: ['token', 'agente', 'colocar', 'novo'], run: () => c.do.place('character') });
      add({ id: 'place-creature', group: g.gm, label: `${t.table.addCreature}…`, keywords: ['token', 'monstro', 'inimigo', 'colocar'], run: () => c.do.place('creature') });
      add({ id: 'enter-editor', group: g.gm, label: t.editor.enter, keywords: ['editor', 'construir'], run: c.do.enterEditor });
      for (const r of c.regions) {
        if (r.revealed !== 'all') add({ id: `reveal-${r.id}`, group: g.gm, label: `${t.palette.revealRegion}: ${r.name}`, keywords: ['névoa', 'região', 'cômodo'], run: () => c.do.revealRegion(r.id, 'all') });
        if (r.revealed !== 'none') add({ id: `hide-${r.id}`, group: g.gm, label: `${t.palette.hideRegion}: ${r.name}`, keywords: ['névoa', 'região', 'cômodo'], run: () => c.do.revealRegion(r.id, 'none') });
      }
    }
  }

  // editor
  if (c.editing && c.isGm) {
    for (const { tool, label: text } of c.editorTools) {
      const { label, keys } = splitKey(text);
      add({ id: `tool-${tool}`, group: g.editor, label: `${t.palette.tool}: ${label}`, keys, run: () => c.do.tool(tool) });
    }
    add({ id: 'undo', group: g.editor, label: splitKey(t.editor.undo).label, keys: 'Ctrl+Z', run: c.do.undo });
    add({ id: 'redo', group: g.editor, label: splitKey(t.editor.redo).label, keys: 'Ctrl+Shift+Z', run: c.do.redo });
  }
  return out;
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Palette filter: every typed word must appear in the label or keywords (accents ignored), "topo" ≠ "levantadas". */
export function matchAction(value: string, search: string, keywords: string[] = []): number {
  const hay = fold(`${value} ${keywords.join(' ')}`);
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  if (!words.every((w) => hay.includes(w))) return 0;
  // label starting with the first word ranks first
  return fold(value).startsWith(words[0]!) ? 1 : 0.5;
}
