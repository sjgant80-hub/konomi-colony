import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trace, learn, recover } from '../kernel/learn.mjs';
import { MODEL } from '../kernel/params.mjs';

const K = 8, fresh = () => new Float32Array(2 * K).fill(MODEL.W0);

test('the trace fades by EL_DECAY and gains the mean of the two antennae', () => {
  const el = new Float32Array(K), l = new Float32Array(K), r = new Float32Array(K);
  l[1] = 1; r[1] = 0.5; l[4] = 0.2;
  assert.equal(trace(el, l, r, K), true);
  assert.ok(Math.abs(el[1] - 0.75) < 1e-7); assert.ok(Math.abs(el[4] - 0.1) < 1e-7); assert.equal(el[0], 0);
  trace(el, new Float32Array(K), new Float32Array(K), K);
  assert.ok(Math.abs(el[1] - 0.75 * MODEL.EL_DECAY) < 1e-7);
  for (let t = 0; t < 2000; t++) trace(el, l, r, K);
  assert.ok(Math.abs(el[1] - 0.75 / (1 - MODEL.EL_DECAY)) < 0.01);             // a steady odour settles at rate / (1 - decay)
  const keep = new Float32Array(K).fill(5);
  for (const bad of [[keep, l, r, 7], [null, l, r, K], [keep, null, r, K], [keep, l, null, K], [new Float32Array(7), l, r, K], [keep, new Float32Array(7), r, K], [keep, l, new Float32Array(7), K], [keep, l, r, '8']]) assert.equal(trace(...bad), false);
  assert.deepEqual([...keep], new Array(K).fill(5));
});
test('reward depresses the AVOID synapses of traced cells, and only those', () => {
  const w = fresh(), el = new Float32Array(K); el[2] = 4; el[6] = 0.5;
  assert.equal(learn(w, el, K, 1, 0), 2);
  assert.ok(Math.abs(w[K + 2] - MODEL.W0 * (1 - MODEL.ETA * 4)) < 1e-7);
  assert.ok(Math.abs(w[K + 6] - MODEL.W0 * (1 - MODEL.ETA * 0.5)) < 1e-7);
  for (let k = 0; k < K; k++) { assert.equal(w[k], MODEL.W0); if (k !== 2 && k !== 6) assert.equal(w[K + k], MODEL.W0); }
});
test('punishment depresses the APPROACH synapses of traced cells, and only those', () => {
  const w = fresh(), el = new Float32Array(K); el[3] = 2;
  assert.equal(learn(w, el, K, 0, 1), 1);
  assert.ok(Math.abs(w[3] - MODEL.W0 * (1 - MODEL.ETA * 2)) < 1e-7);
  for (let k = 0; k < K; k++) { assert.equal(w[K + k], MODEL.W0); if (k !== 3) assert.equal(w[k], MODEL.W0); }
  const both = fresh();
  assert.equal(learn(both, el, K, 1, 1), 2);
  assert.ok(both[3] < MODEL.W0 && both[K + 3] < MODEL.W0);
});
test('the dose scales the depression; one frame takes at most DEPRESS_MAX of a synapse; none goes below W_MIN', () => {
  const el = new Float32Array(K); el[0] = 1;
  const a = fresh(), b = fresh(); learn(a, el, K, 1, 0); learn(b, el, K, 2, 0);
  assert.ok(Math.abs((MODEL.W0 - b[K]) - 2 * (MODEL.W0 - a[K])) < 1e-7);
  const big = new Float32Array(K); big[0] = 1000;
  const c = fresh(); learn(c, big, K, 1, 0);
  assert.ok(Math.abs(c[K] - MODEL.W0 * (1 - MODEL.DEPRESS_MAX)) < 1e-7);
  const edge = new Float32Array(K); edge[0] = MODEL.DEPRESS_MAX / MODEL.ETA;     // exactly at the cap
  const d = fresh(); learn(d, edge, K, 1, 0); assert.ok(Math.abs(d[K] - MODEL.W0 * (1 - MODEL.DEPRESS_MAX)) < 1e-6);
  for (let t = 0; t < 40; t++) learn(c, big, K, 1, 1);
  assert.ok(Math.abs(c[K] - MODEL.W_MIN) < 1e-7); assert.ok(Math.abs(c[0] - MODEL.W_MIN) < 1e-7);
});
test('no dopamine, no change: the count is zero and every weight is as it was', () => {
  const w = fresh(), el = new Float32Array(K).fill(3);
  for (const [r, p] of [[0, 0], [-1, -2], [NaN, NaN], ['1', '1'], [null, undefined], [Infinity, 0], [0, Infinity], [10n, 10n]]) assert.equal(learn(w, el, K, r, p), 0);
  assert.deepEqual([...w], new Array(2 * K).fill(MODEL.W0));
  assert.equal(learn(w, new Float32Array(K), K, 1, 1), 0);                      // dopamine with nothing traced
  const neg = new Float32Array(K).fill(-1);
  assert.equal(learn(w, neg, K, 1, 1), 0);
  assert.deepEqual([...w], new Array(2 * K).fill(MODEL.W0));
  const tiny = new Float32Array(K); tiny[5] = 1e-30;
  assert.equal(learn(fresh(), tiny, K, 1e-30, 0), 1);                           // any positive dose on any positive trace counts
});
test('learn refuses what it cannot read', () => {
  const w = fresh(), el = new Float32Array(K).fill(1);
  for (const bad of [[w, el, 7, 1, 1], [null, el, K, 1, 1], [w, null, K, 1, 1], [new Float32Array(15), el, K, 1, 1], [w, new Float32Array(7), K, 1, 1], [w, el, '8', 1, 1], [[...w], el, K, 1, 1]]) assert.equal(learn(...bad), 0);
  assert.deepEqual([...w], new Array(2 * K).fill(MODEL.W0));
});
test('recover moves every weight RECOVER of the way back to rest', () => {
  const w = fresh(); w[1] = 0.1; w[K + 4] = 0.9;
  assert.equal(recover(w, K), true);
  assert.ok(Math.abs(w[1] - (0.1 + MODEL.RECOVER * (MODEL.W0 - 0.1))) < 1e-7);
  assert.ok(Math.abs(w[K + 4] - (0.9 + MODEL.RECOVER * (MODEL.W0 - 0.9))) < 1e-7);
  assert.equal(w[0], MODEL.W0); assert.equal(w[2 * K - 1], MODEL.W0);
  for (let t = 0; t < 20000; t++) recover(w, K);
  assert.ok(Math.abs(w[1] - MODEL.W0) < 1e-4);
  const keep = fresh(); keep[0] = 0.2;
  for (const bad of [[keep, 7], [null, K], [new Float32Array(15), K], [keep, '8']]) assert.equal(recover(...bad), false);
  assert.ok(Math.abs(keep[0] - 0.2) < 1e-7);
});
