import type { PrefabV1, ProjectedWorld, SceneManifestV1, Viewer, WorldCommand } from '@vtt/world-core';

export interface LogEntry {
  id: number;
  ok: boolean;
  text: string;
}

export interface UserOption {
  userId: string;
  label: string;
}

export type SessionStatus = 'connecting' | 'online' | 'offline';

export type PublishResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: boolean; message: string; issues?: Array<{ path: string; message: string }> };

/** GM-only scene authoring backend (docs/specs/EDITOR.md). */
export interface EditorBackend {
  load(): Promise<{ manifest: SceneManifestV1; revision: number }>;
  publish(manifest: SceneManifestV1, baseRevision: number, force: boolean): Promise<PublishResult>;
  /** Prefab library of the current user (VTT-033). */
  listPrefabs(): Promise<PrefabSummary[]>;
  getPrefab(id: string): Promise<PrefabV1>;
  savePrefab(id: string, name: string, entities: PrefabV1['entities']): Promise<number>;
  deletePrefab(id: string): Promise<void>;
}

export interface PrefabSummary {
  id: string;
  name: string;
  version: number;
  entityCount: number;
}

/** What the UI needs from a session, whether simulated locally (spike) or over the network (M2). */
export interface Session {
  mode: 'local' | 'network';
  status: SessionStatus;
  statusDetail?: string;
  projected: ProjectedWorld | null;
  viewer: Viewer | null;
  userOptions: UserOption[];
  presence: Array<{ userId: string; name: string }>;
  selectUser(userId: string): void;
  dispatch(cmd: WorldCommand, successText: string): void;
  log: LogEntry[];
  /** Bytes of world data received by this viewer (network) or current projection size (local). */
  payloadBytes: number;
  reset?: () => void;
  editor: EditorBackend;
}

let logSeq = 0;
export const nextLogId = () => ++logSeq;
