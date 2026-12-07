import { DatabaseSync } from 'node:sqlite';
import type { AssetManifestV1, AssetReport, PrefabV1, Role, UserId, WorldState } from '@vtt/world-core';

export interface Member {
  userId: UserId;
  name: string;
  role: Role;
}

export interface StoredScene {
  sceneId: string;
  state: WorldState;
  members: Member[];
  /** Paratus mesa this scene belongs to; its members are the campaign's members. */
  campaignId?: string;
  name?: string;
}

export interface PrefabSummary {
  id: string;
  name: string;
  version: number;
  entityCount: number;
  hasThumb: boolean;
}

export interface AuditEvent {
  sceneId: string;
  userId: string;
  commandType: string;
  ok: boolean;
  code?: string;
  revision: number;
}

/** Persistence port (ADR-0006). Synchronous by design: commands are applied on the event loop, write-through. */
export interface WorldRepository {
  getUser(userId: string): { userId: string; name: string } | undefined;
  listUsers(): Array<{ userId: string; name: string }>;
  upsertUser(userId: string, name: string): void;
  loadScene(sceneId: string): StoredScene | undefined;
  createScene(scene: StoredScene): void;
  /** Persists a new authoritative state. Must reject non-increasing revisions. */
  saveState(sceneId: string, state: WorldState): void;
  appendAudit(event: AuditEvent): void;
  /** True if the user is GM of at least one scene (authoring rights for the prefab library). */
  isGmAnywhere(userId: string): boolean;
  listPrefabs(ownerId: string): PrefabSummary[];
  getPrefab(ownerId: string, id: string): PrefabV1 | undefined;
  /** Inserts or replaces; returns the stored version (previous + 1). */
  savePrefab(ownerId: string, prefab: Omit<PrefabV1, 'version'>): number;
  deletePrefab(ownerId: string, id: string): boolean;
  /** Scenes the user belongs to, with their role. */
  scenesOf(userId: string): Array<{ sceneId: string; role: Role }>;
  /** Stores a new version (previous + 1); undefined if the asset id belongs to another user. */
  saveAssetVersion(ownerId: string, manifest: AssetManifestV1, report: AssetReport, thumb?: Uint8Array): number | undefined;
  getAssetThumb(id: string, version: number): Uint8Array | undefined;
  setPrefabThumb(ownerId: string, id: string, png: Uint8Array): boolean;
  getPrefabThumb(ownerId: string, id: string): Uint8Array | undefined;
  listAssets(ownerId: string): AssetSummary[];
  getAssetVersion(id: string, version: number): StoredAssetVersion | undefined;
  deleteAsset(ownerId: string, id: string): boolean;
  /** Records campaign membership and adds/updates the member in every scene of the campaign. */
  joinCampaign(campaignId: string, member: Member): void;
  campaignRole(campaignId: string, userId: string): Role | undefined;
  campaignMembers(campaignId: string): Member[];
  campaignScenes(campaignId: string): Array<{ sceneId: string; name: string }>;
  close(): void;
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

export interface StoredAssetVersion {
  ownerId: string;
  version: number;
  manifest: AssetManifestV1;
  report: AssetReport;
}

const SCHEMA_VERSION = 5;

export class SqliteWorldRepository implements WorldRepository {
  private readonly db: DatabaseSync;

