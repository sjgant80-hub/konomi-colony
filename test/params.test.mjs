import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANATOMY, MODEL } from '../kernel/params.mjs';
import { FIGURES, NO_ANT_CONNECTOME } from '../scripts/science.mjs';

const science = JSON.parse(readFileSync('data/science.json', 'utf8'));
// which verified figure stands behind each measured number the kernels use
const BEHIND = { WEDGES: 'cx-wedges', PB_GLOMERULI: 'cx-bridge', CLAWS: 'mb-claws', GLOM_PER_ODOUR: 'ant-sparse', KC_SPARSE_LO: 'mb-sparse', KC_SPARSE_HI: 'mb-sparse', TRAIL_HALF_LIFE_S: 'ant-trail', TRAIL_HALF_LIFE_PAPER_S: 'ant-trail' };
test('every measured number the kernels use has a figure behind it, and that figure was found in its source', () => {
  assert.deepEqual(Object.keys(ANATOMY).sort(), Object.keys(BEHIND).sort());
  for (const [key, id] of Object.entries(BEHIND)) { const f = science.figures.find((x) => x.id === id); assert.ok(f, `${key} → ${id}`); assert.equal(f.found, true); assert.match(f.doi, /^10\./); }
  assert.equal(ANATOMY.WEDGES, 16); assert.equal(ANATOMY.PB_GLOMERULI, 18); assert.equal(ANATOMY.CLAWS, 7); assert.equal(ANATOMY.GLOM_PER_ODOUR, 6);
  assert.equal(ANATOMY.KC_SPARSE_LO, 0.05); assert.equal(ANATOMY.KC_SPARSE_HI, 0.10); assert.equal(ANATOMY.TRAIL_HALF_LIFE_S, 540); assert.equal(ANATOMY.TRAIL_HALF_LIFE_PAPER_S, 180);
});
test('the science record lists every figure the script checks, all found, none added by hand', () => {
  assert.deepEqual(science.figures.map((f) => f.id).sort(), [...FIGURES.map((f) => f.id), NO_ANT_CONNECTOME.id].sort());
  for (const f of science.figures) { assert.equal(f.found, true, f.id); assert.ok(f.cite.length > 10 && f.says.length > 10 && f.figure.length > 3); }
  assert.match(science.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(science.figures.find((f) => f.id === 'ant-connectome').hits, 0);
  assert.equal(new Set(FIGURES.map((f) => f.id)).size, FIGURES.length);
});
test('the model numbers are frozen, and the ones that must be exact in f32 are', () => {
  assert.ok(Object.isFrozen(MODEL)); assert.ok(Object.isFrozen(ANATOMY));
  for (const k of ['ODOUR_MIN', 'GAP_EPS', 'W0', 'V0']) assert.equal(Math.fround(MODEL[k]), MODEL[k], k);
  assert.equal(MODEL.BL * MODEL.CELL_MM, 4); assert.equal(MODEL.FRAME_S, 0.1);
});
