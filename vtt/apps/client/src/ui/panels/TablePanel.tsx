import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import type { ProjectedWorld } from '@vtt/world-core';
import { Check, Crosshair, Eye, EyeOff, Ghost, Trash, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import type { Session } from '../../session/types';
import { IconButton } from '../kit/IconButton';
import { t } from '../strings';
import { filterTokens, tablePlayers, tableTokens, type TokenFilter } from '../table-tokens';

interface Props {
  world: ProjectedWorld;
  presence: Session['presence'];
  dispatch: Session['dispatch'];
  /** Enter "click the floor to place" mode. */
  onPlace(kind: 'character' | 'creature'): void;
  placing: 'character' | 'creature' | null;
  onFocus(id: string): void;
}

const FILTERS: TokenFilter[] = ['all', 'pc', 'npc', 'creature', 'hidden'];

/** GM "Mesa" tab (UI-1e): who is on the map, add/reveal/hide/remove, and fog regions revealed to real players. */
export function TablePanel({ world, presence, dispatch, onPlace, placing, onFocus }: Props) {
  const [filter, setFilter] = useState<TokenFilter>('all');
  const [confirm, setConfirm] = useState<string | null>(null);
  const tokens = tableTokens(world);
  const shown = filterTokens(tokens, filter);
  const players = tablePlayers(world, presence);
  const regions = Object.values(world.regions);

  return (
    <div className="table-panel">
      <section aria-label={t.table.onTable}>
        <div className="section-head">
          <h2>
            {t.table.onTable} <span className="count">{tokens.length}</span>
          </h2>
          <span className="btn-row">
            <button type="button" className={placing === 'character' ? 'active' : ''} aria-pressed={placing === 'character'} onClick={() => onPlace('character')}>
              <UserPlus size={15} aria-hidden /> {t.table.addCharacter}
            </button>
            <IconButton label={t.table.addCreature} icon={<Ghost size={16} />} pressed={placing === 'creature'} onClick={() => onPlace('creature')} side="bottom" />
          </span>
        </div>
        <div className="chips" role="radiogroup" aria-label="Filtro">
          {FILTERS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {t.table.filters[f]}
            </button>
          ))}
        </div>
        {tokens.length === 0 ? (
          <p className="empty">{t.table.empty}</p>
        ) : shown.length === 0 ? (
          <p className="empty">{t.table.emptyFilter}</p>
        ) : (
          <ul className="token-list">
            {shown.map((tok) => (
              <li key={tok.id} className={tok.hidden ? 'is-hidden' : ''}>
                <button type="button" className="token-name ghost" onClick={() => onFocus(tok.id)} title={t.table.focus}>
                  <span className={`dot ${tok.group}`} aria-hidden />
                  <span>
                    {tok.name}
                    <small>
                      {t.table.groups[tok.group]} · {tok.floorName}
                      {tok.hidden && <em> · {t.table.hiddenBadge}</em>}
                    </small>
                  </span>
                </button>
                <span className="btn-row">
                  <IconButton label={`${t.table.focus}: ${tok.name}`} icon={<Crosshair size={15} />} onClick={() => onFocus(tok.id)} side="left" />
                  <IconButton
                    label={`${tok.hidden ? t.table.reveal : t.table.hide}: ${tok.name}`}
                    icon={tok.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    onClick={() => dispatch({ type: 'setHidden', entityId: tok.id, hidden: !tok.hidden }, tok.hidden ? t.table.revealed(tok.name) : t.table.hidden(tok.name))}
                    side="left"
                  />
                  {confirm === tok.id ? (
                    <button
                      type="button"
                      className="danger"
                      autoFocus
                      onBlur={() => setConfirm(null)}
                      onClick={() => {
                        setConfirm(null);
                        dispatch({ type: 'removeToken', entityId: tok.id }, t.table.removed(tok.name));
                      }}
                    >
                      {t.table.confirmRemove(tok.name)}
                    </button>
                  ) : (
                    <IconButton label={`${t.table.remove}: ${tok.name}`} icon={<Trash size={15} />} className="danger" onClick={() => setConfirm(tok.id)} side="left" />
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label={t.table.regions}>
        <h2>{t.table.regions}</h2>
        {regions.length === 0 && <p className="empty">—</p>}
        <ul className="regions">
          {regions.map((r) => {
            const to = r.revealedTo === 'all' ? 'all' : (r.revealedTo ?? []);
            const status = to === 'all' ? t.regionVisibleAll : to.length ? t.regionPartial : t.regionHidden;
            const setTo = (next: 'all' | string[], msg: string) => dispatch({ type: 'setRegionRevealed', regionId: r.id, revealedTo: next }, msg);
            return (
              <li key={r.id}>
                <span>
                  {r.name} <em className={`status ${to === 'all' ? 'ok' : to.length ? 'part' : 'off'}`}>{status}</em>
                </span>
                <span className="btn-row">
                  <IconButton label={`${t.table.revealRegionAll}: ${r.name}`} icon={<Eye size={15} />} pressed={to === 'all'} onClick={() => setTo('all', t.table.regionRevealed(r.name))} side="left" />
                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <button type="button" className="icon-btn" aria-label={`${t.table.revealTo} ${r.name}`} title={t.table.revealTo}>
                        <Users size={15} aria-hidden />
                      </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content className="menu" side="left" align="start" sideOffset={6}>
                        <DropdownMenu.Label className="menu-label">{t.table.revealTo}</DropdownMenu.Label>
                        {players.length === 0 && <div className="menu-item" data-disabled>{t.table.noPlayers}</div>}
                        {players.map((p) => {
                          const on = to === 'all' || to.includes(p.userId);
                          return (
                            <DropdownMenu.CheckboxItem
                              key={p.userId}
                              className="menu-item"
                              checked={on}
                              onSelect={(e) => e.preventDefault()}
                              onCheckedChange={(c) => {
                                const base = to === 'all' ? players.map((x) => x.userId) : to;
                                const next = c ? [...new Set([...base, p.userId])] : base.filter((u) => u !== p.userId);
                                setTo(next, t.table.regionShared(r.name, next.length));
                              }}
                            >
                              <span className="check">{on && <Check size={14} aria-hidden />}</span>
                              {p.name}
                            </DropdownMenu.CheckboxItem>
                          );
                        })}
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                  <IconButton label={`${t.table.hideRegionAll}: ${r.name}`} icon={<EyeOff size={15} />} pressed={to !== 'all' && to.length === 0} onClick={() => setTo([], t.table.regionHidden(r.name))} side="left" />
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
