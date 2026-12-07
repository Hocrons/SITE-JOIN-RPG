import { z } from 'zod';
import { ASSET_CATEGORIES, type AssetManifestV1 } from '@vtt/world-core';

/** `asset.v1` (docs/specs/ASSET_PIPELINE.md). Untrusted upload input: strict, bounded, no executable content. */
export const MAX_ASSET_MANIFEST_BYTES = 64 * 1024;
export const MAX_ASSET_GLB_BYTES = 32 * 1024 * 1024;

const finite = z.number().finite();
const text = (max: number) => z.string().max(max);
const nodeName = z.string().min(1).max(128).regex(/^[A-Za-z0-9_.-]+$/, 'Nome de nó: use letras, números, _ . -');
const slots = z.object({ slots: z.array(text(64).min(1)).min(1).max(16), coveredBy: z.array(nodeName).min(1).max(16).optional() }).strict();
const inspectable = z.object({ title: text(200), description: text(4000) }).strict();
const lockable = z.object({ locked: z.boolean() }).strict();

/** Relative `.glb` path inside the asset package: no absolute paths, URLs, backslashes or `..` segments. */
export const safeAssetPath = z
  .string()
  .min(5)
  .max(200)
  .refine((p) => /^[A-Za-z0-9_.\/-]+\.glb$/i.test(p) && !p.startsWith('/') && !p.split('/').some((s) => s === '..' || s === '.' || s === ''), {
    message: 'Arquivo deve ser um caminho relativo .glb, sem "..", "/" inicial ou URL.',
  });

export const assetManifestSchema = z
  .object({
    format: z.literal('asset.v1'),
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{2,63}$/, 'Id: 3–64 caracteres a-z, 0-9 e hífen.'),
    name: text(200).min(1),
    category: z.enum(ASSET_CATEGORIES as unknown as [string, ...string[]]),
    file: safeAssetPath,
    dimensions: z.tuple([z.number().gt(0).max(500), z.number().gt(0).max(500), z.number().gt(0).max(500)]),
    license: z
      .object({
        id: z.string().regex(/^(LicenseRef-[A-Za-z0-9.-]+|[A-Za-z0-9.+-]+)$/, 'Licença: id SPDX (ex.: CC0-1.0) ou LicenseRef-own'),
        author: text(200).min(1),
        source: z.string().url().max(500).optional(),
        generator: text(100).optional(),
        notes: text(1000).optional(),
      })
      .strict(),
    parts: z
      .array(
        z
          .object({
            node: nodeName,
            name: text(200).min(1),
            openable: z.object({ motion: z.enum(['hinge', 'slide']), axis: z.tuple([finite, finite, finite]), openAmount: finite }).strict().optional(),
            lockable: lockable.optional(),
            container: slots.optional(),
            inspectable: inspectable.optional(),
          })
          .strict(),
      )
      .max(32)
      .optional(),
    root: z.object({ container: slots.optional(), inspectable: inspectable.optional(), lockable: lockable.optional() }).strict().optional(),
  })
  .strict();

type _Compat = z.infer<typeof assetManifestSchema> extends Omit<AssetManifestV1, 'category'> ? true : never;
const _compat: _Compat = true;
void _compat;

export type AssetManifestParse = { ok: true; manifest: AssetManifestV1 } | { ok: false; issues: { path: string; message: string }[] };

/** Validates an untrusted `asset.json` value. Never throws. */
export function parseAssetManifest(input: unknown): AssetManifestParse {
  const r = assetManifestSchema.safeParse(input);
  if (!r.success) return { ok: false, issues: r.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })) };
  return { ok: true, manifest: r.data as AssetManifestV1 };
}
