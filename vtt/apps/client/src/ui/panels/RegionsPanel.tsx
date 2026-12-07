import type { ProjectedWorld } from '@vtt/world-core';
import type { Session } from '../../session/types';
import { t } from '../strings';

/** GM fog-of-war regions (play mode). */
export function RegionsPanel({ world, dispatch }: { world: ProjectedWorld; dispatch: Session['dispatch'] }) {
  const regions = Object.values(world.regions);
  return (
    <section>
      <h2>{t.regions}</h2>
      {regions.length === 0 && <p className="hint">—</p>}
      <ul className="regions">
        {regions.map((r) => {
          const status = r.revealedTo === 'all' ? t.regionVisibleAll : r.revealedTo?.length ? t.regionPartial : t.regionHidden;
          return (
            <li key={r.id}>
              <span>
                {r.name} <em>({status})</em>
              </span>
              <span className="btn-row">
                <button onClick={() => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: 'all' }, `${r.name} revelada.`)}>{t.revealAll}</button>
                <button onClick={() => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: ['player-a'] }, `${r.name} revelada ao Jogador A.`)}>
                  {t.revealOnlyA}
                </button>
                <button onClick={() => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: [] }, `${r.name} ocultada.`)}>{t.hideRegion}</button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
