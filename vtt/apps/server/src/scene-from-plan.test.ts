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
    const by = (name: string) => all.find((e) => e.name === name)!;
    expect(by('Cachorro')).toMatchObject({ kind: 'character', gm: { hidden: false }, components: { creature: { size: 'pequeno' } } });
    expect(by('Aberração')).toMatchObject({ gm: { hidden: true }, components: { creature: { size: 'grande', sense: 'escuro' } } });
    expect(by('Aberração').visual).toMatchObject({ shape: 'creature', size: [2.2, 3, 2.2] });
    expect(by('Vulto').gm.notes).toBe('Ataca se a luz apagar.');
    expect(by('Dona Cida (NPC)').controlledBy ?? []).toEqual([]);
    expect(parseSceneManifest(worldToManifest(s, 'Casa')).ok).toBe(true);
  });

  it('explains which plan item failed', () => {
    const p = example();
    p.floors[0].doors.push([50, 50]);
    expect(() => buildSceneFromPlan(p)).toThrow(/Porta 3/);
  });
});
