import type { WorldState } from '@vtt/world-core';
import type { createEditorStore } from './editor-store';

/**
 * Draft autosave/recovery (VTT-035). Unpublished drafts are kept in the GM's browser storage so a crash, reload or
 * lost connection does not lose work. Contains GM secrets: stays on the GM's device; cleared on publish/discard.
 */
export interface SavedDraft {
  baseRevision: number;
  savedAt: string;
  draft: WorldState;
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const draftKey = (sceneId: string, userId: string) => `vtt.draft.v1.${sceneId}.${userId}`;

export function loadDraft(storage: KeyValueStorage, key: string): SavedDraft | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as SavedDraft;
    return data && typeof data.baseRevision === 'number' && data.draft?.entities ? data : null;
  } catch {
    return null;
  }
}

export function clearDraft(storage: KeyValueStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // storage unavailable: nothing to clear
  }
}

/** Writes the draft (debounced) whenever it changes while dirty. Returns an unsubscribe function. */
export function startAutosave(
  store: ReturnType<typeof createEditorStore>,
  key: string,
  storage: KeyValueStorage,
  onError: (message: string) => void,
  delayMs = 800,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    const { draft, dirty, baseRevision } = store.getState();
    if (!draft) return;
    if (!dirty) return clearDraft(storage, key);
    try {
      storage.setItem(key, JSON.stringify({ baseRevision, savedAt: new Date().toISOString(), draft } satisfies SavedDraft));
    } catch {
      onError('Não foi possível salvar o rascunho localmente (armazenamento cheio ou bloqueado).');
    }
  };
  const unsubscribe = store.subscribe((s, prev) => {
    if (s.draft === prev.draft && s.dirty === prev.dirty) return;
    clearTimeout(timer);
    // Published/discarded: clear now, so a reload right after publishing never offers a stale draft.
    if (!s.dirty) return clearDraft(storage, key);
    timer = setTimeout(flush, delayMs);
  });
  // Closing/reloading the tab: write a pending dirty draft immediately.
  const onHide = () => {
    clearTimeout(timer);
    flush();
  };
  const target = typeof window !== 'undefined' ? window : undefined;
  target?.addEventListener('pagehide', onHide);
  return () => {
    target?.removeEventListener('pagehide', onHide);
    clearTimeout(timer);
    flush();
    unsubscribe();
  };
}
