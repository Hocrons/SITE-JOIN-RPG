import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyDelta, type PrefabV1, type ProjectedWorld, type SceneManifestV1, type Viewer, type WorldCommand } from '@vtt/world-core';
import { PROTOCOL_VERSION, WS_PATH, type ServerMessage } from '@vtt/protocol';
import { setAssetToken } from '../scene/AssetMesh';
import { createCampaignScene, currentMesaId, notEmbeddedHint, PARATUS_MODE, paratusLogin, type ParatusLogin } from './paratus-auth';
import { nextLogId, type AssetSummary, type AssetUploadResult, type EditorBackend, type PrefabSummary, type LogEntry, type Session, type SessionStatus, type UserOption } from './types';

/**
 * Network session (M2, VTT-026). The client only ever holds its own projection: snapshot + deltas.
 * Auth is the dev stub (ADR-0006): POST /api/dev/login → token → WS `hello`.
 * No optimistic preview yet: commands are discrete and acknowledged quickly on a LAN/local server.
 */
const RECONNECT_DELAYS_MS = [500, 1000, 2000, 4000, 8000];

async function devLogin(userId: string): Promise<string> {
  const res = await fetch('/api/dev/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!res.ok) throw new Error(`Login falhou (${res.status})`);
  return ((await res.json()) as { token: string }).token;
}

export function useNetworkSession(enabled: boolean, initialUserId: string): Session {
  const [userId, setUserId] = useState(initialUserId);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [status, setStatus] = useState<SessionStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string | undefined>();
  const [projected, setProjected] = useState<ProjectedWorld | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [presence, setPresence] = useState<Array<{ userId: string; name: string }>>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [payloadBytes, setPayloadBytes] = useState(0);
  const [paratus, setParatus] = useState<ParatusLogin | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<string, string>());
  const reqSeq = useRef(0);
  const tokenRef = useRef<string | null>(null);

  const addLog = useCallback((ok: boolean, text: string) => {
    setLog((prev) => [{ id: nextLogId(), ok, text }, ...prev].slice(0, 8));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (PARATUS_MODE) {
      const hint = notEmbeddedHint();
      if (hint) {
        setStatus('offline');
        setStatusDetail(hint);
      }
      paratusLogin()
        .then((p) => {
          if (cancelled) return;
          setParatus(p);
          setUserId(p.userId);
          setUserOptions([{ userId: p.userId, label: p.name }]);
          const wanted = new URLSearchParams(location.search).get('scene');
          const first = p.scenes.find((s) => s.sceneId === wanted) ?? p.scenes[0];
          if (first) setSceneId(first.sceneId);
          else {
            setStatus('offline');
            setStatusDetail('O mestre ainda não criou nenhuma cena 3D nesta mesa.');
          }
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setStatus('offline');
          setStatusDetail(err instanceof Error ? err.message : String(err));
        });
      return () => {
        cancelled = true;
      };
    }
    const load = () => {
      fetch('/api/dev/users')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data: { users: Array<{ userId: string; name: string }>; sceneId: string }) => {
          if (cancelled) return;
          setUserOptions(data.users.map((u) => ({ userId: u.userId, label: u.name })));
          setSceneId(data.sceneId);
        })
        .catch(() => {
          if (cancelled) return;
          setStatus('offline');
          setStatusDetail('Servidor indisponível. Rode `pnpm dev` na raiz (servidor + cliente). Tentando novamente…');
          timer = setTimeout(load, RECONNECT_DELAYS_MS[Math.min(attempt++, RECONNECT_DELAYS_MS.length - 1)]);
        });
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !sceneId) return;
    let disposed = false;
    let attempt = 0;
    let token: string | null = null;
    tokenRef.current = null;
    setAssetToken(null);
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    setProjected(null);
    setViewer(null);
    setPayloadBytes(0);
    pending.current.clear();

    const connect = async () => {
      if (disposed) return;
      setStatus('connecting');
      try {
        token ??= PARATUS_MODE ? (await paratusLogin()).token : await devLogin(userId);
        tokenRef.current = token;
        setAssetToken(token);
      } catch (err) {
        scheduleRetry(String(err instanceof Error ? err.message : err));
        return;
      }
      if (disposed) return;
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}${WS_PATH}`);
      wsRef.current = ws;
      let welcomed = false;

      ws.onopen = () => ws.send(JSON.stringify({ v: PROTOCOL_VERSION, type: 'hello', token, sceneId }));
      ws.onmessage = (ev) => {
        const text = String(ev.data);
        const msg = JSON.parse(text) as ServerMessage;
        switch (msg.type) {
          case 'welcome':
            welcomed = true;
            attempt = 0;
            setViewer({ userId: msg.userId, role: msg.role });
            setStatus('online');
            setStatusDetail(undefined);
            break;
          case 'snapshot':
            setProjected(msg.world);
            setPayloadBytes(text.length);
            break;
          case 'delta':
            setProjected((w) => (w ? applyDelta(w, msg.delta) : w));
            setPayloadBytes((b) => b + text.length);
            break;
          case 'presence':
            setPresence(msg.users);
            break;
          case 'ack': {
            const t = pending.current.get(msg.requestId);
            pending.current.delete(msg.requestId);
            if (t) addLog(true, t);
            break;
          }
          case 'error':
            if (msg.requestId) pending.current.delete(msg.requestId);
            if (msg.code === 'UNAUTHENTICATED' && !welcomed) token = null; // stale token (server restart): log in again
            addLog(false, msg.message);
            break;
          case 'pong':
            break;
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (!disposed) scheduleRetry('Conexão perdida. Reconectando…');
      };
    };

    const scheduleRetry = (detail: string) => {
      if (disposed) return;
      setStatus('offline');
      setStatusDetail(detail);
      const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)]!;
      attempt += 1;
      retryTimer = setTimeout(() => void connect(), delay);
    };

    void connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [enabled, sceneId, userId, addLog]);

  const dispatch = useCallback(
    (command: WorldCommand, successText: string) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        addLog(false, 'Sem conexão com o servidor.');
        return;
      }
      const requestId = `c${Date.now().toString(36)}-${++reqSeq.current}`;
      pending.current.set(requestId, successText);
      ws.send(JSON.stringify({ v: PROTOCOL_VERSION, type: 'command', requestId, command }));
    },
    [addLog],
  );

  const editor = useMemo<EditorBackend>(() => {
    const call = async (method: 'GET' | 'PUT', body?: unknown): Promise<Response> => {
      if (!sceneId || !tokenRef.current) throw new Error('Sem sessão autenticada.');
      return fetch(`/api/scenes/${encodeURIComponent(sceneId)}/manifest`, {
        method,
        headers: { authorization: `Bearer ${tokenRef.current}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    };
    const api = async <T,>(method: string, path: string, body?: unknown): Promise<T> => {
      if (!tokenRef.current) throw new Error('Sem sessão autenticada.');
      const res = await fetch(path, {
        method,
        headers: { authorization: `Bearer ${tokenRef.current}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string; issues?: Array<{ path: string; message: string }> };
      if (!res.ok) throw new Error([data.error ?? `HTTP ${res.status}`, ...(data.issues ?? []).slice(0, 2).map((i) => `${i.path}: ${i.message}`)].join(' · '));
      return data;
    };
    const thumbBlob = async (kind: 'asset' | 'prefab', id: string, version?: number): Promise<Blob | null> => {
      if (!tokenRef.current) return null;
      const path = kind === 'asset' ? `/api/assets/${encodeURIComponent(id)}/${version}/thumb.png` : `/api/prefabs/${encodeURIComponent(id)}/thumb.png`;
      const res = await fetch(path, { headers: { authorization: `Bearer ${tokenRef.current}` } });
      return res.ok ? res.blob() : null;
    };
    return {
      listPrefabs: async () => (await api<{ prefabs: PrefabSummary[] }>('GET', '/api/prefabs')).prefabs,
      getPrefab: (id) => api<PrefabV1>('GET', `/api/prefabs/${encodeURIComponent(id)}`),
      savePrefab: async (id, name, entities) => (await api<{ version: number }>('PUT', `/api/prefabs/${encodeURIComponent(id)}`, { name, entities })).version,
      deletePrefab: async (id) => {
        await api('DELETE', `/api/prefabs/${encodeURIComponent(id)}`);
      },
      listAssets: async () => (await api<{ assets: AssetSummary[] }>('GET', '/api/assets')).assets,
      getAsset: (id, version) => api('GET', `/api/assets/${encodeURIComponent(id)}/${version}`),
      async thumbnail(kind, id, version) {
        const blob = await thumbBlob(kind, id, version);
        return blob ? URL.createObjectURL(blob) : null;
      },
      assetThumbBlob: (id, version) => thumbBlob('asset', id, version),
      async savePrefabThumb(id, png) {
        if (!tokenRef.current) return;
        const res = await fetch(`/api/prefabs/${encodeURIComponent(id)}/thumb`, {
          method: 'PUT',
          headers: { authorization: `Bearer ${tokenRef.current}`, 'content-type': 'image/png' },
          body: png,
        });
        if (!res.ok) throw new Error(`Miniatura recusada (HTTP ${res.status}).`);
      },
      async uploadAsset(manifest, model, dryRun, thumbnail) {
        if (!tokenRef.current) throw new Error('Sem sessão autenticada.');
        const form = new FormData();
        form.append('manifest', manifest);
        form.append('model', model, 'model.glb');
        if (thumbnail && !dryRun) form.append('thumbnail', thumbnail, 'thumb.png');
        const res = await fetch(`/api/assets${dryRun ? '?dryRun=1' : ''}`, { method: 'POST', headers: { authorization: `Bearer ${tokenRef.current}` }, body: form });
        const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: string[] } & Omit<Extract<AssetUploadResult, { ok: true }>, 'ok'>;
        if (!res.ok) return { ok: false, message: data.error ?? `HTTP ${res.status}`, errors: data.errors ?? [] };
        return { ok: true, report: data.report, ...(data.prefab ? { prefab: data.prefab } : {}), ...(data.id ? { id: data.id, version: data.version! } : {}) };
      },
      async load() {
        const res = await call('GET');
        if (!res.ok) throw new Error(`Não foi possível carregar a cena (HTTP ${res.status}).`);
        return (await res.json()) as { manifest: SceneManifestV1; revision: number };
      },
      async publish(manifest, baseRevision, force) {
        const res = await call('PUT', { manifest, baseRevision, force });
        const data = (await res.json().catch(() => ({}))) as { revision?: number; error?: string; issues?: Array<{ path: string; message: string }> };
        if (res.ok && typeof data.revision === 'number') return { ok: true, revision: data.revision };
        return {
          ok: false,
          conflict: res.status === 409,
          message: data.error ?? `Falha ao publicar (HTTP ${res.status}).`,
          ...(data.issues ? { issues: data.issues } : {}),
        };
      },
    };
  }, [sceneId]);

  const session: Session = {
    mode: 'network',
    status,
    projected,
    viewer,
    userOptions,
    presence,
    selectUser: (id) => {
      setUserId(id);
      const url = new URL(location.href);
      url.searchParams.set('user', id);
      history.replaceState(null, '', url);
    },
    dispatch,
    log,
    payloadBytes,
    editor,
  };
  if (statusDetail) session.statusDetail = statusDetail;
  if (paratus) {
    session.scenes = paratus.scenes;
    session.sceneId = sceneId;
    session.selectScene = (id) => {
      if (!paratus.scenes.some((s) => s.sceneId === id)) return;
      setSceneId(id);
      const url = new URL(location.href);
      url.searchParams.set('scene', id);
      history.replaceState(null, '', url);
    };
    if (paratus.role === 'gm')
      session.createScene = async (name) => {
        const mesaId = currentMesaId();
        if (!mesaId) throw new Error('Sem mesa.');
        const made = await createCampaignScene(tokenRef.current ?? paratus.token, mesaId, name);
        setParatus((p) => (p ? { ...p, scenes: [...p.scenes, made] } : p));
        setSceneId(made.sceneId);
      };
  }
  return session;
}
