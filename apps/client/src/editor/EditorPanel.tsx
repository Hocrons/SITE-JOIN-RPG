import { useEffect, useRef, useState } from 'react';
import { worldToManifest, type Entity, type EntityPatch, type Vec3 } from '@vtt/world-core';
import { parseSceneManifest } from '@vtt/protocol';
import type { EditorBackend } from '../session/types';
import { t } from '../ui/strings';
import { NEW_REGION, type BuildTool } from './build-tools';
import { editorStore, redo, undo, useEditor, useEditorHistory } from './editor-store';

const RAD = Math.PI / 180;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function newEntityId(baseId: string): string {
  return `${baseId.split('--')[0]!.slice(0, 40)}-c${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export type EditorTool = 'translate' | 'rotate' | 'place' | BuildTool;
const TRANSFORM_TOOLS = ['translate', 'rotate'] as const;
const BUILD_TOOLS: BuildTool[] = ['wall', 'room', 'door', 'window'];

interface ToolbarProps {
  tool: EditorTool;
  onTool(tool: EditorTool): void;
  snapOn: boolean;
  onSnap(on: boolean): void;
  wallExterior: boolean;
  onWallExterior(on: boolean): void;
  roomRegion: string;
  onRoomRegion(id: string): void;
  /** Regions of the active floor (for room assignment). */
  floorRegions: Array<{ id: string; name: string }>;
  backend: EditorBackend;
  onLog(ok: boolean, text: string): void;
  onExit(): void;
}

/** Draft status, history, publish/export/import (docs/specs/EDITOR.md). */
export function EditorToolbar(props: ToolbarProps) {
  const { tool, onTool, snapOn, onSnap, backend, onLog, onExit } = props;
  const baseRevision = useEditor((s) => s.baseRevision);
  const dirty = useEditor((s) => s.dirty);
  const { canUndo, canRedo } = useEditorHistory();
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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

  const exit = () => {
    if (editorStore.getState().dirty && !confirm(t.editor.exitDirty)) return;
    editorStore.getState().end();
    onExit();
  };

  return (
    <section className="editor-toolbar">
      <h2>{t.editor.title}</h2>
      <p className="hint" role="status">
        {t.editor.draftInfo(baseRevision, dirty)}
      </p>
      <div className="btn-row">
        <button onClick={undo} disabled={!canUndo}>
          {t.editor.undo}
        </button>
        <button onClick={redo} disabled={!canRedo}>
          {t.editor.redo}
        </button>
        <button className="primary" onClick={publish} disabled={busy || !dirty}>
          {busy ? t.editor.publishing : t.editor.publish}
        </button>
      </div>
      <h3>{t.editor.tool}</h3>
      <div className="btn-row">
        {TRANSFORM_TOOLS.map((k) => (
          <button key={k} aria-pressed={tool === k} onClick={() => onTool(k)}>
            {t.editor.tools[k]}
          </button>
        ))}
      </div>
      <h3>{t.editor.build}</h3>
      <div className="btn-row">
        {BUILD_TOOLS.map((k) => (
          <button key={k} aria-pressed={tool === k} onClick={() => onTool(k)}>
            {t.editor.tools[k]}
          </button>
        ))}
      </div>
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
      {(BUILD_TOOLS as EditorTool[]).includes(tool) && <p className="hint">{t.editor.buildHints[tool as BuildTool]}</p>}
      <label className="check">
        <input type="checkbox" checked={snapOn} onChange={(e) => onSnap(e.target.checked)} /> {t.editor.snap}
      </label>
      <div className="btn-row">
        <button onClick={exportJson}>{t.editor.export}</button>
        <button onClick={() => fileRef.current?.click()}>{t.editor.import}</button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importJson(f);
          }}
        />
        <button onClick={exit}>{t.editor.exit}</button>
      </div>
      <p className="hint">{t.editor.hint}</p>
    </section>
  );
}

function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit(v: number): void }) {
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

export function duplicateEntity(id: string, onLog: InspectorProps['onLog'], onSelect: InspectorProps['onSelect']): void {
  const newId = newEntityId(id);
  const r = editorStore.getState().apply({ type: 'duplicateEntity', id, newId });
  if (r.ok) onSelect(newId);
  else onLog(false, r.message);
}

export function removeEntity(id: string, onLog: InspectorProps['onLog'], onSelect: InspectorProps['onSelect']): void {
  const r = editorStore.getState().apply({ type: 'removeEntity', id });
  if (r.ok) onSelect(null);
  else onLog(false, r.message);
}
