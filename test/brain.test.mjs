import { test } from 'node:test';
import assert from 'node:assert/strict';
import { think, O } from '../kernel/brain.mjs';
import { MODEL } from '../kernel/params.mjs';
import { ringWeights, ringStep, skyInput, seedBump, N } from '../kernel/ring.mjs';
import { accumulate, steer, reset, REST } from '../kernel/homevec.mjs';
import { glomeruli, kenyon, readout, clawTable } from '../kernel/mushroom.mjs';
import { trace, learn, recover } from '../kernel/learn.mjs';
import { prior, decide } from '../kernel/gate.mjs';

const K = 64, wire = { claws: clawTable(K, 4242), ringW: ringWeights(null), K };
const INTACT = { noMB: false, noCX: false, fixedNoise: false, plastic: true };
// an ant facing 0.4 with a settled compass, nothing remembered, and weights that give smells a value
function ant(edit) {
  const v = { e: new Float32Array(N), h: new Float32Array(N), goal: new Float32Array(N), co: new Float32Array(3), el: new Float32Array(K), w: new Float32Array(2 * K).fill(MODEL.W0), ap: new Float32Array(K), am: new Float32Array(K) };
  seedBump(v.e, 0.4, wire.ringW); reset(v.h); reset(v.goal); prior(v.co);
  for (let k = 0; k < K; k++) v.w[K + k] = 0.1 + 0.04 * (k % 9);         // every cell's avoid synapse is depressed, each by its own amount
  if (edit) edit(v);
  return v;
}
const sense = (over) => ({ oP: new Float32Array(5), oM: new Float32Array(5), laden: false, day: 1, heading: 0.4, turned: 0, walked: 0, reward: 0, punish: 0, hasGoal: false, age: 0, wander: 1, n1: 0, n2: 0, n3: 0, n4: 0, rest: false, ...over });
const copy = (v) => Object.fromEntries(Object.entries(v).map(([k, a]) => [k, new Float32Array(a)]));
const run = (v, flags, s) => { const out = new Float32Array(O.SIZE); const turn = think(out, v, wire, flags, s); return { out, turn }; };
const od = (...x) => Float32Array.from(x);
const valueOf = (v, odours, laden) => { const g = new Float32Array(32), act = new Float32Array(K); glomeruli(g, odours, laden); kenyon(act, g, wire.claws, K); return readout(act, v.w, K); };

test('the output record is laid out as documented, and think returns the turn it wrote', () => {
  assert.deepEqual({ ...O }, { TURN: 0, ROUTE: 1, FIRED: 2, CELLS: 3, VP: 4, VM: 5, AT_END: 6, SIZE: 8 });
  const { out, turn } = run(ant(), INTACT, sense({ n3: 0.5 }));
  assert.equal(out[O.TURN], Math.fround(turn));
});

