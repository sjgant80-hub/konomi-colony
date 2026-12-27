import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAWS, PER_ODOUR, ODOURS, LINES, LADEN, UNLADEN, SLOTS, okK, glomeruli, clawTable, kenyon, readout, lattice } from '../kernel/mushroom.mjs';
import { MODEL, ANATOMY } from '../kernel/params.mjs';
import { uni } from '../kernel/dice.mjs';

const lines = (odours, laden) => { const g = new Float32Array(LINES); glomeruli(g, Float32Array.from(odours), laden); return g; };

test('the layer is built on the measured anatomy', () => {
  assert.equal(CLAWS, ANATOMY.CLAWS); assert.equal(CLAWS, 7);
  assert.equal(PER_ODOUR, ANATOMY.GLOM_PER_ODOUR); assert.equal(PER_ODOUR, 6);
  assert.equal(ODOURS, 5); assert.equal(LINES, 32); assert.equal(LADEN, 30); assert.equal(UNLADEN, 31); assert.equal(SLOTS, 36);
});
test('okK: a cube of cubes is 8, 64, 512 or 4096 cells and nothing else', () => {
  for (const K of [8, 64, 512, 4096]) assert.equal(okK(K), true);
  for (const K of [0, 1, 7, 9, 63, 65, 216, 511, 513, 1024, 4095, 4097, 32768, -8, 8.5, NaN, Infinity, '8', null, undefined, {}, [], 8n]) assert.equal(okK(K), false);
});
test('glomeruli: six per odour, each needing 3.2 times more than the last, and a sensory floor', () => {
  const g = lines([0.02, 0, 0, 0, 0], false);
  assert.ok(Math.abs(g[0] - 0.5) < 1e-6);                                 // the faintest glomerulus half-fires at K0
  assert.ok(Math.abs(g[1] - 0.02 / (0.02 + 0.064)) < 1e-6);
  assert.ok(Math.abs(g[5] - 0.02 / (0.02 + 0.02 * 3.2 ** 5)) < 1e-6);
  for (let i = 6; i < 30; i++) assert.equal(g[i], 0);
  assert.equal(g[LADEN], 0); assert.equal(g[UNLADEN], 1);
  const l = lines([0, 0, 0, 0, 0], true); assert.equal(l[LADEN], 1); assert.equal(l[UNLADEN], 0);
  const second = lines([0, 5, 0, 0, 0], false); assert.equal(second[0], 0); assert.ok(second[6] > 0.99); assert.ok(second[11] > second[12 - 12 + 0]);
  const last = lines([0, 0, 0, 0, 1], false); assert.ok(last[24] > 0.9 && last[29] < 0.2); assert.equal(last[23], 0);
});
test('glomeruli: below the floor nothing is smelled; at it, something is; the count returned is odours smelled', () => {
  const g = new Float32Array(LINES);
  assert.equal(glomeruli(g, Float32Array.from([MODEL.ODOUR_MIN, 0, 0, 0, 0]), false), 1);
  assert.ok(g[0] > 0);
  assert.equal(glomeruli(g, Float32Array.from([MODEL.ODOUR_MIN * 0.99, 0, 0, 0, 0]), false), 0);
  assert.equal(g[0], 0);
  assert.equal(glomeruli(g, Float32Array.from([1, 1, 1, 1, 1]), false), 5);
  assert.equal(glomeruli(g, Float32Array.from([1, 0, 1, 0, 0]), true), 2);
  assert.equal(glomeruli(g, Float32Array.from([-3, NaN, 0, 0, 0]), false), 0);
  assert.equal(g[0], 0); assert.equal(g[6], 0);
});
test('glomeruli: laden is only the boolean true, and a bad buffer writes nothing', () => {
  for (const notTrue of [1, 'true', {}, [], null, undefined, 0, false]) { const g = lines([0, 0, 0, 0, 0], notTrue); assert.equal(g[LADEN], 0); assert.equal(g[UNLADEN], 1); }
  const keep = new Float32Array(LINES).fill(7), od = new Float32Array(ODOURS);
  for (const bad of [[null, od, false], [keep.subarray(0, 31), od, false], [keep, null, false], [keep, new Float32Array(4), false], [keep, [1, 1, 1, 1, 1], false]]) assert.equal(glomeruli(...bad), 0);
  assert.deepEqual([...keep], new Array(LINES).fill(7));
  const longer = new Float32Array(40), six = new Float32Array(6).fill(1);
  assert.equal(glomeruli(longer, six, false), 5);                         // longer buffers are read for what is needed
});
test('claws: seven per cell, drawn by the genome dice, a state line as often as three glomeruli', () => {
  const t = clawTable(512, 12345);
  assert.equal(t.length, 512 * 7);
  const hist = new Array(LINES).fill(0); for (const line of t) { assert.ok(line < LINES); hist[line]++; }
  const perSlot = (512 * 7) / SLOTS;
  for (let i = 0; i < 30; i++) assert.ok(hist[i] > perSlot * 0.6 && hist[i] < perSlot * 1.45, `line ${i}: ${hist[i]}`);
  assert.ok(hist[LADEN] > 3 * perSlot * 0.75 && hist[LADEN] < 3 * perSlot * 1.25);
  assert.ok(hist[UNLADEN] > 3 * perSlot * 0.75 && hist[UNLADEN] < 3 * perSlot * 1.25);
  assert.deepEqual([...clawTable(512, 12345)], [...t]);
  assert.notDeepEqual([...clawTable(512, 12346)], [...t]);
  for (let k = 0; k < 8; k++) for (let c = 0; c < 7; c++) {
    const slot = Math.floor(uni(99, k, c, 11) * SLOTS), want = slot < 30 ? slot : slot < 33 ? LADEN : UNLADEN;
    assert.equal(clawTable(8, 99)[k * 7 + c], want);
  }
  assert.equal(clawTable(8, 99).length, 56);
  for (const bad of [7, 0, 100, NaN, '8', null]) assert.equal(clawTable(bad, 1), null);
});
test('claws: the slot boundaries are exact (slot 29 is the last glomerulus, 30-32 laden, 33-35 unladen)', () => {
  // find dice draws that land on each boundary slot and check the line they give
  const seen = {};
  for (let key = 1; key < 400 && Object.keys(seen).length < 6; key++) {
    const t = clawTable(8, key);
    for (let k = 0; k < 8; k++) for (let c = 0; c < 7; c++) { const slot = Math.floor(uni(key, k, c, 11) * SLOTS); if ([29, 30, 32, 33, 35].includes(slot)) seen[slot] = t[k * 7 + c]; }
  }
  assert.deepEqual(seen, { 29: 29, 30: LADEN, 32: LADEN, 33: UNLADEN, 35: UNLADEN });
});
test('kenyon: no cell fires in clean air, and 5 to 10 percent fire for any odour at any strength', () => {
  const K = 512, claws = clawTable(K, 12345), act = new Float32Array(K);
  assert.equal(kenyon(act, lines([0, 0, 0, 0, 0], false), claws, K), 0);
  assert.deepEqual([...act], new Array(K).fill(0));
  assert.equal(kenyon(act, lines([0, 0, 0, 0, 0], true), claws, K), 0);
  for (const [od, laden] of [[[0.02, 0, 0, 0, 0], false], [[0.5, 0, 0, 0, 0], false], [[5, 0, 0, 0, 0], false], [[0.5, 0, 0.3, 0, 0], false], [[1, 1, 1, 1, 0.2], false], [[0, 0.2, 0, 2, 0], true], [[0.03, 0.1, 0.6, 0, 0], false], [[0, 0, 50, 0, 0], true]]) {
    const n = kenyon(act, lines(od, laden), claws, K), share = n / K;
    assert.ok(share >= ANATOMY.KC_SPARSE_LO && share <= ANATOMY.KC_SPARSE_HI, `${od} laden ${laden}: ${(100 * share).toFixed(1)} %`);
    assert.equal([...act].filter((a) => a > 0).length, n);
    for (const a of act) assert.ok(a >= 0);
  }
});
test('kenyon: the pattern is pinned, and the state decides which cells an odour drives', () => {
  const K = 64, claws = clawTable(K, 777), act = new Float32Array(K);
  const n = kenyon(act, lines([0.3, 0, 0.1, 0, 0], false), claws, K);
  const on = [...act].map((a, k) => (a > 0 ? k : -1)).filter((k) => k >= 0);
  assert.deepEqual({ n, on }, PIN.unladen);
  assert.ok(Math.abs(act[PIN.unladen.on[0]] - PIN.first) < 1e-6, String(act[PIN.unladen.on[0]]));
  const m = kenyon(act, lines([0.3, 0, 0.1, 0, 0], true), claws, K);
  const on2 = [...act].map((a, k) => (a > 0 ? k : -1)).filter((k) => k >= 0);
  assert.deepEqual({ n: m, on: on2 }, PIN.laden);
  assert.notDeepEqual(on, on2);
});
const PIN = { unladen: { n: 4, on: [0, 36, 39, 45] }, laden: { n: 6, on: [0, 18, 39, 41, 43, 58] }, first: 0.7392787933349609 };
test('kenyon: the threshold rule itself, cell by cell, against a plain re-statement of it', () => {
  const K = 64, claws = clawTable(K, 31), g = lines([0.4, 0.05, 0.2, 0, 1], false), act = new Float32Array(K);
  const n = kenyon(act, g, claws, K);
  const d = new Array(K).fill(0);
  for (let k = 0; k < K; k++) { let o = 0, s = 0; for (let c = 0; c < 7; c++) { const line = claws[k * 7 + c]; if (line < 30) o += g[line]; else s += g[line]; } d[k] = o * (1 + MODEL.STATE_GAIN * s); }
  for (let b = 0; b < K; b += 8) { const m = d.slice(b, b + 8).reduce((a, x) => a + x, 0) / 8; for (let k = b; k < b + 8; k++) d[k] -= MODEL.APL_LOCAL * m; }
  let T = 0; for (let it = 0; it < MODEL.APL_ITERS; it++) { const up = d.filter((x) => x > T); T = up.reduce((a, x) => a + x, 0) / (up.length + K / MODEL.APL_G); }
  let count = 0;
  for (let k = 0; k < K; k++) { const want = Math.max(0, d[k] - T); if (want > 0) count++; assert.ok(Math.abs(act[k] - want) < 1e-5, `cell ${k}`); }
  assert.equal(n, count);
  const mean = [...act].reduce((a, x) => a + x, 0) / K;
  assert.ok(Math.abs(mean - T / MODEL.APL_G) < 1e-3);                     // the fixed point: mean rate = threshold / gain
});
test('kenyon: a claw on the line that is on multiplies, a claw on the line that is off does nothing', () => {
  const K = 64, claws = new Uint8Array(K * 7).fill(5), act = new Float32Array(K), g = new Float32Array(LINES);   // line 5 is silent
  g[0] = 1; g[UNLADEN] = 1;
  claws[0] = 0;                                                            // cell 0: one odour claw
  claws[8 * 7] = 0; claws[8 * 7 + 1] = UNLADEN;                            // cell 8: the same odour claw and one claw on the state line that is on
  claws[16 * 7] = 0; claws[16 * 7 + 1] = LADEN;                            // cell 16: the same and one claw on the state line that is off
  claws[24 * 7] = UNLADEN;                                                 // cell 24: a state claw and no odour
  assert.equal(kenyon(act, g, claws, K), 3);
  assert.ok(act[8] > act[0] && act[0] > 0, `${act[8]} vs ${act[0]}`);
  assert.ok(Math.abs(act[16] - act[0]) < 1e-6);
  assert.equal(act[24], 0);
  const T = 3.5 / (3 + K / MODEL.APL_G);                                   // drives 0.875, 1.75, 0.875 after each block takes its mean
  assert.ok(Math.abs(act[0] - (0.875 - T)) < 1e-6); assert.ok(Math.abs(act[8] - (1.75 - T)) < 1e-6);
});
test('kenyon refuses what it cannot read and leaves the layer alone', () => {
  const K = 64, claws = clawTable(K, 1), g = lines([1, 0, 0, 0, 0], false), keep = new Float32Array(K).fill(3);
  for (const bad of [[keep, g, claws, 63], [keep, g, claws, '64'], [null, g, claws, K], [new Float32Array(63), g, claws, K], [keep, null, claws, K], [keep, new Float32Array(31), claws, K], [keep, g, null, K], [keep, g, [...claws], K], [keep, g, claws.subarray(0, K * 7 - 1), K], [keep, g, new Float32Array(K * 7), K]]) assert.equal(kenyon(...bad), 0);
  assert.deepEqual([...keep], new Array(K).fill(3));
});
test('readout: approach minus avoid, scaled by the cells expected to fire', () => {
  const K = 8, act = new Float32Array(K), w = new Float32Array(2 * K).fill(0.5);
  act[2] = 1; act[5] = 0.5;
  assert.equal(readout(act, w, K), 0);                                     // balanced weights: no value
  w[K + 2] = 0.1;                                                          // the avoid synapse of cell 2 is depressed
  assert.ok(Math.abs(readout(act, w, K) - 0.4 / (MODEL.KC_EXPECT * K)) < 1e-6);
  w[5] = 0.1;                                                              // the approach synapse of cell 5 is depressed
  assert.ok(Math.abs(readout(act, w, K) - (0.4 - 0.2) / (MODEL.KC_EXPECT * K)) < 1e-6);
  for (const bad of [[act, w, 7], [null, w, K], [act, null, K], [new Float32Array(7), w, K], [act, new Float32Array(15), K], [act, w, '8']]) assert.equal(readout(...bad), 0);
});
test('lattice: the cell index is three interleaved bit-strands, so eight consecutive cells are one 2x2x2 block', () => {
  assert.deepEqual(lattice(0), [0, 0, 0]); assert.deepEqual(lattice(1), [1, 0, 0]); assert.deepEqual(lattice(2), [0, 1, 0]); assert.deepEqual(lattice(4), [0, 0, 1]);
  assert.deepEqual(lattice(7), [1, 1, 1]); assert.deepEqual(lattice(8), [2, 0, 0]); assert.deepEqual(lattice(63), [3, 3, 3]); assert.deepEqual(lattice(511), [7, 7, 7]); assert.deepEqual(lattice(4095), [15, 15, 15]);
  const seen = new Set(); for (let k = 0; k < 512; k++) { const [x, y, z] = lattice(k); assert.ok(x < 8 && y < 8 && z < 8); seen.add(x + 8 * y + 64 * z); }
  assert.equal(seen.size, 512);
  for (let b = 0; b < 64; b++) { const base = lattice(b * 8).map((v) => v >> 1); for (let j = 1; j < 8; j++) assert.deepEqual(lattice(b * 8 + j).map((v) => v >> 1), base); }
  for (const bad of [-1, 4096, 1.5, NaN, '3', null]) assert.deepEqual(lattice(bad), [-1, -1, -1]);
});
