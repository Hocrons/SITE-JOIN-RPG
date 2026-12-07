import type { ProjectedEntity } from '@vtt/world-core';
import { t } from '../strings';

export function InventoryPanel({ character, items, onSelect }: { character: ProjectedEntity; items: ProjectedEntity[]; onSelect(id: string): void }) {
  return (
    <section>
      <h2>
        {t.inventory} — {character.name}
      </h2>
      {items.length === 0 ? (
        <p className="hint">{t.inventoryEmpty}</p>
      ) : (
        <ul className="inventory">
          {items.map((i) => (
            <li key={i.id}>
              <button className="link" onClick={() => onSelect(i.id)}>
                {i.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
