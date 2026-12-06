import { useEffect, useRef } from 'react';
import type { ProjectedWorld, WorldCommand } from '@vtt/world-core';
import { combatCommand, useSheets, useSiteCombat } from '../session/paratus-sheets';

/** True when the scene already holds this combat (nothing to send). */
export function combatInSync(world: ProjectedWorld, cmd: ReturnType<typeof combatCommand>): boolean {
  const c = world.combat;
  if (!c) return !cmd.active && cmd.turnRef === null;
  return c.active === cmd.active && c.round === cmd.round && c.turnRef === cmd.turnRef && JSON.stringify(c.deslocamentoM) === JSON.stringify(cmd.deslocamentoM);
}

/**
 * MAP-3: the GM's map forwards the site's combat (turn, round, deslocamento of each sheet) to the server, which then
 * enforces turns and movement budgets for players. Players' maps never send it (the server would refuse anyway).
 */
export function useCombatSync(world: ProjectedWorld, isGm: boolean, dispatch: (cmd: WorldCommand, text: string) => void): void {
  const site = useSiteCombat();
  const sheets = useSheets();
  const last = useRef('');
  useEffect(() => {
    if (!isGm || !site) return;
    const cmd = combatCommand(site, sheets);
    const key = JSON.stringify(cmd);
    if (key === last.current || combatInSync(world, cmd)) return;
    last.current = key;
    dispatch(cmd, cmd.active ? `Combate do site: rodada ${cmd.round}.` : 'Combate do site encerrado: movimento livre.');
  }, [isGm, site, sheets, world, dispatch]);
}
