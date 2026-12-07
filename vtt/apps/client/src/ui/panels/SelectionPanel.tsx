import type { ProjectedEntity } from '@vtt/world-core';
import type { Session } from '../../session/types';
import { t } from '../strings';

interface SelectionPanelProps {
  entity: ProjectedEntity;
  isGm: boolean;
  myCharacterId: string | undefined;
  dispatch: Session['dispatch'];
}

export function SelectionPanel({ entity, isGm, myCharacterId, dispatch }: SelectionPanelProps) {
  const { openable, lockable, inspectable, collectible, switchable } = entity.components;
  const inInventory = entity.slot === 'inventory';
  return (
    <div className="selection">
      <h3>{inspectable?.title ?? entity.name}</h3>
      {inspectable && <p>{inspectable.description}</p>}
      <p className="tags">
        {openable && <span>{openable.isOpen ? t.stateOpen : t.stateClosed}</span>}
        {lockable?.locked && <span>{t.stateLocked}</span>}
        {switchable && <span>{switchable.on ? t.stateOn : t.stateOff}</span>}
      </p>
      <div className="btn-row">
        {openable && !openable.isOpen && (
          <button
            onClick={() =>
              dispatch(
                myCharacterId ? { type: 'open', entityId: entity.id, characterId: myCharacterId } : { type: 'open', entityId: entity.id },
                `${entity.name}: aberto.`,
              )
            }
          >
            {t.open}
          </button>
        )}
        {switchable && (
          <button onClick={() => dispatch({ type: 'toggle', entityId: entity.id, on: !switchable.on }, `${entity.name}: ${switchable.on ? t.stateOff : t.stateOn}.`)}>
            {switchable.on ? t.turnOff : t.turnOn}
          </button>
        )}
        {openable?.isOpen && <button onClick={() => dispatch({ type: 'close', entityId: entity.id }, `${entity.name}: fechado.`)}>{t.close}</button>}
        {collectible && myCharacterId && !inInventory && (
          <button onClick={() => dispatch({ type: 'collect', itemId: entity.id, characterId: myCharacterId }, `Você pegou: ${entity.name}.`)}>
            {t.collect}
          </button>
        )}
        {isGm && !entity.structure && (
          <button
            onClick={() =>
              dispatch(
                { type: 'setHidden', entityId: entity.id, hidden: !entity.gm?.hidden },
                entity.gm?.hidden ? `${entity.name} revelado.` : `${entity.name} ocultado.`,
              )
            }
          >
            {entity.gm?.hidden ? t.reveal : t.hide}
          </button>
        )}
        {isGm && lockable && (
          <button
            onClick={() =>
              dispatch({ type: 'setLocked', entityId: entity.id, locked: !lockable.locked }, lockable.locked ? 'Destrancado.' : 'Trancado.')
            }
          >
            {lockable.locked ? t.unlock : t.lock}
          </button>
        )}
      </div>
      {isGm && entity.gm?.notes && (
        <p className="gm-notes">
          <strong>{t.gmNotes}:</strong> {entity.gm.notes}
        </p>
      )}
    </div>
  );
}
