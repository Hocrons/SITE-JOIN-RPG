import type { WorldState } from '@vtt/world-core';

/** Outliner model (VTT-036): floors → objects (with parts/contents) and a collapsed "Estrutura" group per floor. */
export interface SceneTreeNode {
  id: string;
  name: string;
  kind: 'floor' | 'group' | 'entity';
  entityId?: string;
  floorId?: string;
  hidden?: boolean;
  children?: SceneTreeNode[];
}

export const FLOOR_PREFIX = 'floor:';
export const GROUP_PREFIX = 'struct:';

export function buildSceneTree(draft: WorldState): SceneTreeNode[] {
  const childrenOf = new Map<string, string[]>();
  for (const e of Object.values(draft.entities)) {
    if (e.parentId === null) continue;
    const list = childrenOf.get(e.parentId) ?? [];
    list.push(e.id);
    childrenOf.set(e.parentId, list);
  }
  const byName = (a: SceneTreeNode, b: SceneTreeNode) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id);
  const entityNode = (id: string): SceneTreeNode => {
    const e = draft.entities[id]!;
    const kids = (childrenOf.get(id) ?? []).map(entityNode).sort(byName);
    const node: SceneTreeNode = { id, name: e.name, kind: 'entity', entityId: id, floorId: e.floorId, hidden: e.gm.hidden };
    if (kids.length) node.children = kids;
    return node;
  };

  return [...draft.floors]
    .sort((a, b) => a.index - b.index)
    .map((f) => {
      const roots = Object.values(draft.entities).filter((e) => e.parentId === null && e.floorId === f.id);
      const objects = roots.filter((e) => !e.structure).map((e) => entityNode(e.id)).sort(byName);
      const structure = roots.filter((e) => e.structure).map((e) => entityNode(e.id)).sort(byName);
      const children = [...objects];
      if (structure.length) {
        children.push({ id: `${GROUP_PREFIX}${f.id}`, name: `Estrutura (${structure.length})`, kind: 'group', floorId: f.id, children: structure });
      }
      return { id: `${FLOOR_PREFIX}${f.id}`, name: f.name, kind: 'floor' as const, floorId: f.id, children };
    });
}
