import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProjectedEntity, Vec3 } from '@vtt/world-core';
import type { ProjectedWorld, Viewer } from '@vtt/world-core';
import { SAMPLE_USERS } from '@vtt/world-core';
import { useLocalSession } from './session/local-session';
import { useNetworkSession } from './session/network-session';
import type { Session } from './session/types';
import { WorldViewport, type FocusRequest, type FrameStats } from './scene/WorldViewport';
import { approxWorldPosition, type CameraPreset, type ViewSettings, type WallMode } from './scene/view-settings';
import { t } from './ui/strings';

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

function TableView({ session, world, viewer }: { session: Session; world: ProjectedWorld; viewer: Viewer }) {
  const { dispatch } = session;
  const isGm = viewer.role === 'gm';

  const [view, setView] = useState<ViewSettings>(() => ({
    floorIndex: 0,
    wallMode: 'cutaway',
    showRoof: false,
    preset: 'iso',
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  }));
  const [selectedRaw, setSelected] = useState<string | null>(null);
  const [stats, setStats] = useState<FrameStats | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);

  const selected = selectedRaw ? world.entities[selectedRaw] : undefined;
  const floors = useMemo(() => [...world.floors].sort((a, b) => a.index - b.index), [world.floors]);
  const myCharacter = useMemo(
    () => Object.values(world.entities).find((e) => e.kind === 'character' && e.controlledBy?.includes(viewer.userId)),
    [world.entities, viewer.userId],
  );
  const inventory = myCharacter
    ? Object.values(world.entities).filter((e) => e.parentId === myCharacter.id && e.slot === 'inventory')
    : [];

  // Dev-only automation hook for visual/E2E checks (stripped from production builds).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__vttDebug = { select: setSelected, dispatch, setView: patchView, focus: focusOn };
  });

  const patchView = (patch: Partial<ViewSettings>) => setView((v) => ({ ...v, ...patch }));
  const focusOn = (id: string | undefined) => {
    const target = id ? approxWorldPosition(world.entities, world.floors, id) : undefined;
    if (target) setFocus({ target, nonce: Date.now() });
  };

  const onFloorClick = useCallback(
    (_floorEntity: ProjectedEntity, point: Vec3) => {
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
    [selected, isGm, viewer.userId, world.floors, dispatch],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const presets: Record<string, CameraPreset> = { t: 'top', i: 'iso', p: 'perspective' };
      const key = e.key.toLowerCase();
      if (presets[key]) patchView({ preset: presets[key] });
      else if (key === 'r') setView((v) => ({ ...v, showRoof: !v.showRoof }));
      else if (key === 'w') setView((v) => ({ ...v, wallMode: WALL_CYCLE[(WALL_CYCLE.indexOf(v.wallMode) + 1) % WALL_CYCLE.length]! }));
      else if (e.key === 'PageUp') setView((v) => ({ ...v, floorIndex: Math.min(v.floorIndex + 1, floors.length - 1) }));
      else if (e.key === 'PageDown') setView((v) => ({ ...v, floorIndex: Math.max(v.floorIndex - 1, 0) }));
      else if (e.key === 'Escape') setSelected(null);
      else if (key === 'f') focusOn(selectedRaw ?? undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="app">
      <header className="topbar">
        <strong>{t.appTitle}</strong>
        <span className="badge">{session.mode === 'local' ? t.localBadge : t.networkBadge}</span>
        <span className={`conn conn-${session.status}`} role="status" title={session.statusDetail}>
          {t.status[session.status]}
        </span>
        {session.presence.length > 0 && (
          <span className="presence" aria-label={t.online}>
            {t.online}: {session.presence.map((p) => p.name).join(', ')}
          </span>
        )}
        <label className="viewer-select">
          {t.viewer}{' '}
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

      <aside className="panel left">
        <section>
          <h2>{t.floors}</h2>
          <div className="btn-row">
            {floors.map((f) => (
              <button key={f.id} aria-pressed={view.floorIndex === f.index} onClick={() => patchView({ floorIndex: f.index })}>
                {f.name}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2>{t.camera}</h2>
          <div className="btn-row">
            {(Object.keys(t.presets) as CameraPreset[]).map((p) => (
              <button key={p} aria-pressed={view.preset === p} onClick={() => patchView({ preset: p })}>
                {t.presets[p]}
              </button>
            ))}
          </div>
          <h3>{t.walls}</h3>
          <div className="btn-row">
            {(Object.keys(t.wallModes) as WallMode[]).map((m) => (
              <button key={m} aria-pressed={view.wallMode === m} onClick={() => patchView({ wallMode: m })}>
                {t.wallModes[m]}
              </button>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={view.showRoof} onChange={(e) => patchView({ showRoof: e.target.checked })} /> {t.roof}
          </label>
          <label className="check">
            <input type="checkbox" checked={view.reducedMotion} onChange={(e) => patchView({ reducedMotion: e.target.checked })} />{' '}
            {t.reducedMotion}
          </label>
          <p className="hint">{t.shortcuts}</p>
        </section>
        {isGm && (
          <section>
            <h2>{t.regions}</h2>
            <ul className="regions">
              {Object.values(world.regions).map((r) => {
                const status = r.revealedTo === 'all' ? t.regionVisibleAll : r.revealedTo?.length ? t.regionPartial : t.regionHidden;
                return (
                  <li key={r.id}>
                    <span>
                      {r.name} <em>({status})</em>
                    </span>
                    <span className="btn-row">
                      <button onClick={() => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: 'all' }, `${r.name} revelada.`)}>
                        {t.revealAll}
                      </button>
                      <button
                        onClick={() => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: ['player-a'] }, `${r.name} revelada ao Jogador A.`)}
                      >
                        {t.revealOnlyA}
                      </button>
                      <button onClick={() => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: [] }, `${r.name} ocultada.`)}>
                        {t.hideRegion}
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </aside>

      <main className="viewport" aria-label="Visualização 3D da cena">
        <WorldViewport
          world={world}
          view={view}
          selectedId={selected?.id ?? null}
          onSelect={setSelected}
          onFloorClick={onFloorClick}
          onStats={setStats}
          focus={focus}
        />
        <div className="overlay-stats" aria-live="off">
          {stats ? `${stats.fps} FPS · ${stats.frameMs} ms` : '—'}
        </div>
      </main>

      <aside className="panel right">
        <section>
          <h2>{t.selection}</h2>
          {selected ? (
            <>
              <SelectionPanel entity={selected} isGm={isGm} myCharacterId={myCharacter?.id} dispatch={dispatch} />
              <button className="focus-btn" onClick={() => focusOn(selected.id)}>
                {t.focus}
              </button>
            </>
          ) : (
            <p className="hint">{t.nothingSelected}</p>
          )}
        </section>
        {myCharacter && (
          <section>
            <h2>
              {t.inventory} — {myCharacter.name}
            </h2>
            {inventory.length === 0 ? (
              <p className="hint">{t.inventoryEmpty}</p>
            ) : (
              <ul className="inventory">
                {inventory.map((i) => (
                  <li key={i.id}>
                    <button className="link" onClick={() => setSelected(i.id)}>
                      {i.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <section>
          <h2>{t.log}</h2>
          <ul className="log">
            {session.log.map((l) => (
              <li key={l.id} className={l.ok ? 'ok' : 'err'}>
                {l.text}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>{t.debug}</h2>
          <p className="mono">
            revisão {world.revision} · {Object.keys(world.entities).length} entidades · {Object.keys(world.regions).length} regiões ·{' '}
            {(session.payloadBytes / 1024).toFixed(1)} KB
          </p>
        </section>
      </aside>
    </div>
  );
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

interface SelectionPanelProps {
  entity: ProjectedEntity;
  isGm: boolean;
  myCharacterId: string | undefined;
  dispatch: Session['dispatch'];
}

function SelectionPanel({ entity, isGm, myCharacterId, dispatch }: SelectionPanelProps) {
  const { openable, lockable, inspectable, collectible } = entity.components;
  const inInventory = entity.slot === 'inventory';
  return (
    <div className="selection">
      <h3>{inspectable?.title ?? entity.name}</h3>
      {inspectable && <p>{inspectable.description}</p>}
      <p className="tags">
        {openable && <span>{openable.isOpen ? t.stateOpen : t.stateClosed}</span>}
        {lockable?.locked && <span>{t.stateLocked}</span>}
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
