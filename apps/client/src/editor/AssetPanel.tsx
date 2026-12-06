import { useCallback, useEffect, useState } from 'react';
import type { AssetReport, PrefabV1 } from '@vtt/world-core';
import type { AssetSummary, EditorBackend } from '../session/types';
import { t } from '../ui/strings';
import { AssetWizard } from './AssetWizard';
import { Thumb } from './Thumb';

interface AssetPanelProps {
  backend: EditorBackend;
  onLog(ok: boolean, text: string): void;
  /** A prefab was created from an asset: the prefab library should refresh. */
  onPrefabSaved(): void;
  onPlace(prefab: PrefabV1): void;
}

type Check = { ok: true; report: AssetReport } | { ok: false; message: string; errors: string[] };

/** Server validation result: errors (blocking) or report with warnings. */
export function CheckView({ check }: { check: Check }) {
  if (!check.ok) {
    return (
      <ul className="asset-errors" role="alert">
        <li>
          <strong>{check.message}</strong>
        </li>
        {check.errors.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    );
  }
  const r = check.report;
  return (
    <div className="asset-report">
      <p>{t.assets.reportLine(r.triangles, r.nodes.length, r.materials, r.bytes)}</p>
      <p className="hint">
        {t.assets.nodes}: {r.nodes.map((n) => n.name).join(', ')}
      </p>
      {r.warnings.length === 0 ? (
        <p className="ok">{t.assets.noWarnings}</p>
      ) : (
        <ul className="asset-warnings">
          {r.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Asset library (M4, docs/specs/ASSET_PIPELINE.md): import GLB + asset.json, validate, store, make prefab, place. */
export function AssetPanel({ backend, onLog, onPrefabSaved, onPlace }: AssetPanelProps) {
  const [items, setItems] = useState<AssetSummary[] | null>(null);
  const [manifest, setManifest] = useState<File | null>(null);
  const [model, setModel] = useState<File | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [wizard, setWizard] = useState(false);

  const refresh = useCallback(() => {
    backend.listAssets().then(setItems).catch((err: unknown) => onLog(false, errText(err)));
  }, [backend, onLog]);
  useEffect(refresh, [refresh]);

  const send = async (dryRun: boolean) => {
    if (!manifest || !model) return;
    setBusy(true);
    try {
      const r = await backend.uploadAsset(await manifest.text(), model, dryRun);
      setCheck(r);
      if (r.ok && !dryRun) {
        onLog(true, t.assets.stored(r.id ?? '?', r.version ?? 0));
        setManifest(null);
        setModel(null);
        setCheck(null);
        refresh();
      } else if (!r.ok) onLog(false, r.message);
    } catch (err) {
      onLog(false, errText(err));
    } finally {
      setBusy(false);
    }
  };

  const toPrefab = async (a: AssetSummary, place: boolean) => {
    try {
      const { prefab } = await backend.getAsset(a.id, a.version);
      if (place) return onPlace(prefab);
      const version = await backend.savePrefab(prefab.id, prefab.name, prefab.entities);
      const png = await backend.assetThumbBlob(a.id, a.version).catch(() => null);
      if (png) await backend.savePrefabThumb(prefab.id, png).catch(() => undefined);
      onLog(true, t.assets.prefabSaved(prefab.name, version));
      onPrefabSaved();
    } catch (err) {
      onLog(false, errText(err));
    }
  };

  return (
    <section className="assets">
      <h3>{t.assets.title}</h3>
      <button onClick={() => setWizard(true)}>{t.wizard.open}</button>
      {wizard && <AssetWizard backend={backend} onLog={onLog} onClose={() => setWizard(false)} onStored={refresh} />}
      <details className="asset-import">
        <summary>{t.assets.import}</summary>
        <label className="text-field">
          {t.assets.manifestFile}
          <input type="file" accept=".json,application/json" onChange={(e) => (setManifest(e.target.files?.[0] ?? null), setCheck(null))} />
        </label>
        <label className="text-field">
          {t.assets.modelFile}
          <input type="file" accept=".glb,model/gltf-binary" onChange={(e) => (setModel(e.target.files?.[0] ?? null), setCheck(null))} />
        </label>
        <p className="btn-row">
          <button disabled={!manifest || !model || busy} onClick={() => void send(true)}>
            {t.assets.validate}
          </button>
          <button disabled={!check?.ok || busy} onClick={() => void send(false)}>
            {t.assets.upload}
          </button>
        </p>
        {check && <CheckView check={check} />}
        <p className="hint">{t.assets.importHint}</p>
      </details>
      {items === null ? (
        <p className="hint">…</p>
      ) : items.length === 0 ? (
        <p className="hint">{t.assets.empty}</p>
      ) : (
        <ul className="prefab-list">
          {items.map((a) => (
            <li key={a.id}>
              <span className="thumb-name" title={t.assets.summaryTitle(a.category, a.triangles, a.warnings)}>
                <Thumb backend={backend} kind="asset" id={a.id} version={a.version} />
                {a.name} <em className="hint">v{a.version}</em>
              </span>
              <span className="btn-row">
                <button onClick={() => void toPrefab(a, true)}>{t.editor.place}</button>
                <button onClick={() => void toPrefab(a, false)}>{t.assets.makePrefab}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
