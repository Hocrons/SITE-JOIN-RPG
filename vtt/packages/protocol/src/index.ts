import { z } from 'zod';
import type { ProjectedWorld, Role, WorldCommand, WorldDelta } from '@vtt/world-core';

/**
 * Realtime wire protocol v1 (docs/specs/MULTIPLAYER.md). Every client message is untrusted and parsed with
 * these schemas; server messages are typed only (the client trusts its server).
 */
export const PROTOCOL_VERSION = 1 as const;

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/);
const finite = z.number().finite();
const vec3 = z.tuple([finite, finite, finite]);
const userList = z.array(id).max(64);

export const worldCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open'), entityId: id, characterId: id.optional() }).strict(),
  z.object({ type: z.literal('close'), entityId: id }).strict(),
  z.object({ type: z.literal('collect'), itemId: id, characterId: id }).strict(),
  z.object({ type: z.literal('move'), entityId: id, position: vec3, rotationY: finite.optional() }).strict(),
  z.object({ type: z.literal('useStairs'), characterId: id, stairsId: id }).strict(),
  z.object({ type: z.literal('setHidden'), entityId: id, hidden: z.boolean() }).strict(),
  z.object({ type: z.literal('setRegionRevealed'), regionId: id, revealedTo: z.union([z.literal('all'), userList]) }).strict(),
  z.object({ type: z.literal('setLocked'), entityId: id, locked: z.boolean() }).strict(),
  z.object({ type: z.literal('toggle'), entityId: id, on: z.boolean() }).strict(),
  z
    .object({
      type: z.literal('syncCombat'),
      active: z.boolean(),
      round: z.number().int().min(0).max(100000),
      turnRef: z.string().min(1).max(128).nullable(),
      deslocamentoM: z.record(z.string().max(128), z.number().min(0).max(300)),
    })
    .strict(),
  z
    .object({
      type: z.literal('placeToken'),
      entityId: id,
      kind: z.enum(['character', 'creature']),
      floorId: id,
      position: vec3,
      name: z.string().min(1).max(80),
      size: z.enum(['minusculo', 'pequeno', 'medio', 'grande', 'enorme', 'colossal']).optional(),
      hidden: z.boolean().optional(),
      externalCharacterRef: z.object({ system: z.string().min(1).max(32), id }).strict().optional(),
      controlledBy: z.array(id).max(16).optional(),
    })
    .strict(),
  z.object({ type: z.literal('removeToken'), entityId: id }).strict(),
]);

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ v: z.literal(PROTOCOL_VERSION), type: z.literal('hello'), token: z.string().min(16).max(256), sceneId: id }).strict(),
  z.object({ v: z.literal(PROTOCOL_VERSION), type: z.literal('command'), requestId: id, command: worldCommandSchema }).strict(),
  z.object({ v: z.literal(PROTOCOL_VERSION), type: z.literal('ping') }).strict(),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

// Compile-time check: the wire schema must produce valid domain commands.
type _CommandCompat = z.infer<typeof worldCommandSchema> extends WorldCommand ? true : never;
const _commandCompat: _CommandCompat = true;
void _commandCompat;

export type ErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID'
  | 'LOCKED'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'UNAUTHENTICATED'
  | 'INTERNAL';

export interface PresenceUser {
  userId: string;
  name: string;
  role: Role;
}

export type ServerMessage =
  | { v: 1; type: 'welcome'; userId: string; name: string; role: Role; sceneId: string }
  | { v: 1; type: 'snapshot'; world: ProjectedWorld }
  | { v: 1; type: 'delta'; delta: WorldDelta }
  | { v: 1; type: 'ack'; requestId: string; revision: number }
  | { v: 1; type: 'error'; requestId?: string; code: ErrorCode; message: string }
  | { v: 1; type: 'presence'; users: PresenceUser[] }
  | { v: 1; type: 'pong' };

export type ParseResult = { ok: true; message: ClientMessage } | { ok: false; error: string };

/** Parses a raw client frame. Never throws. */
export function parseClientMessage(raw: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Mensagem não é JSON válido.' };
  }
  const result = clientMessageSchema.safeParse(json);
  if (!result.success) return { ok: false, error: 'Mensagem inválida.' };
  return { ok: true, message: result.data };
}

export const WS_PATH = '/ws';
export const MAX_MESSAGE_BYTES = 64 * 1024;
export * from './scene-manifest.js';
export * from './json-schema.js';
export * from './asset-manifest.js';