test('smell: each antenna that smells something drives its own Kenyon layer and is given its learned value', () => {
  const v = ant(), trail = od(0.5, 0, 0, 0, 0), s = sense({ oP: trail });
  const { out } = run(v, INTACT, s);
  const g = new Float32Array(32), act = new Float32Array(K); glomeruli(g, trail, false); const n = kenyon(act, g, wire.claws, K);
  assert.ok(n > 0);
  assert.equal(out[O.FIRED], n); assert.equal(out[O.CELLS], K);
  assert.deepEqual([...v.ap], [...act]);
  assert.deepEqual([...v.am], new Array(K).fill(0));
  assert.ok(Math.abs(out[O.VP] - readout(act, ant().w, K)) < 1e-6); assert.ok(out[O.VP] > 0);
  assert.equal(out[O.VM], 0);
  const both = run(ant(), INTACT, sense({ oP: trail, oM: od(0, 0, 0.3, 0, 0) }));
  assert.equal(both.out[O.CELLS], 2 * K); assert.ok(both.out[O.FIRED] > n); assert.ok(both.out[O.VM] !== 0);
  const minus = run(ant(), INTACT, sense({ oM: trail }));
  assert.equal(minus.out[O.CELLS], K); assert.equal(minus.out[O.VP], 0); assert.ok(Math.abs(minus.out[O.VM] - out[O.VP]) < 1e-7);
});
test('smell: an antenna that stops smelling goes silent, and clean air on both drives no cell', () => {
  const v = ant(); v.ap.fill(0.7); v.am.fill(0.7);
  const { out } = run(v, INTACT, sense());
  assert.equal(out[O.FIRED], 0); assert.equal(out[O.CELLS], 0); assert.equal(out[O.VP], 0); assert.equal(out[O.VM], 0);
  assert.deepEqual([...v.ap], new Array(K).fill(0)); assert.deepEqual([...v.am], new Array(K).fill(0));
});
test('smell: the state the ant is in changes the value of the same odour', () => {
  const nestSmell = od(0, 0, 0, 1, 0);
  const a = run(ant(), INTACT, sense({ oP: nestSmell, laden: false })), b = run(ant(), INTACT, sense({ oP: nestSmell, laden: true }));
  assert.ok(Math.abs(a.out[O.VP] - valueOf(ant(), nestSmell, false)) < 1e-6);
  assert.ok(Math.abs(b.out[O.VP] - valueOf(ant(), nestSmell, true)) < 1e-6);
  assert.notEqual(a.out[O.VP], b.out[O.VP]);
});
test('no mushroom body: no cell is driven, no value, and the layers are left as they were', () => {
  const v = ant(); v.ap.fill(0.7);
  const { out } = run(v, { ...INTACT, noMB: true }, sense({ oP: od(0.5, 0, 0, 0, 0), oM: od(0, 0, 0.5, 0, 0) }));
  assert.equal(out[O.FIRED], 0); assert.equal(out[O.CELLS], 0); assert.equal(out[O.VP], 0); assert.equal(out[O.VM], 0);
  assert.deepEqual([...v.ap], new Array(K).fill(Math.fround(0.7)));
});

test('coordinate: the route is the coordinator\'s ruling on this frame\'s two values, and its baseline moves on', () => {
  const v = ant(), s = sense({ oP: od(0.5, 0, 0, 0, 0) }), co = new Float32Array(3); prior(co);
  const { out } = run(v, INTACT, s);
  assert.equal(out[O.ROUTE], decide(co, 0, out[O.VP]));
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(v.co[i] - co[i]) < 1e-6);
  const searching = run(ant(), INTACT, sense());                         // no smell: both values 0: entropy 1, above the prior
  assert.equal(searching.out[O.ROUTE], 1);
  const sure = ant((x) => { for (let k = 0; k < K; k++) x.w[K + k] = 0.02; });
  assert.equal(run(sure, INTACT, s).out[O.ROUTE], 0);                    // one antenna smells something of high value: a sure verdict
});

