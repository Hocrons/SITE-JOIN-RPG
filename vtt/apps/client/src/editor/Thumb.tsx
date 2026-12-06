import { useEffect, useState } from 'react';
import type { EditorBackend } from '../session/types';

/** Authorized thumbnail (fetched with the session token, shown from an object URL); empty box when missing. */
export function Thumb({ backend, kind, id, version, refresh }: { backend: EditorBackend; kind: 'asset' | 'prefab'; id: string; version?: number; refresh?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    backend
      .thumbnail(kind, id, version)
      .then((u) => {
        made = u;
        if (alive) setUrl(u);
        else if (u) URL.revokeObjectURL(u);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [backend, kind, id, version, refresh]);
  return url ? <img className="thumb" src={url} alt="" width={40} height={40} /> : <span className="thumb thumb-empty" aria-hidden />;
}
