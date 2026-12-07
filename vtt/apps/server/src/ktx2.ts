import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import type { Document } from '@gltf-transform/core';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import { getTextureColorSpace, listTextureSlots } from '@gltf-transform/functions';

/**
 * GPU-compressed textures (KTX2/Basis, KHR_texture_basisu; desktop plan phase 3) through KTX-Software's `toktx`
 * on the authoring machine (never on the GM's server). The browser transcodes them to the GPU's native format
 * (BC/ETC/ASTC), so a texture takes ~4–8× less GPU memory than the same JPEG/PNG and uploads without decoding.
 * Normal maps: UASTC + zstd (ETC1S blocks show as dents in the lighting). Everything else (color in sRGB, ORM
 * linear): ETC1S, about the size of the JPEG.
 */
export function findToktx(): { bin: string; env: NodeJS.ProcessEnv } | null {
  const candidates: string[] = [];
  if (process.env.VTT_TOKTX) candidates.push(process.env.VTT_TOKTX);
  for (const dir of (process.env.PATH ?? '').split(delimiter)) if (dir) candidates.push(join(dir, 'toktx'));
  const opt = join(homedir(), '.local', 'opt');
  if (existsSync(opt))
    for (const d of readdirSync(opt).filter((n) => n.startsWith('ktx-software')).sort().reverse()) candidates.push(join(opt, d, 'bin', 'toktx'));
  const bin = candidates.find((c) => existsSync(c));
  if (!bin) return null;
  const lib = join(dirname(bin), '..', 'lib'); // release archives ship libktx next to the tools
  const env = { ...process.env, LD_LIBRARY_PATH: [lib, process.env.LD_LIBRARY_PATH].filter(Boolean).join(delimiter) };
  return { bin, env };
}

/** Converts every PNG/JPEG texture to KTX2 in place (sharp writes the PNG that toktx reads). Returns the count. */
export async function texturesToKtx2(doc: Document, tool: NonNullable<ReturnType<typeof findToktx>>): Promise<number> {
  const sharp = (await import('sharp')).default;
  const work = mkdtempSync(join(tmpdir(), 'vtt-ktx2-'));
  let n = 0;
  try {
    for (const tex of doc.getRoot().listTextures()) {
      const mime = tex.getMimeType();
      if (mime !== 'image/png' && mime !== 'image/jpeg') continue;
      const src = join(work, `t${n}.png`);
      const out = join(work, `t${n}.ktx2`);
      writeFileSync(src, await sharp(tex.getImage()!).png().toBuffer());
      const srgb = getTextureColorSpace(tex) === 'srgb';
      const normal = listTextureSlots(tex).includes('normalTexture');
      const space = srgb ? ['--assign_oetf', 'srgb'] : ['--assign_oetf', 'linear', '--assign_primaries', 'none'];
      const args = normal
        ? ['--t2', '--encode', 'uastc', '--uastc_quality', '2', '--zcmp', '18', '--genmipmap', ...space, out, src]
        : ['--t2', '--encode', 'etc1s', '--clevel', '2', '--qlevel', '192', '--genmipmap', ...space, out, src];
      execFileSync(tool.bin, args, { env: tool.env, stdio: ['ignore', 'ignore', 'pipe'] });
      tex.setImage(new Uint8Array(readFileSync(out))).setMimeType('image/ktx2');
      const uri = tex.getURI();
      if (uri) tex.setURI(uri.replace(/\.(png|jpe?g)$/i, '.ktx2'));
      n++;
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  if (n) doc.createExtension(KHRTextureBasisu).setRequired(true);
  return n;
}
