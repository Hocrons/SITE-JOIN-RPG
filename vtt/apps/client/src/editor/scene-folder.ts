/**
 * "Importar pasta do cenário" (skill cenario-de-imagem): groups the files of a chosen folder into the scene file and
 * the asset packages (`assets/<id>/asset.json` + `model.glb`, optional `thumb.png`). Pure, so it is unit-tested.
 */
export interface FolderFile<F = File> {
  /** Path inside the chosen folder, with "/" (webkitRelativePath). */
  path: string;
  file: F;
  size: number;
}

export interface AssetPackage<F = File> {
  dir: string;
  manifest: F;
  model: F;
  thumb?: F;
}

export interface SceneFolder<F = File> {
  scene?: FolderFile<F>;
  assets: AssetPackage<F>[];
  problems: string[];
}

const MAX_THUMB_BYTES = 256 * 1024;

export function groupSceneFolder<F>(files: FolderFile<F>[]): SceneFolder<F> {
  const problems: string[] = [];
  const norm = files.map((f) => ({ ...f, path: f.path.replace(/\\/g, '/') }));
  const depth = (p: string) => p.split('/').length;
  const scenes = norm.filter((f) => /\.scene\.json$/i.test(f.path)).sort((a, b) => depth(a.path) - depth(b.path) || a.path.localeCompare(b.path));
  const top = scenes.filter((f) => depth(f.path) === depth(scenes[0]?.path ?? ''));
  if (scenes.length && top.length > 1) problems.push(`Mais de uma cena na pasta: ${top.map((f) => f.path).join(', ')}. Deixe só uma.`);

  const dirs = new Map<string, Partial<Record<'manifest' | 'model' | 'thumb', FolderFile<F>>>>();
  for (const f of norm) {
    const i = f.path.lastIndexOf('/');
    const dir = i < 0 ? '' : f.path.slice(0, i);
    const name = f.path.slice(i + 1).toLowerCase();
    const key = name === 'asset.json' ? 'manifest' : name === 'model.glb' ? 'model' : name === 'thumb.png' ? 'thumb' : undefined;
    if (!key) continue;
    dirs.set(dir, { ...dirs.get(dir), [key]: f });
  }
  const assets: AssetPackage<F>[] = [];
  for (const [dir, d] of [...dirs].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (!d.manifest && !d.model) continue;
    if (!d.manifest || !d.model) {
      problems.push(`${dir || 'raiz'}: falta ${d.manifest ? 'model.glb' : 'asset.json'}; modelo ignorado.`);
      continue;
    }
    assets.push({ dir, manifest: d.manifest.file, model: d.model.file, ...(d.thumb && d.thumb.size <= MAX_THUMB_BYTES ? { thumb: d.thumb.file } : {}) });
  }
  return { ...(top.length === 1 ? { scene: top[0] } : {}), assets, problems };
}
