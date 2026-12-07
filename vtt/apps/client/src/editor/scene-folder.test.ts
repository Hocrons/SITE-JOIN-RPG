import { describe, expect, it } from 'vitest';
import { groupSceneFolder } from './scene-folder';

const f = (path: string, size = 10) => ({ path, file: path, size });

describe('scene folder import', () => {
  it('finds the scene and every complete model package', () => {
    const r = groupSceneFolder([
      f('casa/casa.scene.json'),
      f('casa/planta.json'),
      f('casa/assets/mesa/asset.json'),
      f('casa/assets/mesa/model.glb'),
      f('casa/assets/mesa/thumb.png'),
      f('casa/assets/vulto/asset.json'),
      f('casa/assets/vulto/model.glb'),
      f('casa/assets/vulto/thumb.png', 999_999),
      f('casa/assets/quebrado/asset.json'),
      f('casa/blender/mesa.py'),
    ]);
    expect(r.scene?.path).toBe('casa/casa.scene.json');
    expect(r.assets.map((a) => [a.dir, !!a.thumb])).toEqual([
      ['casa/assets/mesa', true],
      ['casa/assets/vulto', false],
    ]);
    expect(r.problems).toEqual(['casa/assets/quebrado: falta model.glb; modelo ignorado.']);
  });

  it('accepts a folder of models only; explains an ambiguous scene', () => {
    expect(groupSceneFolder([f('x/m/asset.json'), f('x/m/model.glb')])).toMatchObject({ assets: [{ dir: 'x/m' }], problems: [] }); // models only
    expect(groupSceneFolder([f('x/a.scene.json'), f('x/b.scene.json'), f('x/old/c.scene.json')]).problems[0]).toMatch(/Mais de uma/);
  });
});
