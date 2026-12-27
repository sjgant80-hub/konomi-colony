import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prior, verdictEntropy, decide } from '../kernel/gate.mjs';
import { entropy, baseline, observe, threshold } from '../vendor/femto-cube/coordinator-core.mjs';
import { MODEL } from '../kernel/params.mjs';

test('the prior is femto-cube baseline() of the sealed starting point', () => {
  const s = new Float32Array(3);
  assert.equal(prior(s), true);
  assert.equal(s[0], MODEL.CO_PRIOR_N); assert.ok(Math.abs(s[1] - MODEL.CO_PRIOR_MEAN) < 1e-7); assert.ok(Math.abs(s[2] - MODEL.CO_PRIOR_SD ** 2) < 1e-7);
  const b = baseline({ mean: MODEL.CO_PRIOR_MEAN, sd: MODEL.CO_PRIOR_SD, n: MODEL.CO_PRIOR_N });
  assert.deepEqual([s[0], s[1], s[2]].map((x) => Math.fround(x)), [b.n, b.mean, b.v].map((x) => Math.fround(x)));
  for (const bad of [null, [0, 0, 0], new Float32Array(2), {}]) assert.equal(prior(bad), false);
  assert.equal(prior(new Float32Array(5)), true);
});
test('verdict entropy: 1 when the antennae agree, falling to 0 as one side wins, the same either way round', () => {
  assert.equal(verdictEntropy(0.3, 0.3), 1);
  assert.equal(verdictEntropy(0, 0), 1);
  assert.ok(verdictEntropy(0, MODEL.CO_TEMP) < 1 && verdictEntropy(0, MODEL.CO_TEMP) > 0.8);
  assert.ok(verdictEntropy(0, 0.5) < 0.01);
  assert.ok(Math.abs(verdictEntropy(0.1, 0.3) - verdictEntropy(0.3, 0.1)) < 1e-12);
  const p = 1 / (1 + Math.exp(-(0.07 / MODEL.CO_TEMP)));
  assert.ok(Math.abs(verdictEntropy(0, 0.07) - entropy([p, 1 - p])) < 1e-12);
  assert.ok(Number.isFinite(verdictEntropy(-1e9, 1e9)) && verdictEntropy(-1e9, 1e9) < 1e-9);    // an enormous difference does not overflow
  assert.ok(verdictEntropy(1e9, -1e9) < 1e-9);
  const cap = 1 / (1 + Math.exp(-30));
  assert.ok(Math.abs(verdictEntropy(0, 30 * MODEL.CO_TEMP) - entropy([cap, 1 - cap])) < 1e-15);  // exactly at the clamp
  assert.ok(Math.abs(verdictEntropy(0, 60 * MODEL.CO_TEMP) - entropy([cap, 1 - cap])) < 1e-15);  // and beyond it, the same
  assert.ok(Math.abs(verdictEntropy(0, -60 * MODEL.CO_TEMP) - entropy([cap, 1 - cap])) < 1e-13);
  for (const bad of [[NaN, 0], [0, NaN], ['0', 0], [0, null], [Infinity, 0]]) assert.ok(Number.isNaN(verdictEntropy(...bad)));
});
test('decide: the verdict is handed on when it is less sure than the ant\'s own baseline plus CO_K spreads', () => {
  const s = new Float32Array(3); prior(s);
  const before = { n: s[0], mean: s[1], v: s[2] }, thr = threshold(before, MODEL.CO_K);
  assert.ok(thr > 0.9 && thr < 1);
  assert.equal(decide(s, 0, 0), 1);                                    // entropy 1 is above the prior's threshold: search
  const after = observe(before, 1, MODEL.CO_W);
  assert.ok(Math.abs(s[0] - after.n) < 1e-6 && Math.abs(s[1] - after.mean) < 1e-6 && Math.abs(s[2] - after.v) < 1e-6);
  const t = new Float32Array(3); prior(t);
  assert.equal(decide(t, 0, 0.5), 0);                                  // a sure verdict is trusted
});
test('decide: an ant that has never smelled anything comes to treat "no idea" as normal and stops searching', () => {
  const s = new Float32Array(3); prior(s);
  let routed = 0, last = 1;
  for (let t = 0; t < 400; t++) { last = decide(s, 0, 0); routed += last; }
  assert.equal(last, 0);
  assert.ok(routed > 0 && routed < 400);
  assert.ok(Math.abs(s[1] - 1) < 0.01);
  assert.equal(s[0], MODEL.CO_W);                                      // the baseline holds the last CO_W verdicts and no more
});
test('decide: an ant on a trail that loses it is handed on: it searches', () => {
  const s = new Float32Array(3); prior(s);
  for (let t = 0; t < 300; t++) decide(s, 0, 0.5);                     // a long run of sure verdicts
  assert.ok(s[1] < 0.05);
  assert.equal(decide(s, 0, 0), 1);                                    // the trail is gone
  assert.equal(decide(s, 0, 0.5), 0);
});
test('decide: exactly at the threshold the verdict is trusted, a hair above it is not', () => {
  const s = new Float32Array([50, 1, 0]);                              // baseline: mean 1, no spread: threshold exactly 1
  assert.equal(decide(s, 0.2, 0.2), 0);                                // entropy exactly 1 = the threshold: trusted
  const u = new Float32Array([50, 0.5, 0]);
  assert.equal(decide(u, 0.2, 0.2), 1);                                // entropy 1 above a threshold of 0.5
});
test('decide: an unreadable verdict is handed on and changes no baseline; a bad state is handed on', () => {
  const s = new Float32Array(3); prior(s); const was = [...s];
  assert.equal(decide(s, NaN, 0), 1); assert.equal(decide(s, 0, 'x'), 1);
  assert.deepEqual([...s], was);
  for (const bad of [null, [1, 1, 1], new Float32Array(2), {}]) assert.equal(decide(bad, 0, 0), 1);
});