test('compass: the ring takes the noisy copy of the last turn and what the sky shows', () => {
  for (const s of [sense({ turned: 0.05, n1: 0.6, n2: -0.4, n4: 0.3 }), sense({ turned: -0.08, n1: -1, n2: 1, n4: -1, day: 0.5 }), sense({ turned: 0.02, day: 0, heading: 2 })]) {
    const v = ant(), before = new Float32Array(v.e), want = new Float32Array(N), sky = new Float32Array(N);
    skyInput(sky, s.heading + MODEL.SKY_NOISE * s.n2, s.day);
    ringStep(before, want, wire.ringW, s.turned * (1 + MODEL.EFF_NOISE * s.n1) + MODEL.EFF_ADD * s.n4, sky);
    run(v, INTACT, s);
    for (let i = 0; i < N; i++) assert.ok(Math.abs(v.e[i] - want[i]) < 1e-7, `wedge ${i}`);
  }
});
test('compass: each of the three dice and the daylight matters', () => {
  const base = sense({ turned: 0.05, n1: 0.5, n2: 0.5, n4: 0.5 });
  const ring = (over) => { const v = ant(); run(v, INTACT, { ...base, ...over }); return [...v.e].join(); };
  for (const over of [{ n1: -0.5 }, { n2: -0.5 }, { n4: -0.5 }, { day: 0 }, { heading: 1.4 }, { turned: -0.05 }]) assert.notEqual(ring(over), ring({}));
  assert.equal(ring({ n3: 0.9 }), ring({}));                             // the search noise is not the compass's
});
test('remember: the home vector takes the distance walked on the ring as it now is', () => {
  const s = sense({ walked: 0.5, turned: 0.03 }), v = ant(), ref = copy(v), sky = new Float32Array(N), e2 = new Float32Array(N);
  skyInput(sky, s.heading, s.day);
  const total = ringStep(ref.e, e2, wire.ringW, s.turned, sky);
  accumulate(ref.h, e2, total, 0.5);
  run(v, INTACT, s);
  for (let i = 0; i < N; i++) assert.ok(Math.abs(v.h[i] - ref.h[i]) < 1e-7);
  assert.ok([...v.h].some((x) => Math.abs(x - REST) > 1e-4));
  const still = ant(); run(still, INTACT, sense({ walked: 0 }));
  assert.deepEqual([...still.h], new Array(N).fill(REST));
});
test('no compass: the ring is silent and the home vector never moves', () => {
  const v = ant(); const { out } = run(v, { ...INTACT, noCX: true }, sense({ walked: 0.5, laden: true, n3: 0 }));
  assert.deepEqual([...v.e], new Array(N).fill(0));
  assert.deepEqual([...v.h], new Array(N).fill(REST));
  assert.equal(out[O.TURN], 0);                                          // nothing to steer by
});

// a home vector for an ant that walked 40 cells along heading 0: home lies behind it
const walkedOut = (v) => { const e = new Float32Array(N); seedBump(e, 0, wire.ringW); const sum = [...e].reduce((a, x) => a + x, 0); for (let t = 0; t < 80; t++) accumulate(v.h, e, sum, 0.5); };
const steerOf = (v, s, goal) => { const ref = copy(v), sky = new Float32Array(N), e2 = new Float32Array(N); skyInput(sky, s.heading + MODEL.SKY_NOISE * s.n2, s.day); const total = ringStep(ref.e, e2, wire.ringW, s.turned * (1 + MODEL.EFF_NOISE * s.n1) + MODEL.EFF_ADD * s.n4, sky); accumulate(ref.h, e2, total, s.walked); return steer(e2, ref.h, goal); };
test('steer: a laden ant steers by the home vector', () => {
  const v = ant(walkedOut), s = sense({ laden: true });
  const want = steerOf(v, s, null);
  assert.ok(Math.abs(want) > 0.05);
  assert.ok(Math.abs(run(v, INTACT, s).turn - want) < 1e-6);
});
test('steer: an unladen ant with a feeder vector steers by memory minus that vector, and a laden one ignores it', () => {
  const goal = (x) => { walkedOut(x); x.goal.set(x.h); reset(x.h); };      // the food is 40 cells out along 0; the ant is back in the nest
  const v = ant(goal), s = sense({ hasGoal: true });
  const want = steerOf(v, s, v.goal);
  assert.ok(Math.abs(want) > 0.05);
  const r = run(v, INTACT, s);
  assert.ok(Math.abs(r.turn - want) < 1e-6); assert.equal(r.out[O.AT_END], 0);
  const laden = ant(goal), sl = sense({ hasGoal: true, laden: true });
  assert.ok(Math.abs(run(laden, INTACT, sl).turn - steerOf(ant(goal), sl, null)) < 1e-6);
  assert.notEqual(Math.fround(steerOf(ant(goal), sl, null)), Math.fround(want));
});
test('steer: at the end of the feeder vector the ant is told so; exactly GAP_EPS from it, it is not there yet', () => {
  const near = (delta) => ant((x) => { x.goal.set(x.h); x.goal[3] = REST + delta; });
  assert.equal(run(near(MODEL.GAP_EPS / 2), INTACT, sense({ hasGoal: true })).out[O.AT_END], 1);
  assert.equal(run(near(MODEL.GAP_EPS), INTACT, sense({ hasGoal: true })).out[O.AT_END], 0);
  assert.equal(run(near(0), INTACT, sense({ hasGoal: true })).out[O.AT_END], 1);
  assert.equal(run(near(0), INTACT, sense({ hasGoal: false })).out[O.AT_END], 0);          // no feeder vector, no end of one
  assert.equal(run(near(0), INTACT, sense({ hasGoal: true, laden: true })).out[O.AT_END], 0);
});
test('steer: an unladen ant with no feeder vector wanders until its bout is over, then steers home', () => {
  const s = (age) => sense({ age });
  assert.equal(run(ant(walkedOut), INTACT, s(MODEL.BOUT)).turn, 0);                         // exactly BOUT frames out: still searching
  const over = run(ant(walkedOut), INTACT, s(MODEL.BOUT + 1));
  assert.ok(Math.abs(over.turn - steerOf(ant(walkedOut), s(MODEL.BOUT + 1), null)) < 1e-6); assert.ok(Math.abs(over.turn) > 0.05);
  assert.equal(run(ant(walkedOut), INTACT, s(0)).turn, 0);
  const withGoal = ant((x) => { walkedOut(x); x.goal.set(x.h); });                          // a feeder vector that is already reached: nothing to steer by
  assert.equal(run(withGoal, INTACT, sense({ hasGoal: true, age: MODEL.BOUT + 50 })).turn, 0);   // and the bout rule does not apply to an ant that has one
});

