import { SIZES, type Entity, type Sense, type SizeCategory } from '@vtt/world-core';
import type { EntityPatch } from '@vtt/world-core';
import { PARATUS_SYSTEM, pcUserId, useSheets } from '../session/paratus-sheets';

const SENSES: Array<[Sense, string]> = [
  ['normal', 'Normal'],
  ['penumbra', 'Visão na penumbra (9 m)'],
  ['escuro', 'Visão no escuro (18 m)'],
];

/**
 * Book map data of an object: difficult terrain (any root object), and for characters the size category, darkness
 * senses and the link to a sheet of the site. Linking a player character gives control to that character's player.
 */
export function MapRuleFields({ entity, apply }: { entity: Entity; apply(patch: EntityPatch): void }) {
  const sheets = useSheets();
  const c = entity.components;
  const isRoot = entity.parentId === null;
  if (!isRoot || entity.structure) return null;
  const linked = entity.externalCharacterRef?.system === PARATUS_SYSTEM ? entity.externalCharacterRef.id : '';
  const options = Object.entries(sheets).sort((a, b) => a[1].nome.localeCompare(b[1].nome));

  return (
    <fieldset className="map-rule-fields">
      <legend>Regras do mapa</legend>
      {entity.kind !== 'character' && (
        <label className="check">
          <input
            type="checkbox"
            checked={!!c.terrain?.difficult}
            onChange={(e) => {
              const { terrain: _t, ...rest } = c;
              apply({ components: e.target.checked ? { ...rest, terrain: { difficult: true } } : rest });
            }}
          />{' '}
          Terreno difícil (movimento custa o dobro)
        </label>
      )}
      {entity.kind === 'character' && (
        <>
          <label className="text-field">
            Ficha do site
            <select
              value={linked}
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return apply({ externalCharacterRef: undefined, controlledBy: undefined });
                const sheet = sheets[id]!;
                apply({
                  externalCharacterRef: { system: PARATUS_SYSTEM, id },
                  controlledBy: sheet.tipo === 'pj' ? [pcUserId(id)] : undefined,
                  name: sheet.nome,
                });
              }}
            >
              <option value="">— sem ficha —</option>
              {linked && !sheets[linked] && <option value={linked}>(ficha vinculada)</option>}
              {options.map(([id, s]) => (
                <option key={id} value={id}>
                  {s.nome}
                  {s.tipo === 'pj' ? '' : s.tipo === 'npc' ? ' (NPC)' : ' (ameaça)'}
                </option>
              ))}
            </select>
          </label>
          {!options.length && <p className="hint">As fichas aparecem quando o mapa é aberto pelo site (Mapa 3D).</p>}
          <label className="text-field">
            Tamanho
            <select
              value={c.creature?.size ?? 'medio'}
              onChange={(e) => apply({ components: { ...c, creature: { ...c.creature, size: e.target.value as SizeCategory } } })}
            >
              {(Object.keys(SIZES) as SizeCategory[]).map((k) => (
                <option key={k} value={k}>
                  {SIZES[k].label} ({SIZES[k].squares}×{SIZES[k].squares} quadrado{SIZES[k].squares > 1 ? 's' : ''})
                </option>
              ))}
            </select>
          </label>
          <label className="text-field">
            Visão no escuro
            <select
              value={c.creature?.sense ?? 'normal'}
              onChange={(e) => apply({ components: { ...c, creature: { size: c.creature?.size ?? 'medio', sense: e.target.value as Sense } } })}
            >
              {SENSES.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </fieldset>
  );
}
