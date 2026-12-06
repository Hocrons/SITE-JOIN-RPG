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
  | 'creature';

export interface ProceduralVisual {
  kind: 'procedural';
  shape: ProceduralShape;
  size: Vec3;
  color: string;
  /** Mesh offset from the entity origin (e.g. a hinged door's mesh offset from its pivot). */
  offset?: Vec3;
}

/** Placeholder for M4 asset-backed visuals. */
export interface AssetVisual {
  kind: 'asset';
  assetId: string;
  version: number;
  node?: string;
}

export type Visual = ProceduralVisual | AssetVisual;

export type StructureRole = 'floor' | 'wall' | 'roof' | 'stairs';

export interface StructureInfo {
  role: StructureRole;
  /** Outward normal (world XZ) for exterior walls; used by client-side cutaways only. */
  exteriorNormal?: Vec3;
  /** Stairs root only: climbs `rise` m over `run` m along local +X, centered on the root (VTT-028). */
  stairs?: { run: number; rise: number };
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

export interface Components {
  openable?: Openable;
  lockable?: Lockable;
  container?: Container;
  inspectable?: Inspectable;
  collectible?: Record<string, never>;
  movable?: Record<string, never>;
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
}

export interface WorldState {
  id: string;
  revision: number;
  floors: Floor[];
  entities: Record<EntityId, Entity>;
  regions: Record<RegionId, Region>;
  settings: WorldSettings;
}

export type Role = 'gm' | 'player';

export interface Viewer {
  userId: UserId;
  role: Role;
}

export const IDENTITY_ROTATION: Vec3 = [0, 0, 0];
export const UNIT_SCALE: Vec3 = [1, 1, 1];
