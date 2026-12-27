import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, census, totals, levelOf, parent } from '../kernel/expand.mjs';

test('EXPAND walks the cube of cubes: 1, 8, 64, 512, 4096 brains', () => {
  assert.deepEqual([...LEVELS], [1, 8, 64, 512, 4096]);
  for (let l = 1; l < LEVELS.length; l++) assert.equal(LEVELS[l], LEVELS[l - 1] * 8);
  assert.deepEqual(LEVELS.map(levelOf), [0, 1, 2, 3, 4]);
  for (const n of [0, 2, 9, 4095, '8', null]) assert.equal(levelOf(n), -1);
});
test('census: one brain, counted part by part (512 Kenyon cells per calyx)', () => {
  const c = census(512);
  assert.equal(c.neurons, 1189); assert.equal(c.synapses, 20832);
  const by = Object.fromEntries(c.parts.map((p) => [p.name, p]));
  assert.equal(by['compass wedge units (E-PG)'].neurons, 16);
  assert.equal(by['shift units, left and right (P-EN)'].neurons, 32);
  assert.equal(by['global inhibitory unit'].neurons, 1);
  assert.equal(by['home-vector memory columns'].neurons, 16);
  assert.equal(by['steering units, left and right (PFL3)'].neurons, 32);
  assert.equal(by['glomeruli, two antennae'].neurons, 60);
  assert.equal(by['Kenyon cells, two calyces'].neurons, 1024);
  assert.equal(by['APL inhibitory neurons'].neurons, 2); assert.equal(by['output neurons (MBON)'].neurons, 4); assert.equal(by['dopamine neurons'].neurons, 2);
  assert.equal(by['wedge to wedge excitation'].synapses, 112);
  assert.equal(by['claws: glomerulus to Kenyon cell'].synapses, 2 * 512 * 7);
  assert.equal(by['block inhibition between Kenyon cells'].synapses, 2 * 512 * 8);
  assert.equal(by['Kenyon cell to output neuron'].synapses, 2048);
  assert.equal(by['dopamine onto those synapses (the ones that learn)'].synapses, 1024);
  for (const p of c.parts) assert.ok((p.neurons > 0) !== (p.synapses > 0), p.name);      // a part is either cells or connections
  assert.equal(c.parts.reduce((a, p) => a + p.neurons, 0), c.neurons);
  assert.equal(c.parts.reduce((a, p) => a + p.synapses, 0), c.synapses);
});
test('census scales with the layer and refuses a layer that is not a cube of cubes', () => {
  assert.equal(census(64).neurons, 165 + 128); assert.equal(census(64).synapses, 352 + 40 * 64);
  assert.equal(census(8).neurons, 165 + 16); assert.equal(census(4096).synapses, 352 + 40 * 4096);
  for (const bad of [0, 7, 100, '512', null, NaN]) assert.equal(census(bad), null);
});
test('totals: brains, units and connections at each level, and the edge of the cube of brains', () => {
  assert.deepEqual(totals(0, 512), { brains: 1, neurons: 1189, synapses: 20832, side: 1 });
  assert.deepEqual(totals(2, 512), { brains: 64, neurons: 76096, synapses: 1333248, side: 4 });
  assert.deepEqual(totals(4, 512), { brains: 4096, neurons: 4870144, synapses: 85327872, side: 16 });
  for (let l = 0; l < 5; l++) assert.equal(totals(l, 512).side ** 3, totals(l, 512).brains);
  for (const bad of [[-1, 512], [5, 512], [1.5, 512], ['2', 512], [2, 100], [null, 512]]) assert.equal(totals(...bad), null);
});
test('parent: eight siblings fold into one brain of the cube above', () => {
  for (let a = 0; a < 64; a++) assert.equal(parent(a), Math.floor(a / 8));
  assert.equal(parent(0), 0); assert.equal(parent(7), 0); assert.equal(parent(8), 1); assert.equal(parent(4095), 511);
  for (const bad of [-1, 1.5, NaN, '8', null]) assert.equal(parent(bad), -1);
});
