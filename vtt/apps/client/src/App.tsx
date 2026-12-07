import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels';
import { Backpack, Crosshair, Library, ListTree, Map as MapIcon, MousePointer2, PanelRightOpen, Plus, ScrollText, Search, Eye, EyeOff, Ghost, Ruler, Trash, UserPlus, SlidersHorizontal, Swords, Users } from 'lucide-react';
import type { ProjectedEntity, Vec3 } from '@vtt/world-core';
import type { ProjectedWorld, Viewer } from '@vtt/world-core';
import { extractPrefab, instantiatePrefab, projectWorld, regionAt, SAMPLE_USERS, updatePrefabInstances, type PrefabV1 } from '@vtt/world-core';
import { parseSceneManifest } from '@vtt/protocol';
import { tinykeys } from 'tinykeys';
import { editorStore, redo, undo, useEditor } from './editor/editor-store';
import { duplicateEntity, newEntityId, removeEntity, type EditorTool } from './editor/actions';
import { groupRemoveOp, groupTransformOp } from './editor/group';
import { clearDraft, draftKey, loadDraft, startAutosave } from './editor/autosave';

import { BUILD_TOOLS, TRANSFORM_TOOLS, EditorBar, EditorSceneSettings, EditorToolOptions, EntityInspector, LayerToggles, NumberField, type LayerKind } from './editor/EditorPanel';
import { PrefabPanel } from './editor/PrefabPanel';
import { AssetPanel } from './editor/AssetPanel';
import { viewportCapture } from './scene/capture';

// The outliner pulls react-arborist (~100 kB): loaded only when a GM opens the editor (VTT-039).
const SceneOutliner = lazy(() => import('./editor/SceneOutliner').then((m) => ({ default: m.SceneOutliner })));
import { addFloorOp, lampOp, mapPieceOp, NEW_REGION, openingOp, randomIds, roomOp, stairsOp, wallOp, type BuildTool } from './editor/build-tools';
import { ANGLE_STEP_RAD, GRID_STEP_M, normalizeAngle, snap } from './editor/snap';
import type { GizmoSpec } from './scene/EditGizmo';
import { nextLogId, type LogEntry } from './session/types';
import { useLocalSession } from './session/local-session';
import { useNetworkSession } from './session/network-session';
import type { Session } from './session/types';
import { WorldViewport, type FocusRequest } from './scene/WorldViewport';
import { publishFrameStats, useFrameStats } from './scene/frame-stats';
import { approxWorldPosition, type CameraPreset, type ViewSettings, type WallMode } from './scene/view-settings';
import { t } from './ui/strings';
import { useCombatSync } from './rules/combat-sync';
import { MapRulesPanel, type RulerState } from './ui/MapRulesPanel';
import { combatStatus, DEFAULT_DESLOCAMENTO_M, rulerText, type RulesOverlay } from './rules/overlay';
import { IconButton, Tip } from './ui/kit/IconButton';
import { ToolRail } from './ui/shell/ToolRail';
import { ViewDock } from './ui/shell/ViewDock';
import { SidePanel, type PanelTab } from './ui/shell/SidePanel';
import { Toasts } from './ui/shell/Toasts';
import { CommandPalette } from './ui/shell/CommandPalette';
import { buildActions } from './ui/actions';
import { initials, loadPrefs, pickTab, savePrefs, type LayoutPrefs } from './ui/shell/layout-prefs';
import { SelectionPanel } from './ui/panels/SelectionPanel';
import { TablePanel } from './ui/panels/TablePanel';
import { MapContextMenu, type MenuEntry } from './ui/shell/MapContextMenu';
import { newTokenId } from './ui/table-tokens';
import type { MapHit } from './scene/EntityNode';
import { PARATUS_SYSTEM, pcUserId, useSheets } from './session/paratus-sheets';
import { LogPanel } from './ui/panels/LogPanel';
import { InventoryPanel } from './ui/panels/InventoryPanel';

const WALL_CYCLE: WallMode[] = ['cutaway', 'down', 'up'];

const params = new URLSearchParams(location.search);
const LOCAL_MODE = params.get('local') === '1';
const INITIAL_USER = params.get('user') ?? SAMPLE_USERS.gm;

export function App() {
  const local = useLocalSession(LOCAL_MODE, INITIAL_USER);
  const network = useNetworkSession(!LOCAL_MODE, INITIAL_USER);
  const session = LOCAL_MODE ? local : network;

  if (!session.projected || !session.viewer) {
    return (
      <div className="loading" role="status">
        <strong>{t.appTitle}</strong>
        <p>{session.status === 'offline' ? t.offline : t.connecting}</p>
        {session.statusDetail && <p className="hint">{session.statusDetail}</p>}
      </div>
    );
  }
  return <TableView key={session.viewer.userId} session={session} world={session.projected} viewer={session.viewer} />;
}

