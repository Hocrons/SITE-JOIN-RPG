import { useCallback, useMemo, useState } from 'react';
import { applyCommand, createSampleHouse, projectWorld, SAMPLE_USERS, worldToManifest, type Viewer, type WorldCommand, type WorldState } from '@vtt/world-core';
import { parsePrefab, parseSceneManifest } from '@vtt/protocol';
import type { PrefabV1 } from '@vtt/world-core';

/** Offline demo prefab library (memory only). */
const localPrefabs = new Map<string, PrefabV1>();
import { nextLogId, type EditorBackend, type LogEntry, type Session, type UserOption } from './types';

/**
 * Offline demo mode (`?local=1`): runs world-core in the browser as a simulated authority.
 * The full state lives in client memory — NOT a security boundary. Network mode is the default (VTT-026).
 */
const LOCAL_VIEWERS: Record<string, Viewer> = {
  [SAMPLE_USERS.gm]: { userId: SAMPLE_USERS.gm, role: 'gm' },
  [SAMPLE_USERS.playerA]: { userId: SAMPLE_USERS.playerA, role: 'player' },
  [SAMPLE_USERS.playerB]: { userId: SAMPLE_USERS.playerB, role: 'player' },
};

const LOCAL_OPTIONS: UserOption[] = [
  { userId: SAMPLE_USERS.gm, label: 'Mestre' },
  { userId: SAMPLE_USERS.playerA, label: 'Jogadora A (Ana)' },
  { userId: SAMPLE_USERS.playerB, label: 'Jogador B (Bruno)' },
];

export function useLocalSession(enabled: boolean, initialUserId: string): Session {
  const [state, setState] = useState<WorldState>(() => createSampleHouse());
  const [viewer, setViewer] = useState<Viewer>(LOCAL_VIEWERS[initialUserId] ?? LOCAL_VIEWERS[SAMPLE_USERS.gm]!);
  const [log, setLog] = useState<LogEntry[]>([]);

  const projected = useMemo(() => (enabled ? projectWorld(state, viewer) : null), [enabled, state, viewer]);
  const payloadBytes = useMemo(() => (projected ? new TextEncoder().encode(JSON.stringify(projected)).length : 0), [projected]);

  const dispatch = useCallback(
    (cmd: WorldCommand, successText: string) => {
      const result = applyCommand(state, viewer, cmd);
      setLog((prev) => [{ id: nextLogId(), ok: result.ok, text: result.ok ? successText : result.message }, ...prev].slice(0, 8));
      if (result.ok) setState(result.state);
    },
    [state, viewer],
  );

  const editor: EditorBackend = {
    listPrefabs: async () =>
      [...localPrefabs.values()].map((p) => ({ id: p.id, name: p.name, version: p.version, entityCount: p.entities.length })),
    getPrefab: async (id) => {
      const p = localPrefabs.get(id);
      if (!p) throw new Error('Prefab não encontrado.');
      return p;
    },
    savePrefab: async (id, name, entities) => {
      const version = (localPrefabs.get(id)?.version ?? 0) + 1;
      const parsed = parsePrefab({ name, entities }, id, version);
      if (!parsed.ok) throw new Error(parsed.issues[0]?.message ?? 'Prefab inválido.');
      localPrefabs.set(id, parsed.prefab);
      return version;
    },
    deletePrefab: async (id) => {
      localPrefabs.delete(id);
    },
    listAssets: async () => [],
    thumbnail: async () => null,
    savePrefabThumb: async () => undefined,
    assetThumbBlob: async () => null,
    uploadAsset: async () => ({ ok: false, message: 'Assets exigem o servidor.', errors: ['Importar assets exige o modo multijogador (servidor).'] }),
    getAsset: async () => {
      throw new Error('Assets exigem o servidor.');
    },
    load: async () => ({ manifest: worldToManifest(state), revision: state.revision }),
    publish: async (manifest, baseRevision, force) => {
      if (!force && baseRevision !== state.revision) return { ok: false, conflict: true, message: 'A cena mudou desde que o rascunho foi carregado.' };
      const parsed = parseSceneManifest(manifest, state.revision + 1);
      if (!parsed.ok) return { ok: false, conflict: false, message: 'Manifesto inválido.', issues: parsed.issues };
      setState(parsed.state);
      return { ok: true, revision: parsed.state.revision };
    },
  };

  return {
    mode: 'local',
    editor,
    status: 'online',
    projected,
    viewer,
    userOptions: LOCAL_OPTIONS,
    presence: [],
    selectUser: (userId) => {
      const v = LOCAL_VIEWERS[userId];
      if (v) setViewer(v);
    },
    dispatch,
    log,
    payloadBytes,
    reset: () => {
      setState(createSampleHouse());
      setLog([]);
    },
  };
}
