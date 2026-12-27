import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uni, tri } from '../kernel/dice.mjs';
import { pcg, hashU } from '../vendor/world-engine/dice-core.mjs';

test('the dice are the vendored hash, value for value', () => {
  assert.equal(pcg(0), 129708002);
  assert.equal(pcg(1), 2831084092);
  assert.equal(hashU(1, 2, 3, 4), 0.6793427467346191);
  assert.equal(uni(1, 2, 3, 4), hashU(1, 2, 3, 4));
});
test('a draw is a 24-bit uniform in [0, 1): exact in f32', () => {
  for (let i = 0; i < 2000; i++) { const u = uni(7, i, 3, 1); assert.ok(u >= 0 && u < 1); assert.equal(Math.fround(u), u); assert.equal(u * 16777216, Math.floor(u * 16777216)); }
});
test('tri is the difference of two uniforms: in (-1, 1), exact in f32, mean near zero, both signs', () => {
  let sum = 0, neg = 0;
  for (let i = 0; i < 4000; i++) { const t = tri(11, i, 0, 3); assert.ok(t > -1 && t < 1); assert.equal(Math.fround(t), t); sum += t; if (t < 0) neg++; }
  assert.ok(Math.abs(sum / 4000) < 0.03);
  assert.ok(neg > 1700 && neg < 2300);
  assert.equal(tri(1, 2, 3, 4), hashU(1, 2, 3, 4) - hashU(1 ^ 0x5bd1e995, 2, 3, 4));
});
test('every argument changes the draw, and a number is used as the number it is', () => {
  const base = uni(5, 6, 7, 8);
  for (const other of [uni(4, 6, 7, 8), uni(5, 5, 7, 8), uni(5, 6, 6, 8), uni(5, 6, 7, 9)]) assert.notEqual(other, base);
  assert.notEqual(uni(7, 0, 0, 0), uni(0, 0, 0, 0));
  assert.notEqual(tri(7, 1, 2, 3), tri(0, 1, 2, 3));
});
test('anything that is not a number counts as zero, and nothing throws', () => {
  const zero = uni(0, 0, 0, 0);
  for (const bad of [null, undefined, '7', {}, [], NaN, Infinity, 10n, () => 1, true]) {
    assert.equal(uni(bad, bad, bad, bad), zero);
    assert.equal(tri(bad, bad, bad, bad), tri(0, 0, 0, 0));
  }
  assert.equal(uni(2.9, 0, 0, 0), uni(2, 0, 0, 0));
});
