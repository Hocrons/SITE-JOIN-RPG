import { describe, expect, it, vi } from 'vitest';
import { buildActions, matchAction, type ActionContext } from './actions';

const ctx = (over: Partial<ActionContext> = {}): ActionContext => ({
  isGm: false,
  editing: false,
  floors: [
    { index: 0, name: 'Térreo' },
    { index: 1, name: 'Andar superior' },
  ],
  view: { floorIndex: 0, preset: 'iso', wallMode: 'cutaway', showRoof: false, reducedMotion: false },
  tabs: [{ id: 'rules', label: 'Regras' }],
  panelOpen: true,
  focusMode: false,
  glass: true,
  rulerOn: false,
  hasSelection: false,
  characters: [{ id: 'pc-a', name: 'Agente Ana' }],
  regions: [{ id: 'r1', name: 'Cozinha', revealed: 'none' }],
  editorTools: [{ tool: 'wall', label: 'Parede (1)' }],
  do: {
    view: vi.fn(),
    tab: vi.fn(),
    panel: vi.fn(),
    toggleFocusMode: vi.fn(),
    glass: vi.fn(),
    toggleRuler: vi.fn(),
    focusSelection: vi.fn(),
    goTo: vi.fn(),
    enterEditor: vi.fn(),
    place: vi.fn(),
    tool: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    revealRegion: vi.fn(),
  },
  ...over,
});

const labels = (c: ActionContext) => buildActions(c).map((a) => a.label);

describe('command palette actions (UI-1d)', () => {
  it('players get view, floors, panel, ruler and characters — no GM or editor actions', () => {
    const l = labels(ctx());
    expect(l).toContain('Câmera: Topo');
    expect(l).toContain('Ir para o andar: Andar superior');
    expect(l).not.toContain('Ir para o andar: Térreo'); // already there
    expect(l).toContain('Régua');
    expect(l).toContain('Ir até: Agente Ana');
    expect(l).not.toContain('Editar cena');
    expect(l.some((x) => x.startsWith('Revelar'))).toBe(false);
    expect(l.some((x) => x.startsWith('Ferramenta:'))).toBe(false);
  });

  it('the GM also gets the editor and region actions; the editor swaps play actions for tools', () => {
    const gm = ctx({ isGm: true });
    expect(labels(gm)).toEqual(expect.arrayContaining(['Editar cena', 'Revelar a todos: Cozinha', 'Adicionar personagem…']));
    expect(labels(gm)).not.toContain('Ocultar dos jogadores: Cozinha'); // already hidden
    const editor = labels(ctx({ isGm: true, editing: true }));
    expect(editor).toEqual(expect.arrayContaining(['Ferramenta: Parede', 'Desfazer']));
    expect(editor).not.toContain('Régua');
    expect(editor).not.toContain('Editar cena');
  });

  it('runs the bound action with its shortcut shown', () => {
    const c = ctx({ isGm: true });
    const actions = buildActions(c);
    const top = actions.find((a) => a.id === 'camera-top')!;
    expect(top.keys).toBe('T');
    top.run();
    expect(c.do.view).toHaveBeenCalledWith({ preset: 'top' });
    actions.find((a) => a.id === 'reveal-r1')!.run();
    expect(c.do.revealRegion).toHaveBeenCalledWith('r1', 'all');
    expect(new Set(actions.map((a) => a.id)).size).toBe(actions.length); // ids unique
  });

  it('filters by whole words, accents ignored', () => {
    expect(matchAction('Paredes: Levantadas walls-up', 'revelar')).toBe(0);
    expect(matchAction('Revelar a todos: Cozinha reveal-r1', 'revelar cozinha')).toBe(1);
    expect(matchAction('Ir para o andar: Térreo floor-0', 'terreo')).toBe(0.5);
    expect(matchAction('Régua ruler', 'regua')).toBe(1);
    expect(matchAction('Régua ruler', 'medir', ['medir', 'distância'])).toBe(0.5);
  });
});