test('search: the random turn is small when the verdict is trusted, larger when it is handed on, and scaled by the colony', () => {
  const trusted = ant((x) => { x.co[0] = 50; x.co[1] = 1; x.co[2] = 0; });                 // a baseline of "no idea": entropy 1 is normal
  const a = run(trusted, INTACT, sense({ n3: 0.5 }));
  assert.equal(a.out[O.ROUTE], 0); assert.ok(Math.abs(a.turn - MODEL.NOISE_LO * 0.5) < 1e-7);
  const b = run(ant(), INTACT, sense({ n3: 0.5 }));
  assert.equal(b.out[O.ROUTE], 1); assert.ok(Math.abs(b.turn - MODEL.NOISE_HI * 0.5) < 1e-7);
  assert.ok(Math.abs(run(ant(), INTACT, sense({ n3: 0.5, wander: 1.1 })).turn - MODEL.NOISE_HI * 0.55) < 1e-7);
  assert.ok(Math.abs(run(ant(), INTACT, sense({ n3: -0.5 })).turn + MODEL.NOISE_HI * 0.5) < 1e-7);
  assert.ok(MODEL.NOISE_HI > MODEL.NOISE_LO);
});
test('no coordinator: the random turn is the same size whatever the verdict', () => {
  const mid = 0.5 * (MODEL.NOISE_LO + MODEL.NOISE_HI);
  const trusted = ant((x) => { x.co[0] = 50; x.co[1] = 1; x.co[2] = 0; });
  assert.ok(Math.abs(run(trusted, { ...INTACT, fixedNoise: true }, sense({ n3: 0.5 })).turn - mid * 0.5) < 1e-7);
  assert.ok(Math.abs(run(ant(), { ...INTACT, fixedNoise: true }, sense({ n3: 0.5 })).turn - mid * 0.5) < 1e-7);
});
test('steer: the turn is the vector, plus G_MB times the difference in value between the antennae, plus the search noise', () => {
  const v = ant(walkedOut), s = sense({ laden: true, oP: od(0, 0, 0, 0.8, 0), n3: 0.25 });
  const r = run(v, INTACT, s);
  const search = r.out[O.ROUTE] === 1 ? MODEL.NOISE_HI : MODEL.NOISE_LO;
  const want = steerOf(ant(walkedOut), s, null) + MODEL.G_MB * (r.out[O.VP] - r.out[O.VM]) + search * 0.25;
  assert.ok(Math.abs(r.turn - want) < 1e-5);
  assert.ok(Math.abs(MODEL.G_MB * r.out[O.VP]) > 0.05);
  const swapped = run(ant(walkedOut), INTACT, sense({ laden: true, oM: od(0, 0, 0, 0.8, 0), n3: 0.25 }));
  assert.ok(Math.abs((r.turn - steerOf(ant(walkedOut), s, null)) + (swapped.turn - steerOf(ant(walkedOut), s, null)) - 2 * search * 0.25) < 1e-4);   // the smell pulls the other way
});

