import { DatabaseSync } from 'node:sqlite';
import type { PrefabV1, Role, UserId, WorldState } from '@vtt/world-core';

export interface Member {
  userId: UserId;
  name: string;
  role: Role;
}

export interface StoredScene {
  sceneId: string;
  state: WorldState;
  members: Member[];
}

export interface PrefabSummary {
  id: string;
  name: string;
  version: number;
  entityCount: number;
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
  close(): void;
}

const SCHEMA_VERSION = 2;

export class SqliteWorldRepository implements WorldRepository {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;');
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
        .prepare('INSERT INTO scenes (id, state, revision, updated_at) VALUES (?, ?, ?, ?)')
        .run(scene.sceneId, JSON.stringify(scene.state), scene.state.revision, new Date().toISOString());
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
    const rows = this.db.prepare('SELECT id, name, version, data FROM prefabs WHERE owner_id = ? ORDER BY name').all(ownerId) as Array<{
      id: string;
      name: string;
      version: number;
      data: string;
    }>;
    return rows.map((r) => ({ id: r.id, name: r.name, version: r.version, entityCount: (JSON.parse(r.data) as PrefabV1).entities.length }));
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

  close(): void {
    this.db.close();
  }
}
