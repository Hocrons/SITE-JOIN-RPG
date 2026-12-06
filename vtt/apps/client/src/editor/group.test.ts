import { describe, expect, it } from 'vitest';
import { applyEdit, createSampleHouse } from '@vtt/world-core';
import { groupRemoveOp, groupTransformOp } from './group';

describe('group edits (VTT-031b)', () => {
  it('translates and rotates others rigidly around the primary', () => {
    const s = createSampleHouse();
    const cab = s.entities['cabinet-1']!.transform.position;
    const desk = s.entities['desk']!.transform.position;
    // pure translation
    let op = groupTransformOp(s, 'cabinet-1', ['desk'], [cab[0] - 1, 0, cab[2]], s.entities['cabinet-1']!.transform.rotation[1]);
    let r = applyEdit(s, op as never);
    if (!r.ok) throw new Error(r.message);
    expect(r.state.entities['desk']!.transform.position[0]).toBeCloseTo(desk[0] - 1);
    // 180° rotation in place: other object mirrors around the primary
    op = groupTransformOp(s, 'cabinet-1', ['desk'], cab, s.entities['cabinet-1']!.transform.rotation[1] + Math.PI);
    r = applyEdit(s, op as never);
    if (!r.ok) throw new Error(r.message);
    const d = r.state.entities['desk']!.transform.position;
    expect(d[0]).toBeCloseTo(2 * cab[0] - desk[0]);
    expect(d[2]).toBeCloseTo(2 * cab[2] - desk[2]);
    expect(Math.abs(r.state.entities['desk']!.transform.rotation[1])).toBeCloseTo(Math.PI);
  });

  it('moved members take the region under them; group delete is one batch', () => {
    const s = createSampleHouse();
    const op = groupTransformOp(s, 'table-sala', ['desk'], [3.5, 0, 2], 0); // table into the hidden kitchen
    const r = applyEdit(s, op as never);
    if (!r.ok) throw new Error(r.message);
    expect(r.state.entities['table-sala']!.regionId).toBe('r-cozinha');
    const del = applyEdit(s, groupRemoveOp(['table-sala', 'desk']));
    expect(del.ok && !del.state.entities['desk'] && !del.state.entities['table-sala']).toBe(true);
  });
});
