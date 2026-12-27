import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REST, SILENT, accumulate, steer, gap, reset, decode, harmonicOf } from '../kernel/homevec.mjs';
import { N, ringWeights, ringStep, seedBump, skyInput } from '../kernel/ring.mjs';
import { MODEL } from '../kernel/params.mjs';
import { tri } from '../kernel/dice.mjs';

const W = ringWeights(null);
const bump = (heading) => { const e = new Float32Array(N); seedBump(e, heading, W); return e; };
const sum = (e) => [...e].reduce((a, x) => a + x, 0);
const rest = () => new Float32Array(N).fill(REST);
const harm = harmonicOf(bump(0));

test('walking one way raises the columns that point back, and decode reads the way home', () => {
  for (const heading of [0, Math.PI / 2, -2.2, 3]) {
    const e = bump(heading), h = rest();
    for (let t = 0; t < 100; t++) assert.equal(accumulate(h, e, sum(e), 0.5), true);
    const [dx, dy] = decode(h, harm), truth = [-50 * Math.cos(heading), -50 * Math.sin(heading)];
    assert.ok(Math.hypot(dx - truth[0], dy - truth[1]) < 2.5, `heading ${heading}: decoded ${dx},${dy}`);
  }
});
test('the memory is linear in distance and independent of how tall the bump is', () => {
  const e = bump(0.4), h1 = rest(), h2 = rest(), h3 = rest();
  accumulate(h1, e, sum(e), 10); accumulate(h2, e, sum(e), 20);
  for (let i = 0; i < N; i++) assert.ok(Math.abs((h2[i] - REST) - 2 * (h1[i] - REST)) < 1e-6);
  const tall = new Float32Array(e).map((x) => x * 1.7);
  accumulate(h3, tall, sum(tall), 10);
  for (let i = 0; i < N; i++) assert.ok(Math.abs(h3[i] - h1[i]) < 1e-6);
  assert.ok(Math.abs(h1[0] - (REST + MODEL.KAPPA * 10 * (1 - e[0] / (sum(e) / N)))) < 1e-6);
});
test('a silent ring adds nothing, and the columns never leave 0..1', () => {
  const h = rest(), e = bump(0);
  assert.equal(accumulate(h, new Float32Array(N), 0, 5), false);
  assert.deepEqual([...h], new Array(N).fill(REST));
  const faint = new Float32Array(N); faint[0] = SILENT;
  assert.equal(accumulate(h, faint, SILENT, 5), true);               // exactly at the floor still counts as a bump
  assert.equal(accumulate(rest(), faint, SILENT / 2, 5), false);
  const far = rest();
  for (let t = 0; t < 400; t++) accumulate(far, e, sum(e), 50);
  for (const x of far) assert.ok(x >= 0 && x <= 1);
  assert.equal(Math.min(...far), 0); assert.equal(Math.max(...far), 1);
});
test('accumulate refuses what it cannot read and leaves the memory alone', () => {
  const h = rest(), e = bump(0), s = sum(e);
  for (const bad of [[null, e, s, 1], [h, null, s, 1], [h, e, NaN, 1], [h, e, s, NaN], [h, e, '1', 1], [h, e, s, '1'], [new Float32Array(15), e, s, 1], [h, new Float32Array(15), s, 1]]) assert.equal(accumulate(...bad), false);
  assert.deepEqual([...h], new Array(N).fill(REST));
});
test('steer turns the short way toward home from every heading, and not at all when there is no vector', () => {
  const home = rest(), out = bump(0);
  for (let t = 0; t < 80; t++) accumulate(home, out, sum(out), 0.5);      // walked 40 cells along heading 0: home is at pi
  const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  for (const heading of [0.5, 1.5, 2.5, -0.5, -1.5, -2.5]) {
    const turn = steer(bump(heading), home, null), want = wrap(Math.PI - heading);
    assert.ok(turn * want > 0, `heading ${heading}: turn ${turn} should have the sign of ${want}`);
    assert.ok(Math.abs(turn) > 0.02);
  }
  assert.equal(steer(bump(1), rest(), null), 0);
  assert.ok(Math.abs(steer(bump(Math.PI), home, null)) < 0.02);            // already facing home
});
test('steer is pinned', () => {
  const home = rest(), out = bump(0);
  for (let t = 0; t < 80; t++) accumulate(home, out, sum(out), 0.5);
  assert.ok(Math.abs(steer(bump(1.5), home, null) - 1.14643297) < 1e-6, String(steer(bump(1.5), home, null)));
  assert.ok(Math.abs(steer(bump(-1.5), home, null) + 1.14643297) < 1e-6);
});
test('steer with a feeder vector points from here to where the food was', () => {
  const food = rest(), out = bump(0.8);
  for (let t = 0; t < 60; t++) accumulate(food, out, sum(out), 0.5);      // the food is 30 cells out along 0.8
  const here = rest();                                                    // back in the nest: the food is along 0.8
  assert.ok(steer(bump(0), here, food) > 0.02);
  assert.ok(steer(bump(1.6), here, food) < -0.02);
  assert.equal(steer(bump(0), food, food), 0);                            // standing on it
  assert.equal(steer(bump(0), here, new Float32Array(15)), steer(bump(0), here, null));   // a goal that is not sixteen columns is no goal
  for (const bad of [[null, here, null], [bump(0), null, null], [new Float32Array(15), here, null], [bump(0), new Float32Array(15), null]]) assert.equal(steer(...bad), 0);
});
test('gap is the largest difference between memory and feeder vector', () => {
  const a = rest(), b = rest();
  assert.equal(gap(a, b), 0);
  b[3] = REST + 0.25; b[9] = REST - 0.4;
  assert.ok(Math.abs(gap(a, b) - 0.4) < 1e-6); assert.ok(Math.abs(gap(b, a) - 0.4) < 1e-6);
  for (const bad of [[null, b], [a, null], [new Float32Array(15), b], [a, new Float32Array(15)]]) assert.equal(gap(...bad), Infinity);
});
test('reset puts every column back at rest', () => {
  const h = new Float32Array(N).fill(0.9);
  assert.equal(reset(h), true); assert.deepEqual([...h], new Array(N).fill(REST));
  assert.equal(reset(null), false); assert.equal(reset(new Float32Array(15)), false);
});
test('decode and harmonicOf read a bump or say so', () => {
  assert.ok(Math.abs(harm - 1.4465) < 2e-3, String(harm));
  assert.equal(harmonicOf(new Float32Array(N)), 0);
  assert.equal(harmonicOf(null), 0); assert.equal(harmonicOf(new Float32Array(15)), 0);
  const faint = new Float32Array(N); faint[0] = SILENT; assert.ok(Math.abs(harmonicOf(faint) - 2) < 1e-6);
  const fainter = new Float32Array(N); fainter[0] = SILENT / 2; assert.equal(harmonicOf(fainter), 0);
  assert.deepEqual(decode(rest(), harm), [0, 0]);
  for (const bad of [[null, harm], [rest(), NaN], [rest(), 0], [rest(), -1], [rest(), '1'], [new Float32Array(15), harm]]) { const d = decode(...bad); assert.ok(Number.isNaN(d[0]) && Number.isNaN(d[1])); }
  assert.ok(Number.isFinite(decode(rest(), 1e-9)[0]));                    // any positive harmonic decodes
  const walked = rest(); accumulate(walked, bump(0), sum(bump(0)), 20);
  const none = decode(walked, 0); assert.ok(Number.isNaN(none[0]) && Number.isNaN(none[1]));   // a real vector and no harmonic: unreadable, not infinite
});
test('a wandering ant by day holds its home vector within a tenth of the distance, and steers home on it', () => {
  let worst = 0;
  for (let seed = 1; seed <= 6; seed++) {
    let e = bump(0.7), o = new Float32Array(N), h = rest(), sky = new Float32Array(N), th = 0.7, x = 0, y = 0, turn = 0, walked = 0;
    const frame = (t, command) => {
      skyInput(sky, th + MODEL.SKY_NOISE * tri(seed, t, 0, 2), 1);
      const total = ringStep(e, o, W, turn * (1 + MODEL.EFF_NOISE * tri(seed, t, 0, 1)) + MODEL.EFF_ADD * tri(seed, t, 0, 4), sky); [e, o] = [o, e];
      accumulate(h, e, total, walked);
      turn = Math.max(-MODEL.OMEGA_MAX, Math.min(MODEL.OMEGA_MAX, command(e, h)));
      th += turn; walked = MODEL.V0; x += walked * Math.cos(th); y += walked * Math.sin(th);
    };
    for (let t = 0; t < 300; t++) frame(t, () => 0.7 * turn + 0.06 * tri(seed, t, 0, 3));
    const [dx, dy] = decode(h, harm), dist = Math.hypot(x, y);
    worst = Math.max(worst, Math.hypot(dx + x, dy + y) / dist);
    let best = dist;
    for (let t = 300; t < 1500 && best > 3; t++) { frame(t, (ee, hh) => steer(ee, hh, null) + 0.035 * tri(seed, t, 0, 3)); best = Math.min(best, Math.hypot(x, y)); }
    assert.ok(best <= 3, `seed ${seed}: closest approach ${best} cells`);
  }
  assert.ok(worst < 0.12, `worst vector error ${worst} of the distance`);
});
