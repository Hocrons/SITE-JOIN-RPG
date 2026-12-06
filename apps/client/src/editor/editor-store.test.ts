import { describe, expect, it } from 'vitest';
import { createSampleHouse } from '@vtt/world-core';
import { createEditorStore, HISTORY_LIMIT } from './editor-store';

describe('editor store (VTT-030)', () => {
  it('undoes and redoes edits; rejected edits create no history', () => {
    const store = createEditorStore();
    const s = createSampleHouse();
    store.getState().begin(s, 3);
    const rename = (name: string) => store.getState().apply({ type: 'updateEntity', id: 'cabinet-1', patch: { name } });
    expect(rename('A').ok).toBe(true);
    expect(rename('B').ok).toBe(true);
    expect(store.getState().apply({ type: 'removeEntity', id: 'missing' }).ok).toBe(false);
    expect(store.temporal.getState().pastStates.length).toBe(2);

    store.temporal.getState().undo();
    expect(store.getState().draft?.entities['cabinet-1']?.name).toBe('A');
    store.temporal.getState().undo();
    expect(store.getState().draft).toBe(s);
    store.temporal.getState().redo();
    expect(store.getState().draft?.entities['cabinet-1']?.name).toBe('A');
    expect(store.getState().baseRevision).toBe(3);
  });

  it('begin clears history and history is bounded', () => {
    const store = createEditorStore();
    store.getState().begin(createSampleHouse(), 0);
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) store.getState().apply({ type: 'updateEntity', id: 'cabinet-1', patch: { name: `n${i}` } });
    expect(store.temporal.getState().pastStates.length).toBe(HISTORY_LIMIT);
    store.getState().begin(createSampleHouse(), 1);
    expect(store.temporal.getState().pastStates.length).toBe(0);
  });
});
