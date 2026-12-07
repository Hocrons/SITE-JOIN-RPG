/**
 * World model. Units: meters, +Y up, right-handed (glTF convention).
 * Root entity transforms are relative to their floor's elevation; child transforms are local to the parent.
 */

export type EntityId = string;
export type UserId = string;
export type RegionId = string;
export type FloorId = string;

export type Vec3 = [number, number, number];

export interface Transform {
  position: Vec3;
  /** Euler XYZ in radians. */
  rotation: Vec3;
  scale: Vec3;
}

export type EntityKind = 'structure' | 'prop' | 'item' | 'character';

export type ProceduralShape =
  | 'box'
  | 'openBox' // five panels, front (+Z) open — cabinets, shelves
  | 'drawer' // open-top tray with front panel
  | 'paper'
  | 'key'
  | 'miniature'
  | 'creature'
  | 'lamp' // pole + shade, bulb glows when its light is on
  | 'pendant'; // ceiling lamp: cord from the top of the box down to a shade + bulb

export interface ProceduralVisual {
  kind: 'procedural';
  shape: ProceduralShape;
  size: Vec3;
  color: string;
  /** Mesh offset from the entity origin (e.g. a hinged door's mesh offset from its pivot). */
  offset?: Vec3;
}

/** GLB-backed visual (M4, docs/specs/ASSET_PIPELINE.md). */
export interface AssetVisual {
  kind: 'asset';
  assetId: string;
  version: number;
  /** Bounding box (m) of what this entity renders; used like a procedural size for footprints. */
  size: Vec3;
  /** Render only this node (an articulated part), moved so its pivot is the entity origin. */
  node?: string;
  /** Part nodes rendered by child entities, hidden from this one. */
  exclude?: string[];
}

export type Visual = ProceduralVisual | AssetVisual;

export type StructureRole = 'floor' | 'wall' | 'roof' | 'stairs';

export interface StructureInfo {
  role: StructureRole;
  /** Outward normal (world XZ) for exterior walls; used by client-side cutaways only. */
  exteriorNormal?: Vec3;
  /** Stairs root only: climbs `rise` m over `run` m along local +X, centered on the root (VTT-028). */
  stairs?: { run: number; rise: number };
  /** Walls: logical end points (floor-local XZ) of the whole wall, used to snap and join corners (VTT-032c). */
  ends?: [[number, number], [number, number]];
  /** Wall pieces made by cutting an opening: `cut` groups the pieces; `prev` stacks earlier cuts (VTT-032c). */
  opening?: { cut: string; prev?: string[] };
}

export interface Openable {
  motion: 'hinge' | 'slide';
  /** Local unit axis: rotation axis for hinge, translation direction for slide. */
  axis: Vec3;
  /** Radians (hinge) or meters (slide) when fully open. */
  openAmount: number;
  isOpen: boolean;
}

export interface Lockable {
  locked: boolean;
  /** Item that unlocks it when carried by the acting character. */
  keyItemId?: EntityId;
}

export interface Container {
  slots: string[];
  /** Parts (e.g. doors) that must be open for the contents to be accessible/visible. */
  coveredBy?: EntityId[];
  /** Contents visible only to controllers of this entity (character inventories). */
  private?: boolean;
}

export interface Inspectable {
  title: string;
  description: string;
}

/** Point light emitted at `height` m above the entity origin (VTT-037). Off when a `switchable` is off. */
export interface LightSource {
  color: string;
  /** Candela-like intensity (three.js physical units are not used; 1–20 typical). */
  intensity: number;
  /** Distance where the light reaches zero, meters. */
  range: number;
  height: number;
  /** Requests a shadow; the renderer honors at most MAX_SHADOW_LIGHTS of them. */
  castShadow?: boolean;
  /** 'point' (default) shines everywhere; 'spot' is a cone along the entity's local +Z, tilted down by `pitch`. */
  kind?: 'point' | 'spot';
  /** Spot cone half-angle, degrees (5–80). */
  angle?: number;
  /** Spot tilt below horizontal, degrees (-90–90). */
  pitch?: number;
  /** Visual effect, client-side only (not synchronized between viewers). */
  effect?: 'steady' | 'flicker' | 'blink';
}

