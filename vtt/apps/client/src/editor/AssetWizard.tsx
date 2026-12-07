import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Bounds, OrbitControls } from '@react-three/drei';
import { Box3, Quaternion, Vector3, WebGLRenderer, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ktx2Loader } from '../scene/ktx2';
import { ASSET_CATEGORIES, glbHasExternalRefs, readGlbJson, type AssetCategory, type Vec3 } from '@vtt/world-core';
import type { AssetUploadResult, EditorBackend } from '../session/types';
import { t } from '../ui/strings';
import { buildManifest, defaultForm, guessPart, LICENSE_CHOICES, openTransform, sizeHints, type AxisChoice, type PartForm, type WizardForm, type WizardNode } from './asset-wizard';
import { CheckView } from './AssetPanel';
import { captureObject } from '../scene/capture';

interface Loaded {
  file: File;
  scene: Object3D;
  nodes: WizardNode[];
  /** Original local transforms, restored when the preview closes parts. */
  rest: Map<string, { position: Vector3; quaternion: Quaternion }>;
}

const nodeName = (o: Object3D): string => (o.userData.name as string | undefined) ?? o.name;
const v3 = (v: Vector3): Vec3 => [v.x, v.y, v.z].map((n) => Math.round(n * 1000) / 1000 || 0) as Vec3;

/** Parses a local GLB in the browser for preview only. Refuses files that reference anything outside themselves. */
async function loadLocalGlb(file: File): Promise<Loaded | string> {
  const buf = await file.arrayBuffer();
  const json = readGlbJson(new Uint8Array(buf));
  if (!json) return t.wizard.notGlb;
  if (glbHasExternalRefs(json)) return t.wizard.externalRefs;
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    if (json.extensionsUsed?.includes('KHR_texture_basisu')) {
      // KTX2 needs a renderer to pick the GPU format once; this one is only for that.
      const probe = new WebGLRenderer();
      loader.setKTX2Loader(ktx2Loader(probe));
      probe.dispose();
      probe.forceContextLoss();
    }
    const gltf = await loader.parseAsync(buf, '');
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const nodes: WizardNode[] = [];
    const rest = new Map<string, { position: Vector3; quaternion: Quaternion }>();
    const walk = (o: Object3D, depth: number) => {
      // Only named glTF nodes (GLTFLoader also creates helper objects such as "Drawer_1" per primitive).
      const name = o.userData.name as string | undefined;
      if (o !== scene && name) {
        const size = new Box3().setFromObject(o).getSize(new Vector3());
        nodes.push({ name, depth, pivot: v3(o.getWorldPosition(new Vector3())), size: v3(size) });
        rest.set(name, { position: o.position.clone(), quaternion: o.quaternion.clone() });
      }
      for (const c of o.children) walk(c, o === scene ? 0 : depth + 1);
    };
    walk(scene, 0);
    return { file, scene, nodes, rest };
  } catch (err) {
    return `${t.wizard.notGlb} (${(err as Error).message.slice(0, 120)})`;
  }
}

/** Opens/closes the marked parts in the preview (assumes part parents are not rotated, the usual export). */
function poseParts(loaded: Loaded, parts: PartForm[], open: boolean): void {
  for (const [name, r] of loaded.rest) {
    let node: Object3D | undefined;
    loaded.scene.traverse((o) => {
      if (!node && nodeName(o) === name) node = o;
    });
    if (!node) continue;
    node.position.copy(r.position);
    node.quaternion.copy(r.quaternion);
    const part = open ? parts.find((p) => p.node === name) : undefined;
    if (!part) continue;
    const tr = openTransform(part);
    if (tr.rotate) node.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(...tr.rotate.axis), tr.rotate.angle));
    if (tr.translate) node.position.add(new Vector3(...tr.translate));
  }
}

/** Exposes a crop-around-the-model capture of the preview canvas (thumbnail, M4). */
function PreviewCapture({ target }: { target: { current: ((o: Object3D) => Promise<Blob | null>) | null } }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    target.current = (o) => captureObject(gl, scene, camera, o);
    return () => {
      target.current = null;
    };
  }, [gl, scene, camera, target]);
  return null;
}

const AXES: AxisChoice[] = ['x', 'y', 'z', '-x', '-y', '-z'];

