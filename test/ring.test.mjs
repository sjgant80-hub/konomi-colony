import { test } from 'node:test';
import assert from 'node:assert/strict';
import { N, FAINT, ringWeights, ringStep, skyInput, bumpAngle, seedBump } from '../kernel/ring.mjs';
import { MODEL, ANATOMY } from '../kernel/params.mjs';

const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const settled = (heading, W) => { const e = new Float32Array(N); seedBump(e, heading, W); return e; };
const run = (e, W, turn, frames, sky) => { let a = new Float32Array(e), b = new Float32Array(N); for (let t = 0; t < frames; t++) { ringStep(a, b, W, turn, sky || null); [a, b] = [b, a]; } return a; };

test('the ring has one unit per wedge of the ellipsoid body', () => { assert.equal(N, ANATOMY.WEDGES); assert.equal(N, 16); });

test('weights: local excitation within three wedges, the nearest neighbour share handed to the shift units, nothing beyond', () => {
  const W = ringWeights(null);
  assert.equal(W.length, 256);
  const g = (d) => MODEL.RING_C * Math.exp(-(d * d) / (2 * MODEL.RING_S * MODEL.RING_S));
  for (let i = 0; i < N; i++) for (let c = 0; c < N; c++) {
    let d = Math.abs(i - c); if (d > 8) d = 16 - d;
    const want = d > 3 ? 0 : d === 1 ? g(1) - MODEL.PEN_W : g(d);
    assert.ok(Math.abs(W[i * N + c] - want) < 1e-7, `W[${i}][${c}]`);
  }
  assert.ok(Math.abs(W[0] - 0.35) < 1e-7);
  assert.ok(W[3] > 0); assert.equal(W[4], 0);                      // three wedges away excites, four does not
  assert.ok(W[13] > 0); assert.equal(W[12], 0);                    // and the same the other way round the ring
  assert.equal(W[8], 0);                                           // the far side of the ring
});
test('weights: the genome moves each one by at most 3 percent, and a wrong-sized genome moves none', () => {
  const up = new Float32Array(256).fill(1), down = new Float32Array(256).fill(-1), W0 = ringWeights(null);
  const Wu = ringWeights(up), Wd = ringWeights(down);
  for (let i = 0; i < 256; i++) { assert.ok(Math.abs(Wu[i] - W0[i] * 1.03) < 1e-7); assert.ok(Math.abs(Wd[i] - W0[i] * 0.97) < 1e-7); }
  assert.deepEqual([...ringWeights(new Float32Array(255).fill(1))], [...W0]);
  assert.deepEqual([...ringWeights([1, 2, 3])], [...W0]);
  assert.notDeepEqual([...ringWeights(new Float32Array(300).fill(1))], [...W0]);   // longer than needed is still a genome
});

