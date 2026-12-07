import {
  applyCommand,
  diffProjections,
  isEmptyDelta,
  projectWorld,
  type ProjectedWorld,
  type Viewer,
  type WorldCommand,
  type WorldState,
} from '@vtt/world-core';
import type { ServerMessage } from '@vtt/protocol';
import type { Member, WorldRepository } from './repository.js';

/** Transport-agnostic connection as seen by a room. */
export interface RoomConnection {
  send(message: ServerMessage): void;
}

interface Participant {
  viewer: Viewer;
  name: string;
  lastProjection: ProjectedWorld;
}

/**
 * Authoritative state for one scene. All methods are synchronous, so commands are strictly serialized
 * on the event loop (ADR-0006). Every outgoing world payload is a per-viewer projection or delta (ADR-0002).
 */
export class SceneRoom {
  private state: WorldState;
  private readonly members: Map<string, Member>;
  private readonly participants = new Map<RoomConnection, Participant>();

  constructor(
    readonly sceneId: string,
    private readonly repo: WorldRepository,
    initial: { state: WorldState; members: Member[] },
  ) {
    this.state = initial.state;
    this.members = new Map(initial.members.map((m) => [m.userId, m]));
  }

  get revision(): number {
    return this.state.revision;
  }

  get connectionCount(): number {
    return this.participants.size;
  }

  /** Adds or updates a member (campaign join); role changes apply to the next `join`. */
  upsertMember(member: Member): void {
    this.members.set(member.userId, member);
  }

  memberOf(userId: string): Member | undefined {
    return this.members.get(userId);
  }

  /** Adds an authenticated connection. Role comes from server-side membership only. */
  join(conn: RoomConnection, member: Member): void {
    const viewer: Viewer = { userId: member.userId, role: member.role };
    const projection = projectWorld(this.state, viewer);
    this.participants.set(conn, { viewer, name: member.name, lastProjection: projection });
    conn.send({ v: 1, type: 'welcome', userId: member.userId, name: member.name, role: member.role, sceneId: this.sceneId });
    conn.send({ v: 1, type: 'snapshot', world: projection });
    this.broadcastPresence();
  }

  leave(conn: RoomConnection): void {
    if (this.participants.delete(conn)) this.broadcastPresence();
  }

  /** Validates, persists (write-through) and broadcasts. Returns the reply for the origin connection. */
  handleCommand(conn: RoomConnection, requestId: string, command: WorldCommand): ServerMessage {
    const participant = this.participants.get(conn);
    if (!participant) return { v: 1, type: 'error', requestId, code: 'UNAUTHENTICATED', message: 'Conexão não está na cena.' };

    const result = applyCommand(this.state, participant.viewer, command);
    if (!result.ok) {
      this.audit(participant.viewer.userId, command.type, false, result.code);
      return { v: 1, type: 'error', requestId, code: result.code, message: result.message };
    }

    try {
      this.repo.saveState(this.sceneId, result.state);
    } catch {
      this.audit(participant.viewer.userId, command.type, false, 'INTERNAL');
      return { v: 1, type: 'error', requestId, code: 'INTERNAL', message: 'Falha ao salvar o estado. Nada foi alterado.' };
    }
    this.state = result.state;
    this.audit(participant.viewer.userId, command.type, true);

    for (const [other, p] of this.participants) {
      const next = projectWorld(this.state, p.viewer);
      const delta = diffProjections(p.lastProjection, next);
      p.lastProjection = next;
      if (!isEmptyDelta(delta)) other.send({ v: 1, type: 'delta', delta });
    }
    return { v: 1, type: 'ack', requestId, revision: this.state.revision };
  }

  /** Current full state, for GM-only authoring endpoints. Callers must check GM membership first. */
  get fullState(): WorldState {
    return this.state;
  }

  /**
   * Replaces the whole scene (editor publish, docs/specs/EDITOR.md). Optimistic concurrency on `baseRevision`
   * unless `force`. Every viewer then receives a fresh projected snapshot.
   */
  publishState(
    userId: string,
    next: WorldState,
    baseRevision: number,
    force: boolean,
    opts: { resetCombat?: boolean } = {},
  ): { ok: true; revision: number } | { ok: false; code: 'CONFLICT' | 'INTERNAL'; message: string } {
    if (!force && baseRevision !== this.state.revision) {
      this.audit(userId, 'publishScene', false, 'CONFLICT');
      return { ok: false, code: 'CONFLICT', message: 'A cena mudou desde que o rascunho foi carregado.' };
    }
    // Combat is live session data (synced from the site), not authored: keep it across editor publishes
    // (the dev reset clears it so browser tests start without a combat).
    const { combat: _ignored, ...authored } = next;
    const keep = !opts.resetCombat && this.state.combat;
    const state: WorldState = { ...authored, id: this.state.id, revision: this.state.revision + 1, ...(keep ? { combat: this.state.combat } : {}) };
    try {
      this.repo.saveState(this.sceneId, state);
    } catch {
      this.audit(userId, 'publishScene', false, 'INTERNAL');
      return { ok: false, code: 'INTERNAL', message: 'Falha ao salvar a cena. Nada foi alterado.' };
    }
    this.state = state;
    this.audit(userId, 'publishScene', true);
    for (const [conn, p] of this.participants) {
      p.lastProjection = projectWorld(this.state, p.viewer);
      conn.send({ v: 1, type: 'snapshot', world: p.lastProjection });
    }
    return { ok: true, revision: state.revision };
  }

  private audit(userId: string, commandType: string, ok: boolean, code?: string): void {
    try {
      this.repo.appendAudit({ sceneId: this.sceneId, userId, commandType, ok, revision: this.state.revision, ...(code ? { code } : {}) });
    } catch {
      // Audit failure must not break play; surfaced via server logs in M6 hardening.
    }
  }

  private broadcastPresence(): void {
    const seen = new Map<string, { userId: string; name: string; role: Viewer['role'] }>();
    for (const p of this.participants.values()) seen.set(p.viewer.userId, { userId: p.viewer.userId, name: p.name, role: p.viewer.role });
    const users = [...seen.values()];
    for (const conn of this.participants.keys()) conn.send({ v: 1, type: 'presence', users });
  }
}