function TableView({ session, world: liveWorld, viewer }: { session: Session; world: ProjectedWorld; viewer: Viewer }) {
  const { dispatch } = session;
  const isGm = viewer.role === 'gm';

  // Scene editor (GM only, docs/specs/EDITOR.md): the viewport shows the draft instead of the live projection.
  const [editing, setEditing] = useState(false);
  const draft = useEditor((s) => s.draft);
  const world = useMemo(() => (editing && draft ? projectWorld(draft, viewer) : liveWorld), [editing, draft, viewer, liveWorld]);
  useCombatSync(liveWorld, isGm, dispatch);
  // Editor layers (VTT-036b): roots of hidden categories are not rendered (their parts/contents go with them).
  const [hiddenLayers, setHiddenLayers] = useState<Set<LayerKind>>(() => new Set());
  const shownWorld = useMemo(() => {
    if (!editing || hiddenLayers.size === 0) return world;
    const entities = Object.fromEntries(Object.entries(world.entities).filter(([, e]) => e.parentId !== null || !hiddenLayers.has(e.kind)));
    return { ...world, entities };
  }, [editing, hiddenLayers, world]);
  const [tool, setTool] = useState<EditorTool>('translate');
  const [snapOn, setSnapOn] = useState(true);
  const [wallExterior, setWallExterior] = useState(false);
  const [roomRegion, setRoomRegion] = useState(NEW_REGION);
  const [pending, setPending] = useState<Vec3 | null>(null);
  const [placing, setPlacing] = useState<PrefabV1 | null>(null);
  const [prefabRefresh, setPrefabRefresh] = useState(0);
  const isBuildTool = tool === 'wall' || tool === 'room' || tool === 'door' || tool === 'window' || tool === 'stairs' || tool === 'light' || tool === 'character' || tool === 'creature' || tool === 'terrain' || tool === 'place';
  const chooseTool = (next: EditorTool) => {
    setTool(next);
    setPending(null);
    if (next !== 'place') setPlacing(null);
  };
  const [uiLog, setUiLog] = useState<LogEntry[]>([]);
  const addUiLog = useCallback((ok: boolean, text: string) => setUiLog((prev) => [{ id: nextLogId(), ok, text }, ...prev].slice(0, 8)), []);
  const log = useMemo(() => [...uiLog, ...session.log].sort((a, b) => b.id - a.id).slice(0, 8), [uiLog, session.log]);

  const enterEditor = async () => {
    setEditing(true);
    try {
      const { manifest, revision } = await session.editor.load();
      const parsed = parseSceneManifest(manifest, revision);
      if (!parsed.ok) throw new Error(parsed.issues[0]?.message ?? 'Manifesto inválido.');
      const key = draftKey(parsed.state.id, viewer.userId);
      const saved = loadDraft(localStorage, key);
      if (saved && confirm(t.editor.recover(new Date(saved.savedAt).toLocaleString('pt-BR'), saved.baseRevision, revision))) {
        editorStore.getState().begin(saved.draft, saved.baseRevision);
        editorStore.setState({ dirty: true });
        addUiLog(true, t.editor.recovered);
      } else {
        clearDraft(localStorage, key);
        editorStore.getState().begin(parsed.state, revision);
      }
    } catch (err) {
      setEditing(false);
      addUiLog(false, err instanceof Error ? err.message : String(err));
    }
  };
  useEffect(() => () => editorStore.getState().end(), []);
  const draftSceneId = editing ? draft?.id : undefined;
  useEffect(() => {
    if (!draftSceneId) return;
    return startAutosave(editorStore, draftKey(draftSceneId, viewer.userId), localStorage, (m) => addUiLog(false, m));
  }, [draftSceneId, viewer.userId, addUiLog]);

  const [view, setView] = useState<ViewSettings>(() => ({
    floorIndex: 0,
    wallMode: 'cutaway',
    showRoof: false,
    preset: 'iso',
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  }));
  const [selectedRaw, setSelected] = useState<string | null>(null);
  const [rulesOverlay, setRulesOverlay] = useState<RulesOverlay | null>(null);
  const [ruler, setRuler] = useState<RulerState>({ active: false });
  /** GM live placement (UI-1e): the next floor click puts this token there. */
  const [livePlace, setLivePlace] = useState<{ kind: 'character' | 'creature'; name: string; sheetId?: string; pc?: boolean } | null>(null);
  const [mapMenu, setMapMenu] = useState<{ x: number; y: number; hit: MapHit } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const sheets = useSheets();
  const [focus, setFocus] = useState<FocusRequest | null>(null);

  const selected = selectedRaw ? world.entities[selectedRaw] : undefined;
  // In the editor, clicking a part/content selects its root object (parts move with their parent).
  // Editor multi-select (VTT-031b): Shift+click toggles extra roots; the primary carries the gizmo/inspector.
  const [extra, setExtra] = useState<string[]>([]);
  const selectEntity = useCallback(
    (id: string | null, additive = false) => {
      let cur = id && editing && draft ? draft.entities[id] : undefined;
      while (cur && cur.parentId !== null) cur = draft!.entities[cur.parentId];
      const next = cur ? cur.id : id;
      if (editing && additive && next && selectedRaw && next !== selectedRaw) {
        setExtra((xs) => (xs.includes(next) ? xs.filter((x) => x !== next) : [...xs, next]));
        return;
      }
      if (additive && next === selectedRaw) return;
      setExtra([]);
      setSelected(next);
    },
    [editing, draft, selectedRaw],
  );
  const extraRoots = useMemo(() => (editing && draft ? extra.filter((id) => draft.entities[id]?.parentId === null) : []), [editing, draft, extra]);
  const extraSet = useMemo(() => new Set(extraRoots), [extraRoots]);
  const selectionIds = selectedRaw ? [selectedRaw, ...extraRoots] : [];
  const draftSelected = editing && selectedRaw ? draft?.entities[selectedRaw] : undefined;
  /** Moved/placed objects take the fog region of the room under them (secrecy: no stale revealed region). */
  const regionPatch = (floorId: string, x: number, z: number): { regionId?: string } => {
    const region = draft ? regionAt(draft, floorId, [x, z]) : undefined;
    return region ? { regionId: region } : {};
  };
  const gizmo = useMemo<GizmoSpec | null>(() => {
    if (!draftSelected || draftSelected.parentId !== null || draftSelected.structure || (tool !== 'translate' && tool !== 'rotate')) return null;
    const target = draftSelected;
    return {
      entityId: target.id,
      mode: tool,
      fixed: { y: target.transform.position[1], rx: target.transform.rotation[0], rz: target.transform.rotation[2] },
      snap: snapOn ? { grid: GRID_STEP_M, angle: ANGLE_STEP_RAD } : null,
      onCommit: (position, rotationY) => {
        if (!draft) return false;
        const op = groupTransformOp(draft, target.id, extraRoots, [round3(position[0]), target.transform.position[1], round3(position[2])], normalizeAngle(rotationY));
        if (typeof op === 'string') {
          addUiLog(false, op);
          return false;
        }
        const r = editorStore.getState().apply(op);
        if (!r.ok) addUiLog(false, r.message);
        return r.ok;
      },
    };
  }, [draftSelected, tool, snapOn, addUiLog, draft, extraRoots]);

  const activeFloor = world.floors.find((f) => f.index === view.floorIndex) ?? world.floors[0];
  const applyBuild = (op: ReturnType<typeof wallOp>, kind: BuildTool) => {
    if (typeof op === 'string') return addUiLog(false, op);
    const r = editorStore.getState().apply(op);
    addUiLog(r.ok, r.ok ? t.editor.built[kind] : r.message);
  };
  const onBuildPoint = (raw: Vec3) => {
    if (!draft || !activeFloor) return;
    const p: Vec3 = snapOn ? [snap(raw[0], GRID_STEP_M), 0, snap(raw[2], GRID_STEP_M)] : [round(raw[0]), 0, round(raw[2])];
    if (tool === 'place') {
      if (!placing) return;
      const rootId = randomIds('obj');
      const region = regionAt(draft, activeFloor.id, [p[0], p[2]]);
      const entities = instantiatePrefab(placing, { rootId, floorId: activeFloor.id, position: p, ...(region ? { regionId: region } : {}) });
      const r = editorStore.getState().apply({ type: 'batch', ops: entities.map((entity) => ({ type: 'addEntity' as const, entity })) });
      addUiLog(r.ok, r.ok ? t.editor.placed(placing.name) : r.message);
      if (r.ok) setSelected(rootId);
      return;
    }
    if (tool === 'character' || tool === 'creature' || tool === 'terrain') {
      const { op, id } = mapPieceOp(draft, activeFloor.id, [p[0], p[2]], tool);
      const r = editorStore.getState().apply(op);
      addUiLog(r.ok, r.ok ? t.editor.built[tool] : r.message);
      if (r.ok) setSelected(id);
      return;
    }
    if (tool === 'light') {
      const { op, id } = lampOp(draft, activeFloor.id, [p[0], p[2]]);
      const r = editorStore.getState().apply(op);
      addUiLog(r.ok, r.ok ? t.editor.built.light : r.message);
      if (r.ok) setSelected(id);
      return;
    }
    if (tool !== 'wall' && tool !== 'room' && tool !== 'stairs') return;
    if (!pending) return setPending(p);
    const a: [number, number] = [pending[0], pending[2]];
    const b: [number, number] = [p[0], p[2]];
    setPending(null);
    if (tool === 'wall') applyBuild(wallOp(draft, activeFloor.id, a, b, wallExterior), 'wall');
    else if (tool === 'stairs') applyBuild(stairsOp(draft, activeFloor.id, a, b), 'stairs');
    else applyBuild(roomOp(draft, activeFloor.id, a, b, roomRegion), 'room');
  };
  // Play mode (VTT-028): with a controlled character selected, clicking stairs climbs/descends them.
  const controlsSelected = !!selected && selected.kind === 'character' && (isGm || (selected.controlledBy?.includes(viewer.userId) ?? false));
  const onPlayStructureClick = (entity: ProjectedEntity) => {
    if (entity.structure?.role !== 'stairs') return;
    if (!controlsSelected || !selected) return addUiLog(false, t.stairsSelectCharacter);
    const root = entity.parentId && world.entities[entity.parentId]?.structure?.role === 'stairs' ? entity.parentId : entity.id;
    dispatch({ type: 'useStairs', characterId: selected.id, stairsId: root }, t.stairsUsed(selected.name));
  };
  // Follow the selected character when it changes floor.
  const selectedFloor = !editing && controlsSelected ? selected?.floorId : undefined;
  useEffect(() => {
    const f = selectedFloor && world.floors.find((x) => x.id === selectedFloor);
    if (f) setView((v) => (v.floorIndex === f.index ? v : { ...v, floorIndex: f.index }));
  }, [selectedFloor]); // eslint-disable-line react-hooks/exhaustive-deps

  const onStructureClick = (entity: ProjectedEntity, point: Vec3) => {
    if (!draft) return;
    if (tool === 'door' || tool === 'window') {
      applyBuild(openingOp(draft, entity.id, [point[0], point[2]], tool, snapOn ? GRID_STEP_M : null), tool);
    } else if (tool === 'wall' || tool === 'room' || tool === 'stairs') {
      onBuildPoint(point); // clicking a wall face while drawing still places a point
    }
  };
  const savePrefab = async (rootId: string) => {
    if (!draft) return;
    // An instance can be saved back as a new version of its prefab (VTT-033b).
    const ref = draft.entities[rootId]?.prefabRef;
    let existing: PrefabV1 | null = null;
    if (ref) existing = await session.editor.getPrefab(ref.id).catch(() => null);
    const asVersion = existing !== null && confirm(t.editor.prefabNewVersion(existing.name));
    const name = asVersion ? existing!.name : prompt(t.editor.prefabName, draft.entities[rootId]?.name ?? '')?.trim();
    if (!name) return;
    const id = asVersion ? existing!.id : randomIds('pf');
    const prefab = extractPrefab(draft, rootId, { id, name, version: 1 });
    if (typeof prefab === 'string') return addUiLog(false, prefab);
    try {
      const version = await session.editor.savePrefab(id, name, prefab.entities);
      // Thumbnail from the live view (best effort: a failure never blocks saving).
      const png = await viewportCapture.current?.(rootId).catch(() => null);
      if (png) await session.editor.savePrefabThumb(id, png).catch(() => undefined);
      if (asVersion) editorStore.getState().apply({ type: 'updateEntity', id: rootId, patch: { prefabRef: { id, version } } });
      addUiLog(true, t.editor.prefabSaved(name, version));
      setPrefabRefresh((n) => n + 1);
    } catch (err) {
      addUiLog(false, err instanceof Error ? err.message : String(err));
    }
  };
  const floorRegions = activeFloor && draft ? Object.values(draft.regions).filter((r) => r.floorId === activeFloor.id) : [];
  const floors = useMemo(() => [...world.floors].sort((a, b) => a.index - b.index), [world.floors]);
  const myCharacter = useMemo(
    () => Object.values(world.entities).find((e) => e.kind === 'character' && e.controlledBy?.includes(viewer.userId)),
    [world.entities, viewer.userId],
  );
  const inventory = myCharacter
    ? Object.values(world.entities).filter((e) => e.parentId === myCharacter.id && e.slot === 'inventory')
    : [];

  const rulesCharacter = selected?.kind === 'character' && (isGm || selected.controlledBy?.includes(viewer.userId)) ? selected : myCharacter;

  // Shell layout (UI-1): side panel, focus mode and tabs, remembered per browser.
  const [prefs, setPrefs] = useState<LayoutPrefs>(() => loadPrefs(window.localStorage));
  useEffect(() => savePrefs(window.localStorage, prefs), [prefs]);
  const sideRef = usePanelRef();
  const focusRef = useRef(prefs.focus);
  const setPanelOpen = (open: boolean) => {
    setPrefs((p) => ({ ...p, panelOpen: open }));
    if (open) sideRef.current?.expand();
    else sideRef.current?.collapse();
  };
  const toggleFocus = () => setPrefs((p) => ({ ...p, focus: !p.focus }));
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Ctrl+K works everywhere, also while typing in a field (it is not a character anyone types).
  useEffect(() => tinykeys(window, { '$mod+KeyK': (e) => (e.preventDefault(), setPaletteOpen((o) => !o)) }), []);
  useEffect(() => {
    focusRef.current = prefs.focus;
    if (prefs.focus) sideRef.current?.collapse();
    else if (prefs.panelOpen) sideRef.current?.expand();
  }, [prefs.focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // Entering the editor shows the properties tab; leaving goes back to the play tabs (each mode remembers its own).

  // Dev-only automation hook for visual/E2E checks (stripped from production builds).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__vttDebug = { select: setSelected, dispatch, setView: patchView, focus: focusOn, editor: editorStore, enterEditor, world };
  });

  const patchView = (patch: Partial<ViewSettings>) => setView((v) => ({ ...v, ...patch }));
  const focusOn = (id: string | undefined) => {
    const target = id ? approxWorldPosition(world.entities, world.floors, id) : undefined;
    if (target) setFocus({ target, nonce: Date.now() });
  };

  /** GM live token (placeToken, UI-1e). Point: floor click (world y) or menu (floor-local); only x/z are used. */
  const placeTokenAt = (spec: { kind: 'character' | 'creature'; name: string; sheetId?: string; pc?: boolean }, floorId: string, point: Vec3) => {
    const entityId = newTokenId(spec.kind);
    dispatch(
      {
        type: 'placeToken',
        entityId,
        kind: spec.kind,
        floorId,
        position: [round(point[0]), 0, round(point[2])],
        name: spec.name,
        ...(spec.sheetId ? { externalCharacterRef: { system: PARATUS_SYSTEM, id: spec.sheetId }, ...(spec.pc ? { controlledBy: [pcUserId(spec.sheetId)] } : {}) } : {}),
      },
      t.table.placed(spec.name),
    );
  };
  const rootId = (id: string) => {
    let e = world.entities[id];
    while (e && e.parentId !== null) e = world.entities[e.parentId];
    return e?.id;
  };
  const measureFrom = (floorId: string, x: number, z: number) => setRuler({ active: true, from: [x, z], floorId });
  const sheetsToPlace = Object.entries(sheets).filter(([sid]) => !Object.values(world.entities).some((e) => e.externalCharacterRef?.system === PARATUS_SYSTEM && e.externalCharacterRef.id === sid));
  const mapMenuItems = (hit: MapHit): { title: string; items: MenuEntry[] } => {
    const [x, , z] = hit.point;
    if (!hit.entityId) {
      const items: MenuEntry[] = [
        { kind: 'item', id: 'add-pc', label: t.table.addHere, icon: <UserPlus size={15} />, onSelect: () => placeTokenAt({ kind: 'character', name: t.table.newCharacter }, hit.floorId, hit.point) },
        { kind: 'item', id: 'add-creature', label: t.table.addCreatureHere, icon: <Ghost size={15} />, onSelect: () => placeTokenAt({ kind: 'creature', name: t.table.newCreature }, hit.floorId, hit.point) },
      ];
      if (sheetsToPlace.length)
        items.push({
          kind: 'sub',
          id: 'sheets',
          label: t.table.addSheetHere,
          icon: <Users size={15} />,
          items: sheetsToPlace.map(([sid, sh]) => ({
            kind: 'item' as const,
            id: `sheet-${sid}`,
            label: sh.nome || sid,
            onSelect: () => placeTokenAt({ kind: 'character', name: (sh.nome || t.table.newCharacter).slice(0, 80), sheetId: sid, pc: sh.tipo === 'pj' }, hit.floorId, hit.point),
          })),
        });
      items.push({ kind: 'sep', id: 's1' }, { kind: 'item', id: 'measure', label: t.table.measure, icon: <Ruler size={15} />, onSelect: () => measureFrom(hit.floorId, x, z) });
      return { title: t.table.mapMenu, items };
    }
    const id = rootId(hit.entityId);
    const e = id ? world.entities[id] : undefined;
    if (!e || !id) return { title: t.table.mapMenu, items: [] };
    const hidden = !!e.gm?.hidden;
    const items: MenuEntry[] = [
      { kind: 'item', id: 'focus', label: t.table.focus, icon: <Crosshair size={15} />, onSelect: () => (setSelected(id), focusOn(id)) },
      {
        kind: 'item',
        id: 'vis',
        label: hidden ? t.table.reveal : t.table.hide,
        icon: hidden ? <Eye size={15} /> : <EyeOff size={15} />,
        onSelect: () => dispatch({ type: 'setHidden', entityId: id, hidden: !hidden }, hidden ? t.table.revealed(e.name) : t.table.hidden(e.name)),
      },
      { kind: 'item', id: 'measure', label: t.table.measure, icon: <Ruler size={15} />, onSelect: () => measureFrom(e.floorId, e.transform.position[0], e.transform.position[2]) },
    ];
    if (e.kind === 'character')
      items.push(
        { kind: 'sep', id: 's1' },
        confirmRemove === id
          ? { kind: 'item', id: 'remove-ok', label: t.table.confirmRemove(e.name), danger: true, icon: <Trash size={15} />, onSelect: () => (setConfirmRemove(null), dispatch({ type: 'removeToken', entityId: id }, t.table.removed(e.name))) }
          : { kind: 'item', id: 'remove', label: `${t.table.remove}…`, danger: true, keepOpen: true, icon: <Trash size={15} />, onSelect: () => setConfirmRemove(id) },
      );
    return { title: e.name, items };
  };
  const openMapMenu = useCallback((hit: MapHit, at: { x: number; y: number }) => {
    setConfirmRemove(null);
    setMapMenu({ ...at, hit });
  }, []);

  const onFloorClick = useCallback(
    (floorEntity: ProjectedEntity, point: Vec3) => {
      if (editing) {
        const target = selected && draft?.entities[selected.id];
        const floor = world.floors.find((f) => f.id === floorEntity.floorId);
        if (target && target.parentId === null && !target.structure && floor) {
          const position: Vec3 = snapOn ? [snap(point[0], GRID_STEP_M), 0, snap(point[2], GRID_STEP_M)] : [round(point[0]), 0, round(point[2])];
          const r = editorStore.getState().apply({
            type: 'updateEntity',
            id: target.id,
            patch: { floorId: floor.id, transform: { ...target.transform, position }, ...regionPatch(floor.id, position[0], position[2]) },
          });
          if (!r.ok) addUiLog(false, r.message);
          return;
        }
        setSelected(null);
        return;
      }
      if (livePlace && isGm) {
        placeTokenAt(livePlace, floorEntity.floorId, point);
        setLivePlace(null);
        return;
      }
      if (ruler.active) {
        const p: [number, number] = [point[0], point[2]];
        setRuler((r) => (!r.from || r.to || r.floorId !== floorEntity.floorId ? { active: true, from: p, floorId: floorEntity.floorId } : { ...r, to: p }));
        return;
      }
      if (selected?.kind === 'character' && (isGm || selected.controlledBy?.includes(viewer.userId))) {
        const floor = world.floors.find((f) => f.id === selected.floorId);
        const pos: Vec3 = [round(point[0]), 0, round(point[2])];
        if (floor && Math.abs(point[1] - floor.elevation) < 0.5) {
          dispatch({ type: 'move', entityId: selected.id, position: pos }, `${selected.name} se moveu.`);
          return;
        }
      }
      setSelected(null);
    },
    [selected, isGm, viewer.userId, world.floors, dispatch, editing, draft, addUiLog, snapOn, ruler.active, livePlace],
  );

  /** Ruler on: clicking a character or object measures from/to where it stands (instead of selecting it). */
  const rulerAtEntity = (id: string | null) => {
    const e = id ? world.entities[id] : undefined;
    const pos = id ? approxWorldPosition(world.entities, world.floors, id) : undefined;
    if (!e || !pos) return;
    const p: [number, number] = [pos[0], pos[2]];
    setRuler((r) => (!r.from || r.to || r.floorId !== e.floorId ? { active: true, from: p, floorId: e.floorId } : { ...r, to: p }));
  };

  useEffect(() => {
    const guard = (fn: () => void) => (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.target instanceof Element && e.target.closest('.outliner')) return; // the tree handles its own keys
      e.preventDefault();
      fn();
    };
    const editorOnly = (fn: () => void) => guard(() => editing && fn());
    return tinykeys(window, {
      t: guard(() => patchView({ preset: 'top' })),
      i: guard(() => patchView({ preset: 'iso' })),
      p: guard(() => patchView({ preset: 'perspective' })),
      r: guard(() => setView((v) => ({ ...v, showRoof: !v.showRoof }))),
      w: guard(() => setView((v) => ({ ...v, wallMode: WALL_CYCLE[(WALL_CYCLE.indexOf(v.wallMode) + 1) % WALL_CYCLE.length]! }))),
      PageUp: guard(() => setView((v) => ({ ...v, floorIndex: Math.min(v.floorIndex + 1, floors.length - 1) }))),
      PageDown: guard(() => setView((v) => ({ ...v, floorIndex: Math.max(v.floorIndex - 1, 0) }))),
      Escape: guard(() => (livePlace ? setLivePlace(null) : pending ? setPending(null) : tool === 'place' ? chooseTool('translate') : (setSelected(null), setExtra([])))),
      f: guard(() => focusOn(selectedRaw ?? undefined)),
      '\\': guard(toggleFocus),
      g: editorOnly(() => chooseTool('translate')),
      e: editorOnly(() => chooseTool('rotate')),
      '1': editorOnly(() => chooseTool('wall')),
      '2': editorOnly(() => chooseTool('room')),
      '3': editorOnly(() => chooseTool('door')),
      '4': editorOnly(() => chooseTool('window')),
      '5': editorOnly(() => chooseTool('stairs')),
      '6': editorOnly(() => chooseTool('light')),
      '7': editorOnly(() => chooseTool('character')),
      '8': editorOnly(() => chooseTool('creature')),
      '9': editorOnly(() => chooseTool('terrain')),
      '$mod+KeyZ': editorOnly(undo),
      '$mod+Shift+KeyZ': editorOnly(redo),
      '$mod+KeyY': editorOnly(redo),
      '$mod+KeyD': editorOnly(() => {
        if (!selectedRaw) return;
        if (extraRoots.length === 0) return duplicateEntity(selectedRaw, addUiLog, setSelected);
        const ids = selectionIds.map((id) => [id, newEntityId(id)] as const);
        const r = editorStore.getState().apply({ type: 'batch', ops: ids.map(([id, newId]) => ({ type: 'duplicateEntity' as const, id, newId })) });
        if (!r.ok) return addUiLog(false, r.message);
        setSelected(ids[0]![1]);
        setExtra(ids.slice(1).map(([, n]) => n));
      }),
      Delete: editorOnly(() => {
        if (!selectedRaw) return;
        if (extraRoots.length === 0) return removeEntity(selectedRaw, addUiLog, setSelected);
        const r = editorStore.getState().apply(groupRemoveOp(selectionIds));
        if (!r.ok) return addUiLog(false, r.message);
        setSelected(null);
        setExtra([]);
      }),
    });
  });

  const tabContent = (
    <>
      {isGm && editing && !draft && <p className="hint">{t.editor.loading}</p>}
    </>
  );
  const selectionTab = (
    <section>
      {editing && extraRoots.length > 0 && <p className="hint" role="status">{t.editor.multi(extraRoots.length)}</p>}
      {editing && selected && draft?.entities[selected.id] ? (
        <EntityInspector entity={draft.entities[selected.id]!} onLog={addUiLog} onSelect={setSelected} onSavePrefab={(id) => void savePrefab(id)} />
      ) : selected ? (
        <>
          <SelectionPanel entity={selected} isGm={isGm} myCharacterId={myCharacter?.id} dispatch={dispatch} />
          <button className="focus-btn" onClick={() => focusOn(selected.id)}>
            <Crosshair size={16} aria-hidden />
            {t.focus}
          </button>
        </>
      ) : (
        <div className="empty">
          <MousePointer2 size={28} aria-hidden />
          <strong>{t.ui.emptySelection}</strong>
          <p className="hint">{t.nothingSelected}</p>
        </div>
      )}
    </section>
  );
  const logTab = (
    <>
      <LogPanel log={log} />
      {import.meta.env.DEV && <StatsSection payloadBytes={session.payloadBytes} />}
    </>
  );
  const tabs: PanelTab[] = editing
    ? [
        { id: 'props', label: t.ui.tabs.props, icon: <SlidersHorizontal size={15} />, content: selectionTab },
        {
          id: 'scene',
          label: t.ui.tabs.scene,
          icon: <ListTree size={15} />,
          content: draft ? (
            <>
              <section>
                <h2>{t.ui.floorsSection}</h2>
                <div className="btn-row">
                  <button
                    onClick={() => {
                      const { op, floorIndex } = addFloorOp(draft);
                      const r = editorStore.getState().apply(op);
                      addUiLog(r.ok, r.ok && op.type === 'addFloor' ? t.editor.floorAdded(op.floor.name) : r.ok ? '' : r.message);
                      if (r.ok) patchView({ floorIndex });
                    }}
                  >
                    {t.editor.addFloor}
                  </button>
                  {floors.length > 1 && (
                    <button
                      className="danger"
                      onClick={() => {
                        const top = floors[floors.length - 1]!;
                        if (!confirm(t.editor.removeFloorConfirm(top.name))) return;
                        const r = editorStore.getState().apply({ type: 'removeFloor', id: top.id });
                        if (!r.ok) return addUiLog(false, r.message);
                        setSelected(null);
                        patchView({ floorIndex: Math.min(view.floorIndex, top.index - 1) });
                      }}
                    >
                      {t.editor.removeFloor}
                    </button>
                  )}
                </div>
                {activeFloor && (
                  <NumberField
                    key={activeFloor.id}
                    label={t.editor.floorHeight(activeFloor.name)}
                    value={activeFloor.height}
                    onCommit={(height) => {
                      const r = editorStore.getState().apply({ type: 'updateFloor', id: activeFloor.id, patch: { height } });
                      if (!r.ok) addUiLog(false, r.message);
                    }}
                  />
                )}
              </section>
              <Suspense fallback={null}>
                <SceneOutliner draft={draft} selectedId={selectedRaw} onSelect={selectEntity} onLog={addUiLog} />
              </Suspense>
              <section>
                <LayerToggles hidden={hiddenLayers} onChange={setHiddenLayers} />
              </section>
              <EditorSceneSettings snapOn={snapOn} onSnap={setSnapOn} backend={session.editor} onLog={addUiLog} />
            </>
          ) : (
            tabContent
          ),
        },
        {
          id: 'library',
          label: t.ui.tabs.library,
          icon: <Library size={15} />,
          content: draft ? (
            <>
              <PrefabPanel
                backend={session.editor}
                refreshKey={prefabRefresh}
                placingId={tool === 'place' ? (placing?.id ?? null) : null}
                onPlace={(p) => {
                  setPlacing(p);
                  setTool('place');
                  setPending(null);
                }}
                onLog={addUiLog}
                draft={draft}
                onUpdateInstances={(prefab) => {
                  const cur = editorStore.getState().draft;
                  if (!cur) return;
                  const { state, updated } = updatePrefabInstances(cur, prefab);
                  if (updated.length === 0) return;
                  const r = editorStore.getState().apply({ type: 'replaceWorld', state });
                  addUiLog(r.ok, r.ok ? t.editor.prefabInstancesUpdated(prefab.name, updated.length, prefab.version) : r.message);
                }}
              />
              <AssetPanel
                backend={session.editor}
                onLog={addUiLog}
                onPrefabSaved={() => setPrefabRefresh((n) => n + 1)}
                onPlace={(p) => {
                  setPlacing(p);
                  setTool('place');
                  setPending(null);
                }}
              />
            </>
          ) : (
            tabContent
          ),
        },
        { id: 'log', label: t.ui.tabs.log, icon: <ScrollText size={15} />, content: logTab },
      ]
    : [
        { id: 'selection', label: t.ui.tabs.selection, icon: <MousePointer2 size={15} />, content: selectionTab },
        { id: 'rules', label: t.ui.tabs.rules, icon: <Swords size={15} />, content: <MapRulesPanel world={world} viewer={viewer} character={rulesCharacter} ruler={ruler} onOverlay={setRulesOverlay} /> },
        ...(isGm
          ? [
              {
                id: 'table',
                label: t.ui.tabs.table,
                icon: <Users size={15} />,
                content: (
                  <TablePanel
                    world={world}
                    presence={session.presence}
                    dispatch={dispatch}
                    placing={livePlace?.sheetId ? null : (livePlace?.kind ?? null)}
                    onPlace={(kind) => setLivePlace((p) => (p?.kind === kind && !p.sheetId ? null : { kind, name: kind === 'creature' ? t.table.newCreature : t.table.newCharacter }))}
                    onFocus={(id) => goToEntity(id)}
                  />
                ),
              },
            ]
          : []),
        ...(myCharacter
          ? [{ id: 'character', label: t.ui.tabs.character, icon: <Backpack size={15} />, count: inventory.length, content: <InventoryPanel character={myCharacter} items={inventory} onSelect={setSelected} /> }]
          : []),
        { id: 'log', label: t.ui.tabs.log, icon: <ScrollText size={15} />, content: logTab },
      ];
  const tabKey = editing ? 'editTab' : 'playTab';
  const goToEntity = (id: string) => {
    const e = world.entities[id];
    const f = e && world.floors.find((x) => x.id === e.floorId);
    if (f) patchView({ floorIndex: f.index });
    setSelected(id);
    focusOn(id);
  };
  const paletteActions = paletteOpen
    ? buildActions({
        isGm,
        editing: editing && !!draft,
        floors,
        view,
        tabs: tabs.map(({ id, label }) => ({ id, label })),
        panelOpen: prefs.panelOpen,
        focusMode: prefs.focus,
        glass: prefs.glass,
        rulerOn: ruler.active,
        hasSelection: !!selectedRaw,
        characters: Object.values(world.entities)
          .filter((e) => e.kind === 'character' && e.parentId === null)
          .map((e) => ({ id: e.id, name: e.name, hidden: !!e.gm?.hidden }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
        regions: isGm
          ? Object.values(world.regions).map((r) => ({ id: r.id, name: r.name, revealed: r.revealedTo === 'all' ? ('all' as const) : r.revealedTo?.length ? ('some' as const) : ('none' as const) }))
          : [],
        editorTools: [...TRANSFORM_TOOLS, ...BUILD_TOOLS].map((tool) => ({ tool, label: t.editor.tools[tool] })),
        do: {
          view: patchView,
          tab: (id) => {
            setPrefs((p) => ({ ...p, [tabKey]: id }));
            setPanelOpen(true);
          },
          panel: setPanelOpen,
          toggleFocusMode: toggleFocus,
          glass: (glass) => setPrefs((p) => ({ ...p, glass })),
          toggleRuler: () => setRuler((r) => (r.active ? { active: false } : { active: true })),
          focusSelection: () => focusOn(selectedRaw ?? undefined),
          goTo: goToEntity,
          enterEditor: () => void enterEditor(),
          place: (kind) => setLivePlace({ kind, name: kind === 'creature' ? t.table.newCreature : t.table.newCharacter }),
          tool: chooseTool,
          undo,
          redo,
          revealRegion: (regionId, to) => {
            const r = world.regions[regionId];
            if (r) dispatch({ type: 'setRegionRevealed', regionId, revealedTo: to === 'all' ? 'all' : [] }, to === 'all' ? `${r.name} revelada.` : `${r.name} ocultada.`);
          },
        },
      })
    : [];
  const activeTab = pickTab(prefs[tabKey], tabs.map((x) => x.id));
  const combat = !editing ? combatStatus(liveWorld, rulesCharacter, DEFAULT_DESLOCAMENTO_M) : null;
  const rulerText_ = ruler.active ? (ruler.from && ruler.to ? rulerText(ruler.from, ruler.to) : t.ui.rulerHint) : null;
  const showToolOptions = editing ? (tool === 'place' && placing) || (BUILD_TOOLS as EditorTool[]).includes(tool) : !!rulerText_ || !!livePlace;

  return (
    <Tooltip.Provider delayDuration={350} skipDelayDuration={150}>
      <div className={`app ${prefs.focus ? 'focus' : ''} ${prefs.glass ? '' : 'no-glass'}`}>
        <Group className="app-split" orientation="horizontal">
          <Panel id="stage" minSize="40%">
            <div className="stage">
              <main className="viewport" aria-label="Visualização 3D da cena">
                <WorldViewport
                  world={shownWorld}
                  view={view}
                  selectedId={selected?.id ?? null}
                  onSelect={!editing && ruler.active ? rulerAtEntity : selectEntity}
                  extraSelected={extraSet}
                  onFloorClick={onFloorClick}
                  onMapContextMenu={isGm && !editing ? openMapMenu : undefined}
                  gizmo={gizmo}
                  onStructureClick={editing ? (isBuildTool ? onStructureClick : (entity) => selectEntity(entity.id)) : onPlayStructureClick}
                  buildPlane={editing && draft && isBuildTool ? { onClick: onBuildPoint } : null}
                  markers={pending ? [pending] : []}
                  rulesOverlay={editing ? null : rulesOverlay}
                  onStats={import.meta.env.DEV ? publishFrameStats : undefined}
                  focus={focus}
                />
              </main>

              <header className="topbar glass">
                <div className="brand">
                  <MapIcon size={18} aria-hidden />
                  <span>{t.appTitle}</span>
                </div>
                {(LOCAL_MODE || import.meta.env.DEV) && <span className="badge">{session.mode === 'local' ? t.localBadge : t.networkBadge}</span>}
                {session.scenes && (
                  <label className="viewer-select">
                    <span>{t.ui.scene}</span>
                    <select value={session.sceneId ?? ''} onChange={(e) => session.selectScene?.(e.target.value)}>
                      {session.scenes.map((s) => (
                        <option key={s.sceneId} value={s.sceneId}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {session.createScene && !editing && (
                  <IconButton
                    label={t.ui.newScene}
                    side="bottom"
                    icon={<Plus size={18} />}
                    onClick={() => {
                      const name = prompt(t.ui.newScenePrompt)?.trim();
                      if (name) session.createScene!(name).catch((err: unknown) => alert(err instanceof Error ? err.message : String(err)));
                    }}
                  />
                )}
                {isGm && editing && draft && <EditorBar backend={session.editor} onLog={addUiLog} onExit={() => { if (draft) clearDraft(localStorage, draftKey(draft.id, viewer.userId)); setEditing(false); }} />}
                {isGm && editing && !draft && <span className="hint">{t.editor.loading}</span>}
                <span className="spacer" />
                <button type="button" className="search-btn ghost" onClick={() => setPaletteOpen(true)} aria-label={t.palette.open}>
                  <Search size={16} aria-hidden />
                  <span>{t.palette.open}</span>
                  <kbd aria-hidden>Ctrl K</kbd>
                </button>
                {import.meta.env.DEV && (
                  <span className="mono dev-chip" title={t.debug}>
                    revisão {world.revision} · {Object.keys(world.entities).length} entidades · {Object.keys(world.regions).length} regiões · {(session.payloadBytes / 1024).toFixed(1)} KB
                  </span>
                )}
                <span className={`conn conn-${session.status}`} role="status" title={session.statusDetail}>
                  {t.status[session.status]}
                </span>
                {session.presence.length > 0 && (
                  <Tip label={t.ui.playersOnline(session.presence.map((p) => p.name))} side="bottom">
                    <span className="presence" aria-label={t.ui.playersOnline(session.presence.map((p) => p.name))} tabIndex={0}>
                      {session.presence.slice(0, 5).map((p) => (
                        <span key={p.userId} className="avatar" aria-hidden>
                          {initials(p.name)}
                        </span>
                      ))}
                    </span>
                  </Tip>
                )}
                <label className="viewer-select" hidden={!!session.scenes}>
                  <span>{t.viewer}</span>
                  <select value={viewer.userId} onChange={(e) => session.selectUser(e.target.value)}>
                    {session.userOptions.map((o) => (
                      <option key={o.userId} value={o.userId}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                {session.reset && <button onClick={session.reset}>{t.reset}</button>}
              </header>

              <ToolRail
                editing={editing && !!draft}
                isGm={isGm}
                tool={tool}
                onTool={chooseTool}
                ruler={ruler.active}
                onRuler={() => setRuler((r) => (r.active ? { active: false } : { active: true }))}
                onFocusSelection={() => focusOn(selectedRaw ?? undefined)}
                canFocusSelection={!!selectedRaw}
                onEnterEditor={() => void enterEditor()}
                focusMode={prefs.focus}
                onFocusMode={toggleFocus}
              />

              {showToolOptions && (
                <div className="tool-options glass" role="note">
                  {editing ? (
                    tool === 'place' && placing ? (
                      <p className="hint">{t.editor.placeHint(placing.name)}</p>
                    ) : (
                      <EditorToolOptions
                        tool={tool}
                        wallExterior={wallExterior}
                        onWallExterior={setWallExterior}
                        roomRegion={roomRegion}
                        onRoomRegion={setRoomRegion}
                        floorRegions={floorRegions}
                      />
                    )
                  ) : livePlace ? (
                    <p className="hint" aria-live="polite">{t.table.placingHint(livePlace.name)}</p>
                  ) : (
                    <>
                      <strong>{t.ui.ruler}</strong>
                      <p className="hint" aria-live="polite">{rulerText_}</p>
                    </>
                  )}
                </div>
              )}

              {combat && (
                <div className={`combat-banner glass ${combat.myTurn ? 'my-turn' : ''}`} aria-live="polite">
                  <Swords size={16} aria-hidden />
                  {combat.text}
                </div>
              )}

              <ViewDock floors={floors} view={view} onView={patchView} glass={prefs.glass} onGlass={(glass) => setPrefs((p) => ({ ...p, glass }))} />
              <Toasts log={log} />
              <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} actions={paletteActions} />
              {mapMenu && (() => {
                const m = mapMenuItems(mapMenu.hit);
                return <MapContextMenu at={mapMenu} title={m.title} items={m.items} onClose={() => setMapMenu(null)} />;
              })()}
              {!prefs.panelOpen && !prefs.focus && (
                <div className="panel-open-btn glass">
                  <IconButton label={t.ui.showPanel} side="left" icon={<PanelRightOpen size={18} />} onClick={() => setPanelOpen(true)} />
                </div>
              )}
              {import.meta.env.DEV && (
                <OverlayStats />
              )}
            </div>
          </Panel>
          <Separator className="side-separator" />
          <Panel
            id="side"
            panelRef={sideRef}
            collapsible
            collapsedSize={0}
            defaultSize={prefs.panelOpen && !prefs.focus ? 360 : 0}
            minSize={300}
            maxSize={620}
            onResize={(size) => {
              const open = size.inPixels > 0;
              if (!focusRef.current) setPrefs((p) => (p.panelOpen === open ? p : { ...p, panelOpen: open }));
            }}
          >
            <aside className="sidepanel" hidden={!prefs.panelOpen || prefs.focus}>
              <SidePanel tabs={tabs} value={activeTab} onValue={(id) => setPrefs((p) => ({ ...p, [tabKey]: id }))} onCollapse={() => setPanelOpen(false)} />
            </aside>
          </Panel>
        </Group>
      </div>
    </Tooltip.Provider>
  );
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Dev-only FPS readouts: subscribe to the frame-stats store so only they re-render. */
function OverlayStats() {
  const stats = useFrameStats();
  return (
    <div className="overlay-stats" aria-live="off">
      {stats ? `${stats.fps} FPS · ${stats.frameMs} ms` : '—'}
    </div>
  );
}

function StatsSection({ payloadBytes }: { payloadBytes: number }) {
  const stats = useFrameStats();
  if (!stats) return null;
  return (
    <section>
      <h2>{t.ui.stats}</h2>
      <p className="hint">
        {stats.fps} FPS · {stats.frameMs} ms · {(payloadBytes / 1024).toFixed(1)} KB
      </p>
    </section>
  );
}