/** Something players or the GM can turn on/off (lamps, switches). */
export interface Switchable {
  on: boolean;
}

export interface Components {
  openable?: Openable;
  lockable?: Lockable;
  container?: Container;
  inspectable?: Inspectable;
  collectible?: Record<string, never>;
  movable?: Record<string, never>;
  light?: LightSource;
  switchable?: Switchable;
  /** Area where moving costs double (terrain difícil); footprint = the entity's visual box. */
  terrain?: { difficult: boolean };
  /** Map-rule data of a character/creature: size category (table 7.1) and darkness senses. */
  creature?: { size: import('./map-rules.js').SizeCategory; sense?: import('./map-rules.js').Sense };
}

/** GM-only data. Never projected to players. */
export interface GmData {
  hidden: boolean;
  notes?: string;
  /** Players to whom a hidden entity is individually revealed. */
  revealedTo?: UserId[];
}

export interface ExternalCharacterRef {
  system: string;
  id: string;
}

export interface PrefabRef {
  id: string;
  version: number;
}

export interface Entity {
  id: EntityId;
  kind: EntityKind;
  name: string;
  floorId: FloorId;
  parentId: EntityId | null;
  /** Present when this entity is *content* of the parent's container; absent for parts. */
  slot?: string;
  transform: Transform;
  visual?: Visual;
  structure?: StructureInfo;
  components: Components;
  regionId?: RegionId;
  controlledBy?: UserId[];
  externalCharacterRef?: ExternalCharacterRef;
  /** Authoring link to the prefab this root was placed from (VTT-033). Stripped for players. */
  prefabRef?: PrefabRef;
  gm: GmData;
}

export interface Floor {
  id: FloorId;
  name: string;
  index: number;
  elevation: number;
  height: number;
}

export interface Region {
  id: RegionId;
  floorId: FloorId;
  name: string;
  /** 'all' or the list of players who can see it. Empty list = hidden. */
  revealedTo: 'all' | UserId[];
}

export interface WorldSettings {
  /** When false, structure (walls/floors) in unrevealed regions is still sent (non-secret map layout). */
  structureConfidential: boolean;
  /** Scene-wide light preset (VTT-037). Absent = 'outdoor'. */
  lighting?: LightingPreset;
}

export type LightingPreset = 'outdoor' | 'indoor' | 'night';

/** Lights that may cast shadows at the same time (point-light shadows cost 6 renders each). */
export const MAX_SHADOW_LIGHTS = 2;

/** True when an entity currently emits light. */
export function isLightOn(e: { components: Components }): boolean {
  return !!e.components.light && (e.components.switchable?.on ?? true);
}

export interface WorldState {
  id: string;
  revision: number;
  floors: Floor[];
  entities: Record<EntityId, Entity>;
  regions: Record<RegionId, Region>;
  settings: WorldSettings;
  /** Live combat from the site (synced by the GM, MAP-3). Absent = exploration (free movement). */
  combat?: CombatState;
}

/**
 * Turn and movement budget per the book: on its turn a character may move up to 2× deslocamento (move action +
 * standard action spent moving). `turnRef` / `deslocamentoM` keys are external sheet ids (Paratus personagem ids).
 */
export interface CombatState {
  active: boolean;
  round: number;
  turnRef: string | null;
  deslocamentoM: Record<string, number>;
  /** Meters already spent this turn, per scene entity. Reset when round or turn changes. */
  spentM: Record<EntityId, number>;
}

export type Role = 'gm' | 'player';

export interface Viewer {
  userId: UserId;
  role: Role;
}

export const IDENTITY_ROTATION: Vec3 = [0, 0, 0];
export const UNIT_SCALE: Vec3 = [1, 1, 1];
