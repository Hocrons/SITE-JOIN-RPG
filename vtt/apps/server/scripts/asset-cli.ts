// Asset package CLI (VTT-044, docs/specs/ASSET_PIPELINE.md). Same checks as the server upload. Never edits sources.
//   pnpm asset validate <pasta> [--json]
//   pnpm asset optimize <pasta> <pasta-de-saída> [--dry-run] [--texturas=<px>|--sem-limite-textura] [--sem-meshopt] [--ktx2]
import { resolve } from 'node:path';
import { validateAssetDir } from '../src/asset-validate.js';
import { optimizeAssetDir } from '../src/asset-optimize.js';

const args = process.argv.slice(2).filter((a) => a !== '--');
const flags = new Set(args.filter((a) => a.startsWith('--')));
const texPx = Number(args.find((a) => a.startsWith('--texturas='))?.split('=')[1]) || undefined;
const [cmd, ...rest] = args.filter((a) => !a.startsWith('--'));
// pnpm runs this from apps/server; resolve user paths against the directory the command was typed in.
const base = process.env.INIT_CWD ?? process.cwd();
const path = (p: string | undefined) => (p ? resolve(base, p) : undefined);
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

function usage(): never {
  console.error('Uso:\n  pnpm asset validate <pasta> [--json]\n  pnpm asset optimize <pasta> <saída> [--dry-run] [--texturas=<px>|--sem-limite-textura] [--sem-meshopt] [--ktx2]');
  process.exit(2);
}

if (cmd === 'validate') {
  const dir = path(rest[0]) ?? usage();
  const r = await validateAssetDir(dir);
  if (flags.has('--json')) console.log(JSON.stringify(r.ok ? { ok: true, manifest: r.manifest, report: r.report } : r, null, 2));
  else if (r.ok) {
    const rep = r.report;
    console.log(`✔ ${r.manifest.id} (${r.manifest.name}) — válido`);
    console.log(`  ${rep.triangles} triângulos · ${rep.nodes.length} nós · ${rep.materials} materiais · ${kb(rep.bytes)}`);
    console.log(`  peças: ${(r.manifest.parts ?? []).map((p) => `${p.node}→${p.name}`).join(', ') || 'nenhuma'}`);
    for (const w of rep.warnings) console.log(`  ⚠ ${w}`);
  } else {
    console.error('✘ inválido');
    for (const e of r.errors) console.error(`  - ${e}`);
  }
  process.exit(r.ok ? 0 : 1);
} else if (cmd === 'optimize') {
  const src = path(rest[0]) ?? usage();
  const out = path(rest[1]) ?? usage();
  const r = await optimizeAssetDir(src, out, flags.has('--dry-run'), {
    maxTexture: flags.has('--sem-limite-textura') ? false : texPx,
    meshopt: !flags.has('--sem-meshopt'),
    ktx2: flags.has('--ktx2'),
  });
  if (!r.ok) {
    for (const e of r.errors) console.error(`✘ ${e}`);
    process.exit(1);
  }
  console.log(`${r.dryRun ? '(simulação) ' : ''}${kb(r.before.bytes)} → ${kb(r.after.bytes)} · triângulos ${r.before.triangles} → ${r.after.triangles}`);
  if (r.resized.length) console.log(`  texturas reduzidas: ${r.resized.join(', ')}`);
  if (r.ktx2) console.log(`  ${r.ktx2} textura(s) em KTX2 (compressão de GPU)`);
  console.log(r.dryRun ? 'Nada foi escrito.' : `Gravado em ${r.out} (origem intocada).`);
} else usage();
