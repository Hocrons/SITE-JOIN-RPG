import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { worldToManifest } from '@vtt/world-core';
import { parseSceneManifest } from '@vtt/protocol';
import { buildSceneFromPlan } from '../scripts/scene-from-plan.js';

const example = () => JSON.parse(readFileSync(new URL('../scripts/examples/planta-exemplo.json', import.meta.url), 'utf8'));

describe('scene from a floor plan (skill cenario-de-imagem)', () => {
  it('builds a valid, importable scene with the editor builders', () => {
    const s = buildSceneFromPlan(example());
    const all = Object.values(s.entities);
    expect(s.floors).toHaveLength(2);
    expect(Object.values(s.regions).map((r) => [r.name, r.revealedTo])).toEqual(
      expect.arrayContaining([['Sala', 'all'], ['Cozinha', []], ['Quarto', []]]),
    );
    expect(new Set(all.map((e) => e.structure?.opening?.cut).filter(Boolean)).size).toBe(4); // 2 doors + 2 windows
    expect(all.some((e) => e.components.terrain?.difficult)).toBe(true);
    expect(all.find((e) => e.name === 'Vulto')?.gm.hidden).toBe(true);
    expect(parseSceneManifest(worldToManifest(s, 'Casa')).ok).toBe(true);
  });

  it('explains which plan item failed', () => {
    const p = example();
    p.floors[0].doors.push([50, 50]);
    expect(() => buildSceneFromPlan(p)).toThrow(/Porta 3/);
  });
});
