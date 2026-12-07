import type { LogEntry } from '../../session/types';
import { t } from '../strings';

export function LogPanel({ log }: { log: LogEntry[] }) {
  return (
    <section>
      <h2>{t.log}</h2>
      {log.length === 0 && <p className="hint">—</p>}
      <ul className="log">
        {log.map((l) => (
          <li key={l.id} className={l.ok ? 'ok' : 'err'}>
            {l.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
