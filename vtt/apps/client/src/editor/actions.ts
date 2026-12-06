import type { BuildTool } from './build-tools';
import { editorStore } from './editor-store';

/** Editor actions shared by keyboard shortcuts (main bundle) and lazy editor panels (VTT-039). */
export type EditorTool = 'translate' | 'rotate' | 'place' | BuildTool;
type LogFn = (ok: boolean, text: string) => void;
type SelectFn = (id: string | null) => void;

export function newEntityId(baseId: string): string {
  return `${baseId.split('--')[0]!.slice(0, 40)}-c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function duplicateEntity(id: string, onLog: LogFn, onSelect: SelectFn): void {
  const newId = newEntityId(id);
  const r = editorStore.getState().apply({ type: 'duplicateEntity', id, newId });
  if (r.ok) onSelect(newId);
  else onLog(false, r.message);
}

export function removeEntity(id: string, onLog: LogFn, onSelect: SelectFn): void {
  const r = editorStore.getState().apply({ type: 'removeEntity', id });
  if (r.ok) onSelect(null);
  else onLog(false, r.message);
}
