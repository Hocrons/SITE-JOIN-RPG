import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { temporal } from 'zundo';
import { applyEdit, type EditOp, type EditResult, type WorldState } from '@vtt/world-core';

/**
 * GM draft for scene authoring (docs/specs/EDITOR.md). Undo/redo history (zundo) tracks only `draft`.
 * Not a security boundary: the server re-validates every published manifest.
 */
export interface EditorState {
  draft: WorldState | null;
  /** Server revision the draft was loaded from / last published as. */
  baseRevision: number;
  /** True when the draft differs from what was loaded/published. */
  dirty: boolean;
  begin(state: WorldState, revision: number): void;
  apply(op: EditOp): EditResult;
  markPublished(revision: number): void;
  end(): void;
}

export const HISTORY_LIMIT = 100;

export function createEditorStore() {
  const store = createStore<EditorState>()(
    temporal(
      (set, get) => ({
        draft: null,
        baseRevision: 0,
        dirty: false,
        begin(state, revision) {
          set({ draft: state, baseRevision: revision, dirty: false });
          store.temporal.getState().clear();
        },
        apply(op) {
          const { draft } = get();
          if (!draft) return { ok: false, message: 'Nenhum rascunho aberto.' };
          const result = applyEdit(draft, op);
          if (result.ok) set({ draft: result.state, dirty: true });
          return result;
        },
        markPublished(revision) {
          set({ baseRevision: revision, dirty: false });
        },
        end() {
          set({ draft: null, dirty: false });
          store.temporal.getState().clear();
        },
      }),
      {
        limit: HISTORY_LIMIT,
        partialize: (s) => ({ draft: s.draft }),
        equality: (a, b) => a.draft === b.draft,
      },
    ),
  );
  return store;
}

export const editorStore = createEditorStore();

export function useEditor<T>(selector: (s: EditorState) => T): T {
  return useStore(editorStore, selector);
}

export function useEditorHistory() {
  const canUndo = useStore(editorStore.temporal, (h) => h.pastStates.length > 0);
  const canRedo = useStore(editorStore.temporal, (h) => h.futureStates.length > 0);
  return { canUndo, canRedo };
}

export function undo(): void {
  editorStore.temporal.getState().undo();
  editorStore.setState({ dirty: true });
}

export function redo(): void {
  editorStore.temporal.getState().redo();
  editorStore.setState({ dirty: true });
}
