import { useEffect, useState } from 'react';
import type { LogEntry } from '../../session/types';

/** The newest event, briefly, over the map (the full list stays in the "Registro" tab). */
export function Toasts({ log }: { log: LogEntry[] }) {
  const latest = log[0];
  const [shown, setShown] = useState<LogEntry | null>(null);
  useEffect(() => {
    if (!latest) return;
    setShown(latest);
    const id = setTimeout(() => setShown((s) => (s?.id === latest.id ? null : s)), latest.ok ? 3500 : 6000);
    return () => clearTimeout(id);
  }, [latest]);
  return (
    <div className="toast-stack" aria-live="polite">
      {shown && shown.text && (
        <div key={shown.id} className={`toast glass ${shown.ok ? 'ok' : 'err'}`}>
          {shown.text}
        </div>
      )}
    </div>
  );
}
