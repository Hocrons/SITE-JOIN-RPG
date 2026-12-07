import { MapRuleFields } from './MapRuleFields';
import { useEffect, useRef, useState } from 'react';
import { assignRoomRegionOps, closeOpeningOps, remapAssetVersions, worldToManifest, type EditOp, type Entity, type EntityPatch, type LightingPreset, type LightSource, type Vec3 } from '@vtt/world-core';
import { parseSceneManifest } from '@vtt/protocol';
import type { EditorBackend } from '../session/types';
import { t } from '../ui/strings';
import { NEW_REGION, type BuildTool } from './build-tools';
import { groupSceneFolder } from './scene-folder';
import type { EditorTool } from './actions';
import { editorStore, redo, undo, useEditor, useEditorHistory } from './editor-store';
import { duplicateEntity, removeEntity } from './actions';
import { IconButton } from '../ui/kit/IconButton';
import { Download, FileUp, FolderOpen, LogOut, Redo2, Undo2, Upload } from 'lucide-react';

const RAD = Math.PI / 180;
const round2 = (n: number) => Math.round(n * 100) / 100;


export const TRANSFORM_TOOLS = ['translate', 'rotate'] as const;
export const BUILD_TOOLS: BuildTool[] = ['wall', 'room', 'door', 'window', 'stairs', 'light', 'character', 'creature', 'terrain'];

/**
 * Publish, export and import of the draft (docs/specs/EDITOR.md). Shared by the editor bar (publish) and the scene
 * tab (files); each user keeps its own busy/progress state.
 */