test('learn: the trace grows from this frame\'s Kenyon rates, and reward depresses the traced avoid synapses', () => {
  const food = od(0, 0, 0.6, 0, 0), s = sense({ oP: food, reward: 1 }), v = ant(), ref = copy(v);
  run(v, INTACT, s);
  const g = new Float32Array(32), act = new Float32Array(K); glomeruli(g, food, false); kenyon(act, g, wire.claws, K);
  trace(ref.el, act, new Float32Array(K), K);
  learn(ref.w, ref.el, K, 1, 0);
  assert.deepEqual([...v.el], [...ref.el]); assert.deepEqual([...v.w], [...ref.w]);
  assert.ok([...v.w].some((x, i) => i >= K && x < ant().w[i] - 1e-4));
});
test('learn: punishment depresses the traced approach synapses', () => {
  const food = od(0, 0, 0.6, 0, 0), v = ant(), before = ant();
  run(v, INTACT, sense({ oP: food, punish: 1, reward: 1 }));              // reward given too, so no broken promise is added
  assert.ok([...v.w].some((x, i) => i < K && x < before.w[i] - 1e-4));
});
test('learn: a promise of food that brings none is punished by OMIT of the promise; a promise kept is not', () => {
  const food = od(0, 0, 0.6, 0, 0), v = ant(), ref = copy(v);
  const r = run(v, INTACT, sense({ oP: food, oM: food }));
  const g = new Float32Array(32), act = new Float32Array(K); glomeruli(g, food, false); kenyon(act, g, wire.claws, K);
  trace(ref.el, act, act, K);
  const promise = Math.max(0, 0.5 * (r.out[O.VP] + r.out[O.VM]));
  assert.ok(promise > 0.05);
  learn(ref.w, ref.el, K, 0, MODEL.OMIT * promise);
  for (let i = 0; i < 2 * K; i++) assert.ok(Math.abs(v.w[i] - ref.w[i]) < 1e-7, `weight ${i}`);
  assert.ok([...v.w].some((x, i) => i < K && x < MODEL.W0 - 1e-6));
  const kept = ant(); run(kept, INTACT, sense({ oP: food, oM: food, reward: 1 }));
  for (let k = 0; k < K; k++) assert.equal(kept.w[k], MODEL.W0);            // the approach half is untouched when the reward came
  const dreaded = ant((x) => { x.w.fill(MODEL.W0); for (let k = 0; k < K; k += 3) x.w[k] = 0.1; });   // an odour of negative value promises nothing
  const was = [...dreaded.w]; const d = run(dreaded, INTACT, sense({ oP: food, oM: food }));
  assert.ok(d.out[O.VP] < 0); assert.deepEqual([...dreaded.w], was);
});
test('learn: on a rest frame every synapse drifts back toward rest, and on no other', () => {
  const v = ant(), ref = copy(v); run(v, INTACT, sense({ rest: true })); recover(ref.w, K);
  assert.deepEqual([...v.w], [...ref.w]);
  const still = ant(), was = [...still.w]; run(still, INTACT, sense({ rest: false })); assert.deepEqual([...still.w], was);
});
test('not plastic: no trace, no depression, no drift, whatever the dopamine', () => {
  const v = ant(), before = copy(v);
  run(v, { ...INTACT, plastic: false }, sense({ oP: od(0, 0, 0.6, 0, 0), reward: 1, punish: 1, rest: true }));
  assert.deepEqual([...v.w], [...before.w]); assert.deepEqual([...v.el], [...before.el]);
});