test('one bump, where it was put, and it stays', () => {
  const W = ringWeights(null);
  for (const heading of [0, 0.7, 1.5, 2.4, -2, 3.1]) {
    const e = settled(heading, W);
    assert.ok(Math.abs(wrap(bumpAngle(e) - heading)) < 0.12, `seeded at ${heading}`);
    const active = [...e].filter((x) => x > 0.01).length;
    assert.ok(active >= 8 && active <= 11, `${active} wedges active`);
    assert.ok(Math.max(...e) > 0.3 && Math.max(...e) < 0.5);
    const later = run(e, W, 0, 500);
    assert.ok(Math.abs(wrap(bumpAngle(later) - bumpAngle(e))) < 0.1, 'drifted with no turn');
  }
});
test('the settled bump is pinned to seven places', () => {
  const e = settled(0, ringWeights(null));
  const want = [0.395595908164978, 0.36722540855407715, 0.289603054523468, 0.1851099133491516, 0.08135473728179932, 0.0016855347203090787, 0, 0, 0, 0, 0, 0.0016855347203090787, 0.08135473728179932, 0.1851099133491516, 0.289603054523468, 0.36722540855407715];
  for (let i = 0; i < N; i++) assert.ok(Math.abs(e[i] - want[i]) < 1e-7, `wedge ${i}: ${e[i]}`);
});
test('the bump turns exactly as far as the ant: gain within 1.5 percent from a slow turn to the fastest', () => {
  const W = ringWeights(null);
  for (const turn of [0.01, 0.03, 0.06, 0.1, -0.03, -0.1]) {
    let a = settled(0.3, W), b = new Float32Array(N), total = 0, last = bumpAngle(a);
    for (let t = 0; t < 400; t++) { ringStep(a, b, W, turn, null); [a, b] = [b, a]; const now = bumpAngle(a); total += wrap(now - last); last = now; }
    const gain = total / 400 / turn;
    assert.ok(Math.abs(gain - 1) < 0.015, `turn ${turn}: gain ${gain}`);
  }
});
test('a turn one way moves the bump one way, and the other way the other', () => {
  const W = ringWeights(null), e = settled(0, W);
  assert.ok(wrap(bumpAngle(run(e, W, 0.05, 20)) - bumpAngle(e)) > 0.8);
  assert.ok(wrap(bumpAngle(run(e, W, -0.05, 20)) - bumpAngle(e)) < -0.8);
});
test('ringStep returns the total activity it read, and refuses anything that is not a ring', () => {
  const W = ringWeights(null), e = settled(1, W), out = new Float32Array(N);
  const total = ringStep(e, out, W, 0, null);
  assert.ok(Math.abs(total - [...e].reduce((a, x) => a + x, 0)) < 1e-6);
  assert.ok(total > 2 && total < 3);
  const untouched = new Float32Array(N).fill(9);
  for (const bad of [[null, untouched, W, 0], [e, null, W, 0], [e, untouched, null, 0], [e, untouched, W, NaN], [e, untouched, W, '0'], [new Float32Array(15), untouched, W, 0], [e, new Float32Array(15), W, 0], [e, untouched, new Float32Array(255), 0], [[...e], untouched, W, 0]]) {
    assert.equal(ringStep(...bad, null), 0);
  }
  assert.deepEqual([...untouched], new Array(N).fill(9));
  const long = new Float32Array(20); long.set(e);
  assert.equal(ringStep(long, out, W, 0, null), total);              // a longer buffer is read for its first sixteen
});
test('every rate stays between 0 and 1 whatever is thrown at the ring', () => {
  const W = ringWeights(null); let a = new Float32Array(N).fill(1), b = new Float32Array(N);
  const big = new Float32Array(N).fill(5);
  for (let t = 0; t < 50; t++) { ringStep(a, b, W, 0.1, big); [a, b] = [b, a]; for (const x of a) assert.ok(x >= 0 && x <= 1); }
  assert.ok(Math.max(...a) > 0.99);                                  // driven hard it saturates at one, not above
  a = new Float32Array(N); b = new Float32Array(N);
  const neg = new Float32Array(N).fill(-5);
  for (let t = 0; t < 50; t++) { ringStep(a, b, W, -0.1, neg); [a, b] = [b, a]; for (const x of a) assert.equal(x, 0); }
});
test('the sky leans on the wedges facing the heading it reads, by day only', () => {
  const s = new Float32Array(N);
  assert.equal(skyInput(s, 0, 1), true);
  assert.ok(Math.abs(s[0] - MODEL.SKY_G) < 1e-7); assert.ok(s[4] < 1e-7); assert.equal(s[8], 0); assert.ok(s[1] > s[2] && s[2] > s[3]);
  assert.ok(Math.abs(s[15] - s[1]) < 1e-7);
  skyInput(s, Math.PI / 2, 1); assert.ok(Math.abs(s[4] - MODEL.SKY_G) < 1e-7);
  skyInput(s, 0, 0.5); assert.ok(Math.abs(s[0] - 0.5 * MODEL.SKY_G) < 1e-7);
  skyInput(s, 0, 7); assert.ok(Math.abs(s[0] - MODEL.SKY_G) < 1e-7);
  skyInput(s, 0, -3); assert.deepEqual([...s], new Array(N).fill(0));
  skyInput(s, 0, 0); assert.deepEqual([...s], new Array(N).fill(0));
  for (const bad of [[null, 0, 1], [new Float32Array(15), 0, 1], [s, NaN, 1], [s, 0, NaN], [s, '0', 1], [s, 0, '1']]) assert.equal(skyInput(...bad), false);
});
test('the sky pulls a wrong bump back to the heading it reads', () => {
  const W = ringWeights(null), sky = new Float32Array(N);
  skyInput(sky, 0, 1);
  for (const off of [0.5, 1.6, 3.1]) {
    const e = run(settled(off, W), W, 0, 120, sky);
    assert.ok(Math.abs(wrap(bumpAngle(e))) < 0.12, `from ${off}`);
  }
});
test('bumpAngle reads a bump and says NaN when there is none', () => {
  const e = new Float32Array(N); e[4] = 1;
  assert.ok(Math.abs(bumpAngle(e) - Math.PI / 2) < 1e-6);
  e.fill(0); e[12] = 1; assert.ok(Math.abs(bumpAngle(e) + Math.PI / 2) < 1e-6);
  assert.ok(Number.isNaN(bumpAngle(new Float32Array(N))));
  assert.ok(Number.isNaN(bumpAngle(new Float32Array(N).fill(0.3))));
  const faint = new Float32Array(N); faint[0] = FAINT; assert.equal(bumpAngle(faint), 0);            // exactly at the floor still reads
  const fainter = new Float32Array(N); fainter[0] = FAINT / 2; assert.ok(Number.isNaN(bumpAngle(fainter)));
  for (const bad of [null, undefined, [1, 2], new Float32Array(15), 'x']) assert.ok(Number.isNaN(bumpAngle(bad)));
});
test('seedBump writes a settled bump or refuses', () => {
  const W = ringWeights(null), e = new Float32Array(N);
  assert.equal(seedBump(e, 1.2, W), true);
  assert.ok(Math.abs(wrap(bumpAngle(e) - 1.2)) < 0.12);
  const keep = new Float32Array(N).fill(7);
  for (const bad of [[null, 0, W], [new Float32Array(15), 0, W], [keep, NaN, W], [keep, '0', W], [keep, 0, null], [keep, 0, new Float32Array(255)]]) assert.equal(seedBump(...bad), false);
  assert.deepEqual([...keep], new Array(N).fill(7));
});
