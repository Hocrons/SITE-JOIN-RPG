import { useEffect, useMemo, useState } from 'react';
import { RANGE_M, type ProjectedEntity, type ProjectedWorld, type Viewer } from '@vtt/world-core';
import { useSheets, type SheetAttack } from '../session/paratus-sheets';
import { combatStatus, DEFAULT_DESLOCAMENTO_M, movementOverlay, rangeOverlay, rulerText, sheetOf, targetReport, type RulesOverlay } from '../rules/overlay';

export interface RulerState {
  active: boolean;
  from?: [number, number];
  to?: [number, number];
  floorId?: string;
}

const GENERIC: Array<SheetAttack & { id: string }> = [
  { id: 'g-cac', nome: 'Corpo a corpo', alcanceM: 1.5, corpoACorpo: true, ritual: false, texto: 'Adjacente' },
  { id: 'g-curto', nome: 'Alcance curto', alcanceM: RANGE_M.curto, corpoACorpo: false, ritual: false, texto: '9 m' },
  { id: 'g-medio', nome: 'Alcance médio', alcanceM: RANGE_M.medio, corpoACorpo: false, ritual: false, texto: '18 m' },
  { id: 'g-longo', nome: 'Alcance longo', alcanceM: RANGE_M.longo, corpoACorpo: false, ritual: false, texto: '36 m' },
  { id: 'g-extremo', nome: 'Alcance extremo', alcanceM: RANGE_M.extremo, corpoACorpo: false, ritual: false, texto: '90 m' },
];

const fmt = (m: number) => m.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/**
 * "Regras do mapa" (book): movement with the sheet's deslocamento, weapon range rings, attack report against a
 * target (cover, flanking, elevation, darkness) and the ruler. Everything is computed on the viewer's projection.
 */
export function MapRulesPanel({
  world,
  viewer,
  character,
  ruler,
  onRuler,
  onOverlay,
}: {
  world: ProjectedWorld;
  viewer: Viewer;
  character: ProjectedEntity | undefined;
  ruler: RulerState;
  onRuler(next: RulerState): void;
  onOverlay(o: RulesOverlay | null): void;
}) {
  const sheets = useSheets();
  const sheet = character ? sheetOf(character, sheets) : undefined;
  const [manualDesloc, setManualDesloc] = useState(DEFAULT_DESLOCAMENTO_M);
  const [showMove, setShowMove] = useState(false);
  const [attackId, setAttackId] = useState('');
  const [targetId, setTargetId] = useState('');

  const attacks = useMemo(() => [...(sheet?.ataques ?? []).map((a, i) => ({ ...a, id: `s-${i}` })), ...GENERIC], [sheet]);
  const attack = attacks.find((a) => a.id === attackId) ?? null;
  const combat = combatStatus(world, character, sheet?.deslocamentoM ?? manualDesloc);
  const desloc = combat ? combat.deslocM : (sheet?.deslocamentoM ?? manualDesloc);
  const spent = combat?.myTurn ? combat.spentM : 0;
  const targets = useMemo(
    () => Object.values(world.entities).filter((e) => e.kind === 'character' && !e.parentId && e.id !== character?.id),
    [world.entities, character?.id],
  );
  const target = targets.find((e) => e.id === targetId);

  const overlay = useMemo<RulesOverlay | null>(() => {
    const floorId = character?.floorId ?? ruler.floorId;
    if (!floorId) return null;
    const cells = character && showMove ? movementOverlay(world, viewer, character, desloc, spent) : [];
    const rings = character && attack ? rangeOverlay(world, character, attack) : [];
    const r = ruler.from && ruler.to && ruler.floorId === floorId ? { from: ruler.from, to: ruler.to } : undefined;
    if (!cells.length && !rings.length && !r) return null;
    return { floorId, cells, rings, ...(r ? { ruler: r } : {}) };
  }, [world, viewer, character, showMove, desloc, spent, attack, ruler]);
  useEffect(() => onOverlay(overlay), [overlay, onOverlay]);
  useEffect(() => () => onOverlay(null), [onOverlay]);

  const report = character && target ? targetReport(world, viewer, character, target, attack, sheets) : null;

  return (
    <section className="map-rules" aria-label="Regras do mapa">
      <h2>Regras do mapa</h2>
      {combat && (
        <p className={`combat-status ${combat.myTurn ? 'my-turn' : ''}`} role="status">
          {combat.text}
        </p>
      )}
      {!character && <p className="hint">Selecione um personagem para ver deslocamento e alcance.</p>}
      {character && (
        <>
          <p>
            <strong>{character.name}</strong>
            {sheet ? ` · ficha: ${sheet.nome}` : ''}
          </p>
          <label className="text-field">
            Deslocamento (m)
            {sheet?.deslocamentoM != null ? (
              <span>
                {' '}
                {fmt(desloc)} m ({Math.floor(desloc / 1.5 + 1e-9)} quadrados){sheet.condicoes.length ? ` · ${sheet.condicoes.join(', ')}` : ''}
              </span>
            ) : (
              <input type="number" min={0} max={90} step={1.5} value={manualDesloc} onChange={(e) => setManualDesloc(Math.max(0, Number(e.target.value) || 0))} />
            )}
          </label>
          <label className="check">
            <input type="checkbox" checked={showMove} onChange={(e) => setShowMove(e.target.checked)} /> Mostrar movimento
          </label>
          {showMove && (
            <p className="hint">
              Verde: 1 ação de movimento · amarelo: 2 ações · marrom: terreno difícil. Diagonal custa o dobro (3 m).
            </p>
          )}
          <label className="text-field">
            Ataque / alcance
            <select value={attackId} onChange={(e) => setAttackId(e.target.value)}>
              <option value="">— nenhum —</option>
              {attacks.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                  {a.texto ? ` (${a.texto})` : a.alcanceM == null ? ' (arremesso)' : ''}
                </option>
              ))}
            </select>
          </label>
          {attack && !attack.corpoACorpo && attack.alcanceM != null && <p className="hint">Linha cheia: alcance. Tracejada: até o dobro, com –5.</p>}
          <label className="text-field">
            Alvo
            <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">— nenhum —</option>
              {targets.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          {report && (
            <ul className={`rules-report ${report.allowed ? '' : 'blocked'}`} aria-live="polite">
              {report.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="btn-row">
        <button aria-pressed={ruler.active} onClick={() => onRuler(ruler.active ? { active: false } : { active: true })}>
          {ruler.active ? 'Fechar régua' : 'Régua'}
        </button>
        {ruler.active && <span className="hint">{ruler.from && ruler.to ? rulerText(ruler.from, ruler.to) : 'Clique em dois pontos do chão.'}</span>}
      </div>
    </section>
  );
}
