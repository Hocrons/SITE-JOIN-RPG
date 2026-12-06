import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleHouse } from '@vtt/world-core';
import { clearDraft, draftKey, loadDraft, startAutosave } from './autosave';
import { createEditorStore } from './editor-store';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

describe('draft autosave (VTT-035)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saves dirty drafts debounced, recovers them, and clears after publish', () => {
    const storage = new MemoryStorage();
    const store = createEditorStore();
    const key = draftKey('scene-1', 'gm-1');
    const stop = startAutosave(store, key, storage, () => {});
    store.getState().begin(createSampleHouse(), 4);
    vi.advanceTimersByTime(1000);
    expect(loadDraft(storage, key)).toBeNull(); // clean draft is not stored
    store.getState().apply({ type: 'updateEntity', id: 'cabinet-1', patch: { name: 'Novo' } });
    vi.advanceTimersByTime(500);
    expect(loadDraft(storage, key)).toBeNull(); // debounced
    vi.advanceTimersByTime(500);
    const saved = loadDraft(storage, key);
    expect(saved?.baseRevision).toBe(4);
    expect(saved?.draft.entities['cabinet-1']?.name).toBe('Novo');
    // a newer edit is pending (not yet flushed) when the GM publishes: storage is cleared at once, no stale draft
    store.getState().apply({ type: 'updateEntity', id: 'cabinet-1', patch: { name: 'Mais novo' } });
    vi.advanceTimersByTime(100);
    store.getState().markPublished(5);
    expect(loadDraft(storage, key)).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(loadDraft(storage, key)).toBeNull();
    stop();
  });

  it('tolerates corrupt data and failing storage', () => {
    const storage = new MemoryStorage();
    storage.setItem('k', '{broken');
    expect(loadDraft(storage, 'k')).toBeNull();
    clearDraft(storage, 'k');
    const failing = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    const store = createEditorStore();
    const errors: string[] = [];
    const stop = startAutosave(store, 'k', failing, (m) => errors.push(m));
    store.getState().begin(createSampleHouse(), 1);
    store.getState().apply({ type: 'updateEntity', id: 'cabinet-1', patch: { name: 'x' } });
    vi.advanceTimersByTime(1000);
    expect(errors.length).toBe(1);
    stop();
  });
});