  /** `journal`: WAL on a local disk (default); DELETE on network file shares (Azure Files), where WAL is unsafe. */
  constructor(path: string, journal: 'WAL' | 'DELETE' = 'WAL') {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode = ${journal === 'DELETE' ? 'DELETE' : 'WAL'}; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`);
    this.migrate();
  }

  private migrate(): void {
    const row = this.db.prepare('PRAGMA user_version').get() as { user_version: number };
    if (row.user_version >= SCHEMA_VERSION) return;
    if (row.user_version < 1) this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS scenes (
        id TEXT PRIMARY KEY,
        state TEXT NOT NULL,
        revision INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS scene_members (
        scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id),
        role TEXT NOT NULL CHECK (role IN ('gm', 'player')),
        PRIMARY KEY (scene_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        scene_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        command_type TEXT NOT NULL,
        ok INTEGER NOT NULL,
        code TEXT,
        revision INTEGER NOT NULL,
        at TEXT NOT NULL
      );
      PRAGMA user_version = 1;
    `);
    if (row.user_version < 2) {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS prefabs (
          owner_id TEXT NOT NULL,
          id TEXT NOT NULL,
          name TEXT NOT NULL,
          version INTEGER NOT NULL,
          data TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (owner_id, id)
        );
        PRAGMA user_version = 2;
      `);
    }
    if (row.user_version < 3) {
      // Asset library (M4, docs/specs/ASSET_PIPELINE.md). GLB bytes live on disk by sha256, not in SQLite.
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS assets (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          latest INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS asset_versions (
          asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
          version INTEGER NOT NULL,
          manifest TEXT NOT NULL,
          report TEXT NOT NULL,
          sha256 TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (asset_id, version)
        );
        PRAGMA user_version = 3;
      `);
    }
    if (row.user_version < 4) {
      // Thumbnails (M4): small validated PNGs kept next to their rows.
      this.db.exec(`
        ALTER TABLE asset_versions ADD COLUMN thumb BLOB;
        ALTER TABLE prefabs ADD COLUMN thumb BLOB;
        PRAGMA user_version = 4;
      `);
    }
    if (row.user_version < 5) {
      // Paratus integration: scenes grouped by mesa (campaign); campaign membership from the site's identity.
      this.db.exec(`
        ALTER TABLE scenes ADD COLUMN campaign_id TEXT;
        ALTER TABLE scenes ADD COLUMN name TEXT;
        CREATE INDEX IF NOT EXISTS scenes_campaign ON scenes (campaign_id);
        CREATE TABLE IF NOT EXISTS campaign_members (
          campaign_id TEXT NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id),
          role TEXT NOT NULL CHECK (role IN ('gm', 'player')),
          PRIMARY KEY (campaign_id, user_id)
        );
        PRAGMA user_version = 5;
      `);
    }
  }

  getUser(userId: string) {
    const row = this.db.prepare('SELECT id, display_name FROM users WHERE id = ?').get(userId) as
      | { id: string; display_name: string }
      | undefined;
    return row ? { userId: row.id, name: row.display_name } : undefined;
  }

  listUsers() {
    const rows = this.db.prepare('SELECT id, display_name FROM users ORDER BY id').all() as Array<{ id: string; display_name: string }>;
    return rows.map((r) => ({ userId: r.id, name: r.display_name }));
  }

  upsertUser(userId: string, name: string): void {
    this.db
      .prepare('INSERT INTO users (id, display_name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET display_name = excluded.display_name')
      .run(userId, name);
  }

  loadScene(sceneId: string): StoredScene | undefined {
    const scene = this.db.prepare('SELECT state FROM scenes WHERE id = ?').get(sceneId) as { state: string } | undefined;
    if (!scene) return undefined;
    const members = this.db
      .prepare(
        'SELECT m.user_id, m.role, u.display_name FROM scene_members m JOIN users u ON u.id = m.user_id WHERE m.scene_id = ? ORDER BY m.user_id',
      )
      .all(sceneId) as Array<{ user_id: string; role: Role; display_name: string }>;
    return {
      sceneId,
      state: JSON.parse(scene.state) as WorldState,
      members: members.map((m) => ({ userId: m.user_id, role: m.role, name: m.display_name })),
    };
  }

  createScene(scene: StoredScene): void {
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('INSERT INTO scenes (id, state, revision, updated_at, campaign_id, name) VALUES (?, ?, ?, ?, ?, ?)')
        .run(scene.sceneId, JSON.stringify(scene.state), scene.state.revision, new Date().toISOString(), scene.campaignId ?? null, scene.name ?? null);
      const add = this.db.prepare('INSERT INTO scene_members (scene_id, user_id, role) VALUES (?, ?, ?)');
      for (const m of scene.members) {
        this.upsertUser(m.userId, m.name);
        add.run(scene.sceneId, m.userId, m.role);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  saveState(sceneId: string, state: WorldState): void {
    const result = this.db
      .prepare('UPDATE scenes SET state = ?, revision = ?, updated_at = ? WHERE id = ? AND revision < ?')
      .run(JSON.stringify(state), state.revision, new Date().toISOString(), sceneId, state.revision);
    if (result.changes !== 1) throw new Error(`saveState rejected for ${sceneId} at revision ${state.revision}`);
  }

  appendAudit(e: AuditEvent): void {
    this.db
      .prepare('INSERT INTO audit_events (scene_id, user_id, command_type, ok, code, revision, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(e.sceneId, e.userId, e.commandType, e.ok ? 1 : 0, e.code ?? null, e.revision, new Date().toISOString());
  }

  isGmAnywhere(userId: string): boolean {
    return !!this.db.prepare("SELECT 1 FROM scene_members WHERE user_id = ? AND role = 'gm' LIMIT 1").get(userId);
  }

  listPrefabs(ownerId: string): PrefabSummary[] {
    const rows = this.db.prepare('SELECT id, name, version, data, thumb IS NOT NULL AS has_thumb FROM prefabs WHERE owner_id = ? ORDER BY name').all(ownerId) as Array<{
      has_thumb: number;
      id: string;
      name: string;
      version: number;
      data: string;
    }>;
    return rows.map((r) => ({ id: r.id, name: r.name, version: r.version, entityCount: (JSON.parse(r.data) as PrefabV1).entities.length, hasThumb: r.has_thumb === 1 }));
  }

  getPrefab(ownerId: string, id: string): PrefabV1 | undefined {
    const row = this.db.prepare('SELECT data FROM prefabs WHERE owner_id = ? AND id = ?').get(ownerId, id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as PrefabV1) : undefined;
  }

  savePrefab(ownerId: string, prefab: Omit<PrefabV1, 'version'>): number {
    const prev = this.db.prepare('SELECT version FROM prefabs WHERE owner_id = ? AND id = ?').get(ownerId, prefab.id) as { version: number } | undefined;
    const version = (prev?.version ?? 0) + 1;
    const data = JSON.stringify({ ...prefab, version });
    this.db
      .prepare(
        'INSERT INTO prefabs (owner_id, id, name, version, data, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(owner_id, id) DO UPDATE SET name = excluded.name, version = excluded.version, data = excluded.data, updated_at = excluded.updated_at',
      )
      .run(ownerId, prefab.id, prefab.name, version, data, new Date().toISOString());
    return version;
  }

  deletePrefab(ownerId: string, id: string): boolean {
    return this.db.prepare('DELETE FROM prefabs WHERE owner_id = ? AND id = ?').run(ownerId, id).changes > 0;
  }

  joinCampaign(campaignId: string, member: Member): void {
    this.db.exec('BEGIN');
    try {
      this.upsertUser(member.userId, member.name);
      this.db
        .prepare('INSERT INTO campaign_members (campaign_id, user_id, role) VALUES (?, ?, ?) ON CONFLICT(campaign_id, user_id) DO UPDATE SET role = excluded.role')
        .run(campaignId, member.userId, member.role);
      this.db
        .prepare(
          `INSERT INTO scene_members (scene_id, user_id, role) SELECT id, ?, ? FROM scenes WHERE campaign_id = ?
           ON CONFLICT(scene_id, user_id) DO UPDATE SET role = excluded.role`,
        )
        .run(member.userId, member.role, campaignId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  campaignRole(campaignId: string, userId: string): Role | undefined {
    const row = this.db.prepare('SELECT role FROM campaign_members WHERE campaign_id = ? AND user_id = ?').get(campaignId, userId) as { role: Role } | undefined;
    return row?.role;
  }

  campaignMembers(campaignId: string): Member[] {
    const rows = this.db
      .prepare('SELECT c.user_id, c.role, u.display_name FROM campaign_members c JOIN users u ON u.id = c.user_id WHERE c.campaign_id = ? ORDER BY c.user_id')
      .all(campaignId) as Array<{ user_id: string; role: Role; display_name: string }>;
    return rows.map((r) => ({ userId: r.user_id, role: r.role, name: r.display_name }));
  }

  campaignScenes(campaignId: string): Array<{ sceneId: string; name: string }> {
    const rows = this.db.prepare('SELECT id, name FROM scenes WHERE campaign_id = ? ORDER BY updated_at, id').all(campaignId) as Array<{ id: string; name: string | null }>;
    return rows.map((r) => ({ sceneId: r.id, name: r.name ?? r.id }));
  }

  scenesOf(userId: string): Array<{ sceneId: string; role: Role }> {
    const rows = this.db.prepare('SELECT scene_id, role FROM scene_members WHERE user_id = ? ORDER BY scene_id').all(userId) as Array<{ scene_id: string; role: Role }>;
    return rows.map((r) => ({ sceneId: r.scene_id, role: r.role }));
  }

  saveAssetVersion(ownerId: string, manifest: AssetManifestV1, report: AssetReport, thumb?: Uint8Array): number | undefined {
    const prev = this.db.prepare('SELECT owner_id, latest FROM assets WHERE id = ?').get(manifest.id) as { owner_id: string; latest: number } | undefined;
    if (prev && prev.owner_id !== ownerId) return undefined;
    // Same file and same asset.json as the latest version (e.g. importing a scene folder again): reuse it.
    if (prev) {
      const last = this.db.prepare('SELECT manifest, sha256 FROM asset_versions WHERE asset_id = ? AND version = ?').get(manifest.id, prev.latest) as { manifest: string; sha256: string } | undefined;
      if (last && last.sha256 === report.sha256 && last.manifest === JSON.stringify(manifest)) return prev.latest;
    }
    const version = (prev?.latest ?? 0) + 1;
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          'INSERT INTO assets (id, owner_id, name, category, latest, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, latest = excluded.latest, updated_at = excluded.updated_at',
        )
        .run(manifest.id, ownerId, manifest.name, manifest.category, version, now);
      this.db
        .prepare('INSERT INTO asset_versions (asset_id, version, manifest, report, sha256, created_at, thumb) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(manifest.id, version, JSON.stringify(manifest), JSON.stringify(report), report.sha256, now, thumb ?? null);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return version;
  }

  listAssets(ownerId: string): AssetSummary[] {
    const rows = this.db
      .prepare('SELECT a.id, a.name, a.category, a.latest, v.report, v.thumb IS NOT NULL AS has_thumb FROM assets a JOIN asset_versions v ON v.asset_id = a.id AND v.version = a.latest WHERE a.owner_id = ? ORDER BY a.name')
      .all(ownerId) as Array<{ id: string; name: string; category: string; latest: number; report: string; has_thumb: number }>;
    return rows.map((r) => {
      const report = JSON.parse(r.report) as AssetReport;
      return { id: r.id, name: r.name, category: r.category, version: r.latest, triangles: report.triangles, warnings: report.warnings.length, hasThumb: r.has_thumb === 1 };
    });
  }

  getAssetVersion(id: string, version: number): StoredAssetVersion | undefined {
    const row = this.db
      .prepare('SELECT a.owner_id, v.version, v.manifest, v.report FROM asset_versions v JOIN assets a ON a.id = v.asset_id WHERE v.asset_id = ? AND v.version = ?')
      .get(id, version) as { owner_id: string; version: number; manifest: string; report: string } | undefined;
    return row ? { ownerId: row.owner_id, version: row.version, manifest: JSON.parse(row.manifest), report: JSON.parse(row.report) } : undefined;
  }

  getAssetThumb(id: string, version: number): Uint8Array | undefined {
    const row = this.db.prepare('SELECT thumb FROM asset_versions WHERE asset_id = ? AND version = ?').get(id, version) as { thumb: Uint8Array | null } | undefined;
    return row?.thumb ?? undefined;
  }

  setPrefabThumb(ownerId: string, id: string, png: Uint8Array): boolean {
    return this.db.prepare('UPDATE prefabs SET thumb = ? WHERE owner_id = ? AND id = ?').run(png, ownerId, id).changes > 0;
  }

  getPrefabThumb(ownerId: string, id: string): Uint8Array | undefined {
    const row = this.db.prepare('SELECT thumb FROM prefabs WHERE owner_id = ? AND id = ?').get(ownerId, id) as { thumb: Uint8Array | null } | undefined;
    return row?.thumb ?? undefined;
  }

  deleteAsset(ownerId: string, id: string): boolean {
    this.db.prepare('DELETE FROM asset_versions WHERE asset_id = (SELECT id FROM assets WHERE id = ? AND owner_id = ?)').run(id, ownerId);
    return this.db.prepare('DELETE FROM assets WHERE id = ? AND owner_id = ?').run(id, ownerId).changes > 0;
  }

  close(): void {
    this.db.close();
  }
}
