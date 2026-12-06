import { useCallback, useMemo, useState } from 'react';
import {
  applyCommand,
  createSampleHouse,
  projectWorld,
  SAMPLE_USERS,
  type ProjectedWorld,
  type Viewer,
  type WorldCommand,
  type WorldState,
} from '@vtt/world-core';

/**
 * Spike-only simulated authority (M1). Runs world-core in the browser so the UI consumes exactly what a
 * server would send: `projectWorld(state, viewer)`. Replaced by the WebSocket client store in M2 (VTT-026).
 * The full state here is NOT a security boundary — it exists only because there is no server yet.
 */

export interface ViewerOption {
  viewer: Viewer;
  label: string;
}

export const VIEWER_OPTIONS: ViewerOption[] = [
  { viewer: { userId: SAMPLE_USERS.gm, role: 'gm' }, label: 'Mestre' },
  { viewer: { userId: SAMPLE_USERS.playerA, role: 'player' }, label: 'Jogador A (Ana)' },
  { viewer: { userId: SAMPLE_USERS.playerB, role: 'player' }, label: 'Jogador B (Bruno)' },
];

export interface LogEntry {
  id: number;
  ok: boolean;
  text: string;
}

let logSeq = 0;

export function useLocalSession() {
  const [state, setState] = useState<WorldState>(() => createSampleHouse());
  const [viewer, setViewer] = useState<Viewer>(VIEWER_OPTIONS[0]!.viewer);
  const [log, setLog] = useState<LogEntry[]>([]);

  const projected: ProjectedWorld = useMemo(() => projectWorld(state, viewer), [state, viewer]);
  const payloadBytes = useMemo(() => new TextEncoder().encode(JSON.stringify(projected)).length, [projected]);

  const dispatch = useCallback(
    (cmd: WorldCommand, successText: string): boolean => {
      const result = applyCommand(state, viewer, cmd);
      const entry: LogEntry = { id: ++logSeq, ok: result.ok, text: result.ok ? successText : result.message };
      setLog((prev) => [entry, ...prev].slice(0, 8));
      if (result.ok) setState(result.state);
      return result.ok;
    },
    [state, viewer],
  );

  const reset = useCallback(() => {
    setState(createSampleHouse());
    setLog([]);
  }, []);

  return { projected, viewer, setViewer, dispatch, log, reset, payloadBytes };
}
