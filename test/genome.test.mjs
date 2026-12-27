import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genomeOf, wiring, scramble } from '../kernel/genome.mjs';
import { ringWeights, N } from '../kernel/ring.mjs';
import { clawTable } from '../kernel/mushroom.mjs';
import { MODEL } from '../kernel/params.mjs';
import { uni } from '../kernel/dice.mjs';

const enc = (s) => new TextEncoder().encode(s);

test('a genome is the SHA-256 of the bytes: digest, dice key, traits and a twelve-cell signature', () => {
  const g = genomeOf(enc('hello'));
  assert.equal(g.digest, '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
  assert.equal(g.key, 0x2cf24dba); assert.equal(g.length, 5);
  assert.deepEqual(g.signature, [11, 15, 9, 13, 46, 37, 62, 48, 40, 48, 56, 38]);
  assert.equal(g.traits.hue, Math.round((0x5f / 255) * 360));
  assert.ok(Math.abs(g.traits.speed - (0.9 + (0.2 * 0xb0) / 255)) < 1e-12);
  assert.ok(Math.abs(g.traits.deposit - (0.8 + (0.4 * 0xa3) / 255)) < 1e-12);
  assert.ok(Math.abs(g.traits.wander - (0.85 + (0.3 * 0x0e) / 255)) < 1e-12);
  assert.ok(Math.abs(g.traits.dig - (0.8 + (0.4 * 0x26) / 255)) < 1e-12);
  const empty = genomeOf(new Uint8Array(0));
  assert.equal(empty.digest, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); assert.equal(empty.length, 0);
  assert.equal(empty.key, 0xe3b0c442);                                   // a first byte above 127 still gives an unsigned key
});
test('every signature cell is six bits, and the twelve cells are the first 72 bits of the digest in order', () => {
  for (const s of ['a', 'konomi-colony', 'x'.repeat(5000)]) {
    const g = genomeOf(enc(s)), bits = [...g.digest.slice(0, 18)].map((h) => parseInt(h, 16).toString(2).padStart(4, '0')).join('');
    assert.equal(g.signature.length, 12);
    for (let i = 0; i < 12; i++) { assert.ok(g.signature[i] >= 0 && g.signature[i] < 64); assert.equal(g.signature[i], parseInt(bits.slice(i * 6, i * 6 + 6), 2)); }
    for (const [k, lo, hi] of [['speed', 0.9, 1.1], ['deposit', 0.8, 1.2], ['wander', 0.85, 1.15], ['dig', 0.8, 1.2]]) assert.ok(g.traits[k] >= lo && g.traits[k] <= hi);
    assert.ok(g.traits.hue >= 0 && g.traits.hue <= 360);
  }
});
test('anything that is not bytes is the empty genome', () => {
  const empty = genomeOf(new Uint8Array(0));
  for (const bad of [null, undefined, 'hello', [104, 105], 42, {}, new Float32Array(3)]) assert.deepEqual(genomeOf(bad), empty);
});
test('wiring: the bytes ARE the weights — weight k is W0 moved by byte (k x 131), the ring by byte (i x 7)', () => {
  const b = enc('The quick brown fox'), K = 64, w = wiring(b, K);
  assert.equal(w.w.length, 2 * K); assert.equal(w.claws.length, K * 7); assert.equal(w.ringW.length, N * N);
  for (let k = 0; k < 2 * K; k++) { const want = MODEL.W0 * (1 + MODEL.W_JITTER * ((b[(k * 131) % b.length] - 127.5) / 127.5)); assert.ok(Math.abs(w.w[k] - want) < 1e-7, `weight ${k}`); }
  const jitter = new Float32Array(N * N); for (let i = 0; i < N * N; i++) jitter[i] = (b[(i * 7) % b.length] - 127.5) / 127.5;
  assert.deepEqual([...w.ringW], [...ringWeights(jitter)]);
  assert.deepEqual([...w.claws], [...clawTable(K, genomeOf(b).key)]);
  for (const x of w.w) assert.ok(x >= MODEL.W0 * (1 - MODEL.W_JITTER) - 1e-7 && x <= MODEL.W0 * (1 + MODEL.W_JITTER) + 1e-7);
});
test('wiring: different bytes, a different brain; the same bytes, the same brain', () => {
  const a = wiring(enc('alpha'), 64), b = wiring(enc('beta'), 64), a2 = wiring(enc('alpha'), 64);
  assert.deepEqual([...a.w], [...a2.w]); assert.deepEqual([...a.claws], [...a2.claws]); assert.deepEqual([...a.ringW], [...a2.ringW]);
  assert.notDeepEqual([...a.w], [...b.w]); assert.notDeepEqual([...a.claws], [...b.claws]); assert.notDeepEqual([...a.ringW], [...b.ringW]);
});
test('wiring: no bytes at all is every weight at rest and an exactly symmetric ring', () => {
  const w = wiring(new Uint8Array(0), 8);
  assert.deepEqual([...w.w], new Array(16).fill(MODEL.W0));
  assert.deepEqual([...w.ringW], [...ringWeights(null)]);
  assert.deepEqual([...wiring('not bytes', 8).w], [...w.w]);
  const one = wiring(Uint8Array.from([255]), 8);                        // a single byte is tiled across every weight
  for (const x of one.w) assert.ok(Math.abs(x - MODEL.W0 * (1 + MODEL.W_JITTER)) < 1e-7);
  for (const bad of [7, 0, 100, '8', null, NaN]) assert.equal(wiring(enc('x'), bad), null);
});
test('scramble: the RANDOM control keeps the ring\'s mean weight and loses its shape; output weights span their range', () => {
  const s = scramble(64, 9, uni), base = ringWeights(null);
  const mean = (a) => [...a].reduce((x, y) => x + y, 0) / a.length;
  assert.ok(Math.abs(mean(s.ringW) - mean(base)) < 0.25 * mean(base));
  let far = 0; for (let i = 0; i < N; i++) for (let c = 0; c < N; c++) { const d = Math.min(Math.abs(i - c), N - Math.abs(i - c)); if (d > 3 && s.ringW[i * N + c] > 0) far++; }
  assert.ok(far > 100);                                                 // weight where a real ring has none
  for (const x of s.w) assert.ok(x >= MODEL.W_MIN && x <= 2 * MODEL.W0);
  assert.ok(Math.min(...s.w) < 0.2 && Math.max(...s.w) > 0.8);
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(s.ringW[i] - 2 * mean(base) * uni(9, i, 0, 21)) < 1e-7);
  for (let k = 0; k < 5; k++) assert.ok(Math.abs(s.w[k] - (MODEL.W_MIN + (2 * MODEL.W0 - MODEL.W_MIN) * uni(9, k, 0, 22))) < 1e-7);
  assert.equal(s.ringW.length, N * N); assert.equal(s.w.length, 128);
  assert.deepEqual([...s.claws], [...clawTable(64, 9)]);
  assert.deepEqual([...scramble(64, 9, uni).w], [...s.w]);
  assert.notDeepEqual([...scramble(64, 10, uni).w], [...s.w]);
  for (const bad of [[7, 1, uni], [64, 1, null], [64, 1, 'uni'], ['64', 1, uni]]) assert.equal(scramble(...bad), null);
});