function useEditorFile(backend: EditorBackend, onLog: (ok: boolean, text: string) => void) {
  const baseRevision = useEditor((s) => s.baseRevision);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const publish = async () => {
    const draft = editorStore.getState().draft;
    if (!draft) return;
    setBusy(true);
    try {
      const manifest = worldToManifest(draft);
      let result = await backend.publish(manifest, baseRevision, false);
      if (!result.ok && result.conflict && confirm(t.editor.conflict)) result = await backend.publish(manifest, baseRevision, true);
      if (result.ok) {
        editorStore.getState().markPublished(result.revision);
        onLog(true, t.editor.published(result.revision));
      } else {
        onLog(false, [result.message, ...(result.issues ?? []).slice(0, 3).map((i) => `${i.path}: ${i.message}`)].join(' · '));
      }
    } catch (err) {
      onLog(false, err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const exportJson = () => {
    const draft = editorStore.getState().draft;
    if (!draft || !confirm(t.editor.exportWarning)) return;
    const blob = new Blob([JSON.stringify(worldToManifest(draft), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${draft.id}.scene.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file: File) => {
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      onLog(false, `${t.editor.importInvalid}: JSON malformado.`);
      return;
    }
    const parsed = parseSceneManifest(json);
    if (!parsed.ok) {
      onLog(false, `${t.editor.importInvalid}: ${parsed.issues.slice(0, 3).map((i) => `${i.path} ${i.message}`).join(' · ')}`);
      return;
    }
    const result = editorStore.getState().apply({ type: 'replaceWorld', state: parsed.state });
    onLog(result.ok, result.ok ? `Importado: ${file.name}` : result.message);
  };

  /** Uploads every model of the folder, then imports its scene pointed at the versions the server returned. */
  const importFolder = async (list: File[]) => {
    const files = list.map((file) => ({ path: file.webkitRelativePath || file.name, file, size: file.size }));
    const folder = groupSceneFolder(files);
    if (!folder.scene && (!folder.assets.length || folder.problems.length)) {
      onLog(false, `${t.editor.importInvalid}: ${folder.problems.join(' · ') || 'a pasta não tem cena (.scene.json) nem modelos (assets/<id>/asset.json + model.glb).'}`);
      return;
    }
    let parsed: ReturnType<typeof parseSceneManifest> | null = null;
    if (folder.scene) {
      try {
        parsed = parseSceneManifest(JSON.parse(await folder.scene.file.text()));
      } catch {
        onLog(false, `${t.editor.importInvalid}: ${folder.scene.path} não é JSON.`);
        return;
      }
    }
    if (parsed && !parsed.ok) {
      onLog(false, `${t.editor.importInvalid}: ${parsed.issues.slice(0, 3).map((i) => `${i.path} ${i.message}`).join(' · ')}`);
      return;
    }
    setBusy(true);
    const versions: Record<string, number> = {};
    const failed: string[] = [...folder.problems];
    let sent = 0;
    try {
      for (const [i, a] of folder.assets.entries()) {
        setProgress(`Enviando modelos 3D: ${i + 1} de ${folder.assets.length}…`);
        const r = await backend.uploadAsset(await a.manifest.text(), a.model, false, a.thumb ?? null);
        if (r.ok && r.id && r.version) {
          versions[r.id] = r.version;
          sent++;
        }
        else failed.push(`${a.dir}: ${r.ok ? 'sem versão' : [r.message, ...r.errors.slice(0, 2)].join(' — ')}`);
      }
      // models already in the library (not in this folder) keep their latest version
      for (const s of await backend.listAssets().catch(() => [])) if (versions[s.id] === undefined) versions[s.id] = s.version;
    } catch (err) {
      failed.push(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setProgress('');
    }
    if (!parsed || !folder.scene) {
      // models only: they go to the library (Assets 3D); the open scene is untouched
      onLog(sent > 0, `${sent} de ${folder.assets.length} modelos 3D enviados para a biblioteca (Assets 3D). A cena aberta não mudou.`);
      for (const f of failed) onLog(false, `Modelo com problema: ${f}`);
      return;
    }
    const { state, unknown } = remapAssetVersions(parsed.state, versions);
    const result = editorStore.getState().apply({ type: 'replaceWorld', state });
    if (!result.ok) {
      onLog(false, result.message);
      return;
    }
    onLog(true, `Pasta importada: ${folder.scene.path.split('/').pop()} · ${sent} de ${folder.assets.length} modelos 3D enviados. Confira e clique em Publicar.`);
    for (const f of failed) onLog(false, `Modelo com problema: ${f}`);
    if (unknown.length) onLog(false, `A cena usa modelos que não estão na pasta nem na biblioteca: ${unknown.join(', ')} (aparecem como caixa).`);
  };

  return { busy, progress, publish, exportJson, importJson, importFolder };
}

/** Editor status and main actions, in the top bar (undo, redo, publish, exit). */
export function EditorBar({ backend, onLog, onExit }: { backend: EditorBackend; onLog(ok: boolean, text: string): void; onExit(): void }) {
  const baseRevision = useEditor((s) => s.baseRevision);
  const dirty = useEditor((s) => s.dirty);
  const { canUndo, canRedo } = useEditorHistory();
  const { busy, publish } = useEditorFile(backend, onLog);
  const exit = () => {
    if (editorStore.getState().dirty && !confirm(t.editor.exitDirty)) return;
    editorStore.getState().end();
    onExit();
  };
  return (
    <div className="editor-toolbar" role="group" aria-label={t.editor.title}>
      <span className="hint" role="status" title={t.editor.draftInfo(baseRevision, dirty)}>
        {dirty && <span className="dirty-dot" aria-hidden />}
        {dirty ? t.ui.unpublished : t.ui.noChanges}
        <span className="sr-only">{t.editor.draftInfo(baseRevision, dirty)}</span>
      </span>
      <IconButton label={t.editor.undo} icon={<Undo2 size={18} />} onClick={undo} disabled={!canUndo} side="bottom" />
      <IconButton label={t.editor.redo} icon={<Redo2 size={18} />} onClick={redo} disabled={!canRedo} side="bottom" />
      <button className="primary" onClick={publish} disabled={busy || !dirty}>
        <Upload size={16} aria-hidden />
        {busy ? t.editor.publishing : t.editor.publish}
      </button>
      <button onClick={exit}>
        <LogOut size={16} aria-hidden />
        {t.editor.exit}
      </button>
    </div>
  );
}

/** Contextual options of the active build tool (floating next to the tool rail). */
export function EditorToolOptions(props: {
  tool: EditorTool;
  wallExterior: boolean;
  onWallExterior(on: boolean): void;
  roomRegion: string;
  onRoomRegion(id: string): void;
  floorRegions: Array<{ id: string; name: string }>;
}) {
  const { tool } = props;
  if (!(BUILD_TOOLS as EditorTool[]).includes(tool)) return null;
  return (
    <>
      <strong>{t.editor.tools[tool as BuildTool]}</strong>
      <p className="hint">{t.editor.buildHints[tool as BuildTool]}</p>
      {tool === 'wall' && (
        <label className="check">
          <input type="checkbox" checked={props.wallExterior} onChange={(e) => props.onWallExterior(e.target.checked)} /> {t.editor.wallExterior}
        </label>
      )}
      {tool === 'room' && (
        <label className="text-field">
          {t.editor.roomRegion}
          <select value={props.roomRegion} onChange={(e) => props.onRoomRegion(e.target.value)}>
            <option value={NEW_REGION}>{t.editor.newRegion}</option>
            {props.floorRegions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

/** Scene-wide settings and files (scene tab): lighting, grid snap, export/import JSON, scene folder. */
export function EditorSceneSettings({ snapOn, onSnap, backend, onLog }: { snapOn: boolean; onSnap(on: boolean): void; backend: EditorBackend; onLog(ok: boolean, text: string): void }) {
  const lighting = useEditor((s) => s.draft?.settings.lighting ?? 'outdoor');
  const { busy, progress, exportJson, importJson, importFolder } = useEditorFile(backend, onLog);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <section>
        <h2>{t.ui.sceneSettings}</h2>
        <label className="text-field">
          {t.editor.sceneLighting}
          <select
            value={lighting}
            onChange={(e) => {
              const r = editorStore.getState().apply({ type: 'updateSettings', patch: { lighting: e.target.value as LightingPreset } });
              if (!r.ok) onLog(false, r.message);
            }}
          >
            {(['outdoor', 'indoor', 'night'] as const).map((k) => (
              <option key={k} value={k}>
                {t.editor.lightingPresets[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={snapOn} onChange={(e) => onSnap(e.target.checked)} /> {t.editor.snap}
        </label>
      </section>
      <section>
        <h2>{t.ui.files}</h2>
        <div className="btn-row">
          <button onClick={() => folderRef.current?.click()} disabled={busy} title={t.editor.importFolderHint}>
            <FolderOpen size={16} aria-hidden />
            {t.editor.importFolder}
          </button>
          <button onClick={exportJson}>
            <Download size={16} aria-hidden />
            {t.editor.export}
          </button>
          <button onClick={() => fileRef.current?.click()}>
            <FileUp size={16} aria-hidden />
            {t.editor.import}
          </button>
          <input
            ref={(el) => {
              folderRef.current = el;
              el?.setAttribute('webkitdirectory', '');
            }}
            type="file"
            multiple
            hidden
            aria-label={t.editor.importFolder}
            onChange={(e) => {
              const list = e.target.files ? [...e.target.files] : [];
              e.target.value = '';
              if (list.length) void importFolder(list);
            }}
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label={t.editor.import}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importJson(f);
            }}
          />
        </div>
        {progress && (
          <p className="hint" role="status">
            {progress}
          </p>
        )}
        <p className="hint">{t.editor.hint}</p>
      </section>
    </>
  );
}

export function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit(v: number): void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text.replace(',', '.'));
    if (Number.isFinite(n) && n !== value) onCommit(n);
    else setText(String(value));
  };
  return (
    <label className="num-field">
      {label}
      <input
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
    </label>
  );
}

interface InspectorProps {
  entity: Entity;
  onSavePrefab?: (id: string) => void;
  onLog(ok: boolean, text: string): void;
  onSelect(id: string | null): void;
}

export function EntityInspector({ entity, onLog, onSelect, onSavePrefab }: InspectorProps) {
  const apply = (patch: EntityPatch) => {
    const r = editorStore.getState().apply({ type: 'updateEntity', id: entity.id, patch });
    if (!r.ok) onLog(false, r.message);
  };
  const setPos = (axis: 0 | 1 | 2, v: number) => {
    const position = [...entity.transform.position] as Vec3;
    position[axis] = v;
    apply({ transform: { ...entity.transform, position } });
  };
  const [rx, ry, rz] = entity.transform.rotation;
  const isRoot = entity.parentId === null;
  const [nameText, setNameText] = useState(entity.name);
  useEffect(() => setNameText(entity.name), [entity.name]);

  return (
    <section className="inspector">
      <h2>{t.editor.inspector}</h2>
      <p className="mono">{entity.id}</p>
      <label className="text-field">
        {t.editor.name}
        <input
          value={nameText}
          maxLength={200}
          onChange={(e) => setNameText(e.target.value)}
          onBlur={() => nameText !== entity.name && apply({ name: nameText })}
          onKeyDown={(e) => e.key === 'Enter' && nameText !== entity.name && apply({ name: nameText })}
        />
      </label>
      <fieldset disabled={!isRoot}>
        <legend>{t.editor.position}</legend>
        <div className="num-row">
          {(['X', 'Y', 'Z'] as const).map((label, i) => (
            <NumberField key={label} label={label} value={round2(entity.transform.position[i]!)} onCommit={(v) => setPos(i as 0 | 1 | 2, v)} />
          ))}
        </div>
        <NumberField
          label={t.editor.rotationY}
          value={Math.round(ry / RAD)}
          onCommit={(deg) => apply({ transform: { ...entity.transform, rotation: [rx, deg * RAD, rz] } })}
        />
      </fieldset>
      {!isRoot && <p className="hint">{t.editor.rootOnly}</p>}
      {isRoot && <RegionField entity={entity} onLog={onLog} />}
      {entity.structure?.opening && (
        <button
          onClick={() => {
            const state = editorStore.getState().draft;
            const ops = state ? closeOpeningOps(state, entity.id) : 'Sem rascunho.';
            if (typeof ops === 'string') return onLog(false, ops);
            const r = editorStore.getState().apply({ type: 'batch', ops });
            onLog(r.ok, r.ok ? t.editor.openingClosed : r.message);
            if (r.ok && !editorStore.getState().draft?.entities[entity.id]) onSelect(null);
          }}
        >
          {t.editor.closeOpening}
        </button>
      )}
      <MapRuleFields entity={entity} apply={apply} />
      {entity.components.light && <LightFields light={entity.components.light} switchable={entity.components.switchable} apply={apply} components={entity.components} />}
      {isRoot && !entity.structure && !entity.components.light && (
        <button onClick={() => apply({ components: { ...entity.components, light: { color: '#ffb36b', intensity: 4, range: 5, height: 1 }, switchable: { on: true } } })}>
          {t.editor.addLight}
        </button>
      )}
      {!entity.structure && (
        <label className="check">
          <input type="checkbox" checked={entity.gm.hidden} onChange={(e) => apply({ gm: { ...entity.gm, hidden: e.target.checked } })} />{' '}
          {t.editor.hidden}
        </label>
      )}
      <div className="btn-row">
        <button disabled={!isRoot} onClick={() => duplicateEntity(entity.id, onLog, onSelect)}>
          {t.editor.duplicate}
        </button>
        <button className="danger" onClick={() => removeEntity(entity.id, onLog, onSelect)}>
          {t.editor.remove}
        </button>
      </div>
      {isRoot && !entity.structure && onSavePrefab && (
        <button onClick={() => onSavePrefab(entity.id)}>{t.editor.saveAsPrefab}</button>
      )}
    </section>
  );
}

function LightFields({
  light,
  switchable,
  components,
  apply,
}: {
  light: LightSource;
  switchable: { on: boolean } | undefined;
  components: Entity['components'];
  apply(patch: EntityPatch): void;
}) {
  const set = (patch: Partial<LightSource>) => apply({ components: { ...components, light: { ...light, ...patch } } });
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return (
    <fieldset className="light-fields">
      <legend>{t.editor.light}</legend>
      <label className="text-field">
        {t.editor.lightColor}
        <input type="color" value={light.color} onChange={(e) => set({ color: e.target.value })} />
      </label>
      <label className="text-field">
        {t.editor.lightKind}
        <select value={light.kind ?? 'point'} onChange={(e) => set(e.target.value === 'spot' ? { kind: 'spot', angle: light.angle ?? 30, pitch: light.pitch ?? 30 } : { kind: 'point' })}>
          <option value="point">{t.editor.lightKinds.point}</option>
          <option value="spot">{t.editor.lightKinds.spot}</option>
        </select>
      </label>
      {light.kind === 'spot' && (
        <div className="num-row">
          <NumberField label={t.editor.lightAngle} value={light.angle ?? 30} onCommit={(v) => set({ angle: clamp(v, 5, 80) })} />
          <NumberField label={t.editor.lightPitch} value={light.pitch ?? 30} onCommit={(v) => set({ pitch: clamp(v, -90, 90) })} />
        </div>
      )}
      <label className="text-field">
        {t.editor.lightEffect}
        <select value={light.effect ?? 'steady'} onChange={(e) => set({ effect: e.target.value as NonNullable<LightSource['effect']> })}>
          {(['steady', 'flicker', 'blink'] as const).map((k) => (
            <option key={k} value={k}>
              {t.editor.lightEffects[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="num-row">
        <NumberField label={t.editor.lightIntensity} value={light.intensity} onCommit={(v) => set({ intensity: clamp(v, 0, 100) })} />
        <NumberField label={t.editor.lightRange} value={light.range} onCommit={(v) => set({ range: clamp(v, 0.5, 50) })} />
        <NumberField label={t.editor.lightHeight} value={light.height} onCommit={(v) => set({ height: clamp(v, 0, 20) })} />
      </div>
      <label className="check">
        <input type="checkbox" checked={!!light.castShadow} onChange={(e) => set({ castShadow: e.target.checked })} /> {t.editor.lightShadow}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={!!switchable}
          onChange={(e) => {
            const { switchable: _s, ...rest } = components;
            apply({ components: e.target.checked ? { ...rest, switchable: { on: true } } : rest });
          }}
        />{' '}
        {t.editor.lightSwitchable}
      </label>
      {switchable && (
        <label className="check">
          <input type="checkbox" checked={switchable.on} onChange={(e) => apply({ components: { ...components, switchable: { on: e.target.checked } } })} />{' '}
          {t.editor.lightOn}
        </label>
      )}
      <button
        className="danger"
        onClick={() => {
          const { light: _l, switchable: _s, ...rest } = components;
          apply({ components: rest });
        }}
      >
        {t.editor.removeLight}
      </button>
    </fieldset>
  );
}

const NEW_REGION_VALUE = '__new__';

/**
 * Region of a root (VTT-038). For a room floor, everything standing on it moves along (secrecy follows the room); for
 * other objects only the object changes. "Nova região" creates a region hidden from players.
 */
function RegionField({ entity, onLog }: { entity: Entity; onLog(ok: boolean, text: string): void }) {
  const regions = useEditor((s) => s.draft?.regions);
  const options = Object.values(regions ?? {}).filter((r) => r.floorId === entity.floorId);
  const isRoom = entity.structure?.role === 'floor';
  const change = (value: string) => {
    const state = editorStore.getState().draft;
    if (!state) return;
    const ops: EditOp[] = [];
    let regionId = value;
    if (value === NEW_REGION_VALUE) {
      regionId = `region-${Math.random().toString(36).slice(2, 10)}`;
      ops.push({ type: 'addRegion', region: { id: regionId, floorId: entity.floorId, name: t.editor.newRegionName(options.length + 1), revealedTo: [] } });
    }
    if (isRoom) {
      const withRegion = ops.length ? { ...state, regions: { ...state.regions, [regionId]: { id: regionId, floorId: entity.floorId, name: '', revealedTo: [] } } } : state;
      const assign = assignRoomRegionOps(withRegion, entity.id, regionId);
      if (typeof assign === 'string') return onLog(false, assign);
      ops.push(...assign);
    } else {
      ops.push({ type: 'updateEntity', id: entity.id, patch: { regionId } });
    }
    const r = editorStore.getState().apply({ type: 'batch', ops });
    if (!r.ok) onLog(false, r.message);
  };
  return (
    <label className="text-field">
      {isRoom ? t.editor.roomRegionField : t.editor.objectRegionField}
      <select value={entity.regionId ?? ''} onChange={(e) => change(e.target.value)}>
        {!entity.regionId && <option value="">{t.editor.noRegion}</option>}
        {options.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
        <option value={NEW_REGION_VALUE}>{t.editor.newRegion}</option>
      </select>
    </label>
  );
}

export type LayerKind = 'structure' | 'prop' | 'item' | 'character';
export const LAYER_KINDS: LayerKind[] = ['structure', 'prop', 'item', 'character'];

/** Editor-only visibility layers (VTT-036b): hide categories to work around them; never affects players. */
export function LayerToggles({ hidden, onChange }: { hidden: ReadonlySet<LayerKind>; onChange(next: Set<LayerKind>): void }) {
  return (
    <fieldset className="layers">
      <legend>{t.editor.layers}</legend>
      {LAYER_KINDS.map((k) => (
        <label key={k} className="check">
          <input
            type="checkbox"
            checked={!hidden.has(k)}
            onChange={(e) => {
              const next = new Set(hidden);
              if (e.target.checked) next.delete(k);
              else next.add(k);
              onChange(next);
            }}
          />{' '}
          {t.editor.layerNames[k]}
        </label>
      ))}
    </fieldset>
  );
}