/** Import wizard (VTT-043): GLB only → preview, parts, behaviors, license → server validation → library. */
export function AssetWizard({ backend, onClose, onStored, onLog }: { backend: EditorBackend; onClose(): void; onStored(): void; onLog(ok: boolean, text: string): void }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<WizardForm | null>(null);
  const [open, setOpen] = useState(false);
  const [check, setCheck] = useState<AssetUploadResult | null>(null);
  const [busy, setBusy] = useState(false);
  const captureRef = useRef<((o: Object3D) => Promise<Blob | null>) | null>(null);

  const set = (patch: Partial<WizardForm>) => (setForm((f) => (f ? { ...f, ...patch } : f)), setCheck(null));
  const setPart = (node: string, patch: Partial<PartForm>) => set({ parts: form!.parts.map((p) => (p.node === node ? { ...p, ...patch } : p)) });
  const togglePart = (node: string, on: boolean) =>
    set({
      parts: on
        ? [...form!.parts, { node, ...(guessPart(node) ?? { name: node, motion: 'hinge' as const, axis: 'y' as const, amount: -90, container: false, locked: false }) }]
        : form!.parts.filter((p) => p.node !== node),
    });

  useEffect(() => {
    if (loaded && form) poseParts(loaded, form.parts, open);
  }, [loaded, form, open]);

  const pick = async (file: File | undefined) => {
    setLoaded(null);
    setForm(null);
    setCheck(null);
    setLoadError(null);
    if (!file) return;
    const r = await loadLocalGlb(file);
    if (typeof r === 'string') return setLoadError(r);
    setLoaded(r);
    setForm(defaultForm(file.name, r.nodes, v3(new Box3().setFromObject(r.scene).getSize(new Vector3()))));
  };

  const manifestJson = useMemo(() => (form ? JSON.stringify(buildManifest(form), null, 2) : ''), [form]);
  const send = async (dryRun: boolean) => {
    if (!loaded || !form) return;
    setBusy(true);
    try {
      let thumb: Blob | null = null;
      if (!dryRun) {
        // Thumbnail of the closed model from the preview (needs preserveDrawingBuffer on that canvas).
        poseParts(loaded, form.parts, false);
        setOpen(false);
        thumb = (await captureRef.current?.(loaded.scene)) ?? null;
      }
      const r = await backend.uploadAsset(manifestJson, loaded.file, dryRun, thumb);
      setCheck(r);
      if (r.ok && !dryRun) {
        onLog(true, t.assets.stored(r.id ?? form.id, r.version ?? 0));
        onStored();
        onClose();
      }
    } catch (err) {
      onLog(false, err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([manifestJson], { type: 'application/json' }));
    a.download = 'asset.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="wizard-overlay" role="dialog" aria-label={t.wizard.title}>
      <div className="wizard">
        <header className="wizard-head">
          <h2>{t.wizard.title}</h2>
          <button onClick={onClose}>{t.wizard.close}</button>
        </header>
        <div className="wizard-body">
          <div className="wizard-preview">
            {loaded ? (
              <Canvas camera={{ position: [1.6, 1.4, 2.2], fov: 40 }} shadows>
                <PreviewCapture target={captureRef} />
                <color attach="background" args={['#16181c']} />
                <ambientLight intensity={0.8} />
                <directionalLight position={[3, 5, 4]} intensity={2} />
                <Bounds fit clip observe margin={1.8}>
                  <primitive object={loaded.scene} />
                </Bounds>
                <gridHelper args={[4, 16, '#555', '#333']} />
                <OrbitControls makeDefault />
              </Canvas>
            ) : (
              <p className="hint">{t.wizard.pickHint}</p>
            )}
          </div>
          <div className="wizard-form">
            <label className="text-field">
              {t.assets.modelFile}
              <input type="file" accept=".glb,model/gltf-binary" onChange={(e) => void pick(e.target.files?.[0])} />
            </label>
            {loadError && <p className="asset-errors" role="alert">{loadError}</p>}
            {form && loaded && (
              <>
                {sizeHints(form.dimensions).map((h) => (
                  <p key={h} className="asset-warnings">{h}</p>
                ))}
                <p className="hint">{t.wizard.size(form.dimensions)}</p>
                <label className="text-field">
                  {t.wizard.name}
                  <input value={form.name} onChange={(e) => set({ name: e.target.value })} />
                </label>
                <label className="text-field">
                  {t.wizard.id}
                  <input value={form.id} onChange={(e) => set({ id: e.target.value })} />
                </label>
                <label className="text-field">
                  {t.wizard.category}
                  <select value={form.category} onChange={(e) => set({ category: e.target.value as AssetCategory })}>
                    {ASSET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{t.wizard.categories[c]}</option>
                    ))}
                  </select>
                </label>
                <fieldset>
                  <legend>{t.wizard.license}</legend>
                  <label className="text-field">
                    {t.wizard.licenseId}
                    <input list="vtt-licenses" value={form.licenseId} onChange={(e) => set({ licenseId: e.target.value })} />
                    <datalist id="vtt-licenses">{LICENSE_CHOICES.map((l) => <option key={l} value={l} />)}</datalist>
                  </label>
                  <label className="text-field">
                    {t.wizard.author}
                    <input value={form.author} onChange={(e) => set({ author: e.target.value })} />
                  </label>
                  <label className="text-field">
                    {t.wizard.source}
                    <input value={form.source} placeholder="https://…" onChange={(e) => set({ source: e.target.value })} />
                  </label>
                  <label className="text-field">
                    {t.wizard.generator}
                    <input value={form.generator} placeholder="Blender, Meshy, Tripo…" onChange={(e) => set({ generator: e.target.value })} />
                  </label>
                </fieldset>
                <label className="check">
                  <input type="checkbox" checked={form.rootContainer} onChange={(e) => set({ rootContainer: e.target.checked })} /> {t.wizard.rootContainer}
                </label>
                <label className="text-field">
                  {t.wizard.description}
                  <textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
                </label>
                <fieldset>
                  <legend>{t.wizard.parts}</legend>
                  <p className="hint">{t.wizard.partsHint}</p>
                  <ul className="wizard-nodes">
                    {loaded.nodes.map((n) => {
                      const part = form.parts.find((p) => p.node === n.name);
                      return (
                        <li key={n.name} style={{ paddingLeft: n.depth * 12 }}>
                          <label className="check">
                            <input type="checkbox" aria-label={t.wizard.isPart(n.name)} checked={!!part} onChange={(e) => togglePart(n.name, e.target.checked)} /> <span className="mono">{n.name}</span>
                          </label>
                          {part && (
                            <div className="wizard-part">
                              <input aria-label={t.wizard.partName(n.name)} value={part.name} onChange={(e) => setPart(n.name, { name: e.target.value })} />
                              <select aria-label={t.wizard.motion(n.name)} value={part.motion} onChange={(e) => setPart(n.name, { motion: e.target.value as PartForm['motion'], amount: e.target.value === 'slide' ? 0.3 : -90 })}>
                                <option value="hinge">{t.wizard.motions.hinge}</option>
                                <option value="slide">{t.wizard.motions.slide}</option>
                                <option value="none">{t.wizard.motions.none}</option>
                              </select>
                              {part.motion !== 'none' && (
                                <>
                                  <select aria-label={t.wizard.axis(n.name)} value={part.axis} onChange={(e) => setPart(n.name, { axis: e.target.value as AxisChoice })}>
                                    {AXES.map((a) => <option key={a} value={a}>{a.toUpperCase()}</option>)}
                                  </select>
                                  <input
                                    type="number"
                                    step={part.motion === 'hinge' ? 5 : 0.05}
                                    aria-label={t.wizard.amount(n.name, part.motion)}
                                    value={part.amount}
                                    onChange={(e) => setPart(n.name, { amount: Number(e.target.value) })}
                                  />
                                </>
                              )}
                              <label className="check">
                                <input type="checkbox" checked={part.container} onChange={(e) => setPart(n.name, { container: e.target.checked })} /> {t.wizard.partContainer}
                              </label>
                              <label className="check">
                                <input type="checkbox" checked={part.locked} onChange={(e) => setPart(n.name, { locked: e.target.checked })} /> {t.wizard.partLocked}
                              </label>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <button aria-pressed={open} disabled={form.parts.length === 0} onClick={() => setOpen((o) => !o)}>
                    {open ? t.wizard.closeParts : t.wizard.testOpen}
                  </button>
                </fieldset>
                <p className="btn-row">
                  <button disabled={busy} onClick={() => void send(true)}>{t.assets.validate}</button>
                  <button disabled={busy || !check?.ok} onClick={() => void send(false)}>{t.assets.upload}</button>
                  <button onClick={download}>{t.wizard.download}</button>
                </p>
                {check && <CheckView check={check} />}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
