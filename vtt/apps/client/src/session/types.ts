import type { AssetManifestV1, AssetReport, PrefabV1, ProjectedWorld, SceneManifestV1, Viewer, WorldCommand } from '@vtt/world-core';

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
  /** Asset library (M4, docs/specs/ASSET_PIPELINE.md). */
  listAssets(): Promise<AssetSummary[]>;
  /** Validates (dryRun) or stores an asset; validation failures come back as `errors`, not exceptions. */
  uploadAsset(manifest: string, model: Blob, dryRun: boolean, thumbnail?: Blob | null): Promise<AssetUploadResult>;
  /** Object URL of a thumbnail (caller revokes), or null when there is none. */
  thumbnail(kind: 'asset' | 'prefab', id: string, version?: number): Promise<string | null>;
  savePrefabThumb(id: string, png: Blob): Promise<void>;
  /** Raw PNG of an asset thumbnail (to reuse it for a prefab made from the asset). */
  assetThumbBlob(id: string, version: number): Promise<Blob | null>;
  getAsset(id: string, version: number): Promise<{ manifest: AssetManifestV1; report: AssetReport; prefab: PrefabV1 }>;
}

export interface AssetSummary {
  id: string;
  name: string;
  category: string;
  version: number;
  triangles: number;
  warnings: number;
  hasThumb: boolean;
}

export type AssetUploadResult =
  | { ok: true; report: AssetReport; prefab?: PrefabV1; id?: string; version?: number }
  | { ok: false; message: string; errors: string[] };

export interface PrefabSummary {
  id: string;
  name: string;
  version: number;
  entityCount: number;
  hasThumb?: boolean;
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
  /** Paratus campaign scenes (embed mode): switch between them; the GM can create new ones. */
  scenes?: Array<{ sceneId: string; name: string }>;
  sceneId?: string | null;
  selectScene?: (sceneId: string) => void;
  createScene?: (name: string) => Promise<void>;
}

let logSeq = 0;
export const nextLogId = () => ++logSeq;
