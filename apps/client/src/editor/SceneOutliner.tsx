import { useEffect, useMemo, useRef, useState } from 'react';
import { Tree, type NodeRendererProps, type TreeApi } from 'react-arborist';
import type { EditOp, Region, WorldState } from '@vtt/world-core';
import { t } from '../ui/strings';
import { editorStore } from './editor-store';
import { buildSceneTree, canDrag, dropTarget, type SceneTreeNode } from './scene-tree';

interface OutlinerProps {
  draft: WorldState;
  selectedId: string | null;
  onSelect(id: string | null): void;
  onLog(ok: boolean, text: string): void;
}

function Row({ node, style, dragHandle }: NodeRendererProps<SceneTreeNode>) {
  const d = node.data;
  const icon = d.kind === 'floor' ? '▤' : d.kind === 'group' ? '▦' : node.isLeaf ? '•' : node.isOpen ? '▾' : '▸';
  return (
    <div style={style} ref={dragHandle} className={`tree-row${node.isSelected ? ' selected' : ''}${d.hidden ? ' hidden-entity' : ''}`}>
      <span className="tree-icon" onClick={(e) => (e.stopPropagation(), node.toggle())} aria-hidden>
        {icon}
      </span>
      {node.isEditing ? (
        <input
          autoFocus
          defaultValue={d.name}
          maxLength={200}
          onBlur={() => node.reset()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') node.reset();
            if (e.key === 'Enter') node.submit(e.currentTarget.value);
          }}
        />
      ) : (
        <span className="tree-name" title={d.entityId ?? d.name}>
          {d.name}
          {d.hidden && <em> ({t.editor.outlinerHidden})</em>}
        </span>
      )}
    </div>
  );
}

/** Scene hierarchy (VTT-036) built on react-arborist: select, rename (F2 / double click), delete (Del). */
export function SceneOutliner({ draft, selectedId, onSelect, onLog }: OutlinerProps) {
  const data = useMemo(() => buildSceneTree(draft), [draft]);
  const treeRef = useRef<TreeApi<SceneTreeNode> | null>(null);
  const apply = (op: EditOp) => {
    const r = editorStore.getState().apply(op);
    if (!r.ok) onLog(false, r.message);
  };

  return (
    <section
      className="outliner"
      onKeyDownCapture={(e) => {
        // Extra conventional keys on top of react-arborist's own (Enter = rename, Backspace = delete).
        const tree = treeRef.current;
        if (!tree || tree.isEditing || !(e.target instanceof HTMLElement) || e.target.closest('input') || !e.target.closest('[role="tree"]')) return;
        if (e.key === 'F2' && tree.focusedNode) {
          e.preventDefault();
          void tree.edit(tree.focusedNode.id);
        } else if (e.key === 'Delete' && tree.selectedIds.size > 0) {
          e.preventDefault();
          void tree.delete([...tree.selectedIds]);
        }
      }}
    >
      <h2>{t.editor.outliner}</h2>
      <Tree<SceneTreeNode>
        ref={treeRef}
        data={data}
        {...(selectedId ? { selection: selectedId } : {})}
        openByDefault={false}
        initialOpenState={Object.fromEntries(data.map((f) => [f.id, true]))}
        width="100%"
        height={280}
        rowHeight={24}
        indent={14}
        disableDrag={(d) => d.kind !== 'entity' || !canDrag(draft, d.entityId!)}
        disableDrop={({ parentNode, dragNodes }) => !dragNodes.every((n) => dropTarget(draft, n.data.entityId!, parentNode?.data ?? null) !== undefined)}
        onMove={({ dragIds, parentNode }) => {
          const ops: EditOp[] = [];
          for (const id of dragIds) {
            const node = data.flatMap(function walk(n: SceneTreeNode): SceneTreeNode[] { return [n, ...(n.children ?? []).flatMap(walk)]; }).find((n) => n.id === id);
            const target = node?.entityId ? dropTarget(draft, node.entityId, parentNode?.data ?? null) : undefined;
            if (target) ops.push({ type: 'reparent', id: node!.entityId!, ...target });
          }
          if (ops.length) apply({ type: 'batch', ops });
        }}
        disableMultiSelection
        disableEdit={(d) => d.kind === 'group'}
        aria-label={t.editor.outliner}
        onSelect={(nodes) => {
          const id = nodes[0]?.data.entityId;
          if (id && id !== selectedId) onSelect(id);
        }}
        onRename={({ node, name }) => {
          const value = name.trim();
          if (!value) return;
          if (node.data.kind === 'floor') apply({ type: 'updateFloor', id: node.data.floorId!, patch: { name: value } });
          else if (node.data.entityId) apply({ type: 'updateEntity', id: node.data.entityId, patch: { name: value } });
        }}
        onDelete={({ nodes }) => {
          const ids = nodes.map((n) => n.data.entityId).filter((id): id is string => !!id);
          if (ids.length === 0) return;
          apply({ type: 'batch', ops: ids.map((id) => ({ type: 'removeEntity' as const, id })) });
          onSelect(null);
        }}
      >
        {Row}
      </Tree>
      <p className="hint">{t.editor.outlinerHint}</p>
      <RegionList
        regions={Object.values(draft.regions)}
        floors={draft.floors}
        used={new Set(Object.values(draft.entities).map((e) => e.regionId).filter((id): id is string => !!id))}
        onRename={(id, name) => apply({ type: 'updateRegion', id, patch: { name } })}
        onRemove={(id) => apply({ type: 'removeRegion', id })}
      />
    </section>
  );
}

function RegionList({
  regions,
  floors,
  used,
  onRename,
  onRemove,
}: {
  regions: Region[];
  floors: WorldState['floors'];
  used: ReadonlySet<string>;
  onRename(id: string, name: string): void;
  onRemove(id: string): void;
}) {
  return (
    <>
      <h3>{t.editor.regions}</h3>
      <ul className="region-edit">
        {regions
          .slice()
          .sort((a, b) => a.floorId.localeCompare(b.floorId) || a.name.localeCompare(b.name, 'pt-BR'))
          .map((r) => (
            <li key={r.id}>
              <RegionName region={r} onRename={onRename} />
              <span className="hint">
                {floors.find((f) => f.id === r.floorId)?.name} ·{' '}
                {r.revealedTo === 'all' ? t.regionVisibleAll : r.revealedTo.length ? t.regionPartial : t.regionHidden}
              </span>
              {!used.has(r.id) && (
                <button className="danger" aria-label={`${t.editor.removeRegion}: ${r.name}`} onClick={() => onRemove(r.id)}>
                  ✕
                </button>
              )}
            </li>
          ))}
      </ul>
    </>
  );
}

function RegionName({ region, onRename }: { region: Region; onRename(id: string, name: string): void }) {
  const [text, setText] = useState(region.name);
  useEffect(() => setText(region.name), [region.name]);
  const commit = () => {
    const v = text.trim();
    if (v && v !== region.name) onRename(region.id, v);
    else setText(region.name);
  };
  return (
    <input
      aria-label={`${t.editor.regionName}: ${region.name}`}
      value={text}
      maxLength={200}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}
