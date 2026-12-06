import { useCallback, useEffect, useState } from 'react';
import type { PrefabV1, WorldState } from '@vtt/world-core';
import type { EditorBackend, PrefabSummary } from '../session/types';
import { t } from '../ui/strings';
import { Thumb } from './Thumb';

interface PrefabPanelProps {
  backend: EditorBackend;
  /** Changes when the library may have changed (e.g. after saving). */
  refreshKey: number;
  placingId: string | null;
  onPlace(prefab: PrefabV1): void;
  onLog(ok: boolean, text: string): void;
  draft: WorldState | null;
  onUpdateInstances(prefab: PrefabV1): void;
}

/** Prefab library (VTT-033): list, place (tool), delete. */
export function PrefabPanel({ backend, refreshKey, placingId, onPlace, onLog, draft, onUpdateInstances }: PrefabPanelProps) {
  const outdated = (p: PrefabSummary) =>
    draft ? Object.values(draft.entities).filter((e) => e.prefabRef?.id === p.id && e.prefabRef.version < p.version).length : 0;
  const [items, setItems] = useState<PrefabSummary[] | null>(null);
  const refresh = useCallback(() => {
    backend
      .listPrefabs()
      .then(setItems)
      .catch((err: unknown) => onLog(false, err instanceof Error ? err.message : String(err)));
  }, [backend, onLog]);
  useEffect(refresh, [refresh, refreshKey]);

  return (
    <section className="prefabs">
      <h3>{t.editor.prefabs}</h3>
      {items === null ? (
        <p className="hint">…</p>
      ) : items.length === 0 ? (
        <p className="hint">{t.editor.prefabsEmpty}</p>
      ) : (
        <ul className="prefab-list">
          {items.map((p) => (
            <li key={p.id}>
              <span className="thumb-name" title={`v${p.version} · ${p.entityCount}`}>
                <Thumb backend={backend} kind="prefab" id={p.id} refresh={p.version * 2 + (p.hasThumb ? 1 : 0)} />
                {p.name} <em className="hint">v{p.version}</em>
              </span>
              <span className="btn-row">
                <button
                  aria-pressed={placingId === p.id}
                  onClick={() =>
                    backend
                      .getPrefab(p.id)
                      .then(onPlace)
                      .catch((err: unknown) => onLog(false, err instanceof Error ? err.message : String(err)))
                  }
                >
                  {t.editor.place}
                </button>
                {outdated(p) > 0 && (
                  <button
                    title={t.editor.updateInstancesTitle}
                    onClick={() =>
                      backend
                        .getPrefab(p.id)
                        .then(onUpdateInstances)
                        .catch((err: unknown) => onLog(false, err instanceof Error ? err.message : String(err)))
                    }
                  >
                    {t.editor.updateInstances(outdated(p))}
                  </button>
                )}
                <button
                  className="danger"
                  onClick={() => {
                    if (!confirm(t.editor.prefabDeleteConfirm(p.name))) return;
                    backend
                      .deletePrefab(p.id)
                      .then(refresh)
                      .catch((err: unknown) => onLog(false, err instanceof Error ? err.message : String(err)));
                  }}
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
