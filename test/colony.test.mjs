import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, KO_FRAMES, SIDE_ID, MODES, TALLY, isColony, makeColony, place, stepAnts, resize, lone } from '../kernel/colony.mjs';
import { makeWorld, generate, carve, setNest, NONE } from '../kernel/world.mjs';
import { MODEL } from '../kernel/params.mjs';
import { tri, uni } from '../kernel/dice.mjs';
import { genomeOf, wiring, scramble } from '../kernel/genome.mjs';
import { tip, cell, script, deposit, stride, drag, limit, wrap, free } from '../kernel/body.mjs';
import { seedBump, bumpAngle, N as WEDGES } from '../kernel/ring.mjs';
import { REST, harmonicOf, decode } from '../kernel/homevec.mjs';
import { recover } from '../kernel/learn.mjs';

const K = 8, BYTES = new TextEncoder().encode('colony test'), W = 40, H = 30;
// a tank with one big open hall, the player's nest at the left and (when asked) the rival's at the right
function setup(o = {}) {
  const w = makeWorld(W, H); generate(w, 1, { pebbles: 0, pockets: 0 });
  carve(w, 20, 17, 17.5, 9.5);
  setNest(w, 0, 8, 17, 3); if (o.rival) setNest(w, 1, 32, 17, 3);
  const col = makeColony({ N: o.N || 1, K: o.K || K, bytes: BYTES, mode: o.mode || 'circuit', side: o.side || 0, seed: 5 });
  place(col, w);
  return { w, col };
}
// put ant a somewhere in the open hall, facing th, with whatever else is asked
function put(col, a, x, y, th, more = {}) {
  const b = a * B.SIZE; col.body[b + B.X] = x; col.body[b + B.Y] = y; col.body[b + B.TH] = th;
  for (const [k, v] of Object.entries(more)) col.body[b + B[k]] = v;
  seedBump(col.v[a].e, th, col.ringW);
}
const get = (col, a, k) => col.body[a * B.SIZE + B[k]];
const at = (x, y) => y * W + x;
const tr = (col) => col.genome.traits;
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

test('the record of an ant and of a frame are laid out as documented', () => {
  assert.deepEqual({ ...B }, { X: 0, Y: 1, TH: 2, LADEN: 3, AGE: 4, ODO: 5, PEND: 6, KO: 7, WALK: 8, TURN: 9, MOVED: 10, PX: 11, PY: 12, HX: 13, HY: 14, ROUTE: 15, BLOCK: 16, GOAL: 17, GIVE: 18, WINS: 19, SIZE: 20 });
  assert.deepEqual([...MODES], ['circuit', 'random', 'scripted', 'ablate-cx', 'ablate-mb', 'frozen', 'coord-off']);
  assert.deepEqual([...TALLY], ['delivered', 'pickups', 'straight', 'walked', 'kcFired', 'kcCells', 'routed', 'steps', 'knocked', 'raids', 'home', 'away']);
  assert.equal(KO_FRAMES, 300); assert.equal(SIDE_ID, 65536);
});

test('makeColony: N ants, each with its own copy of the brain the bytes wire', () => {
  const col = makeColony({ N: 3, K: 64, bytes: BYTES, mode: 'circuit', side: 0, seed: 5 }), g = genomeOf(BYTES), wire = wiring(BYTES, 64);
  assert.equal(isColony(col), true);
  assert.equal(col.N, 3); assert.equal(col.K, 64); assert.equal(col.side, 0); assert.equal(col.mode, 'circuit');
  assert.equal(col.key, (g.key ^ Math.imul(5, 2654435761)) >>> 0);
  assert.deepEqual([...col.claws], [...wire.claws]); assert.deepEqual([...col.ringW], [...wire.ringW]);
  for (let a = 0; a < 3; a++) { assert.deepEqual([...col.v[a].w], [...wire.w]); assert.equal(col.v[a].co[0], MODEL.CO_PRIOR_N); assert.ok(close(col.v[a].co[1], MODEL.CO_PRIOR_MEAN)); }
  col.v[1].w[0] = 0.9; assert.notEqual(col.v[0].w[0], col.v[1].w[0]);                         // each ant's synapses are its own
  const rest = new Float32Array(WEDGES); seedBump(rest, 0, col.ringW); assert.equal(col.harmonic, harmonicOf(rest)); assert.ok(col.harmonic > 1);
  assert.equal(col.body.length, 3 * B.SIZE); assert.equal(col.w.length, 3 * 128); assert.equal(col.act.length, 3 * 128); assert.equal(col.el.length, 3 * 64);
});
test('makeColony: each mode switches off exactly what it names', () => {
  const flags = (mode) => { const c = makeColony({ N: 1, K: 8, bytes: BYTES, mode }); return [c.scripted, c.noCX, c.noMB, c.fixedNoise, c.plastic].map(Number).join(''); };
  assert.equal(flags('circuit'), '00001'); assert.equal(flags('scripted'), '10000'); assert.equal(flags('ablate-cx'), '01001');
  assert.equal(flags('ablate-mb'), '00100'); assert.equal(flags('coord-off'), '00011'); assert.equal(flags('frozen'), '00000'); assert.equal(flags('random'), '00000');
  const rnd = makeColony({ N: 1, K: 8, bytes: BYTES, mode: 'random', seed: 5 }), s = scramble(8, genomeOf(BYTES).key ^ 5, uni);
  assert.deepEqual([...rnd.w0], [...s.w]); assert.deepEqual([...rnd.ringW], [...s.ringW]);
  assert.notDeepEqual([...rnd.w0], [...makeColony({ N: 1, K: 8, bytes: BYTES, mode: 'frozen', seed: 5 }).w0]);
});
test('makeColony: the size is 1 to 4096, the layer a cube of cubes, the mode one that exists', () => {
  const ok = (over) => makeColony({ N: 1, K: 8, bytes: BYTES, mode: 'circuit', ...over });
  for (const N of [1, 4096]) assert.equal(ok({ N }).N, N);
  for (const bad of [{ N: 0 }, { N: 4097 }, { N: 1.5 }, { N: '1' }, { N: -3 }, { K: 9 }, { K: 0 }, { mode: 'clever' }, { mode: undefined }, { mode: 7 }]) assert.equal(ok(bad), null);
  for (const none of [null, undefined, 7, 'x']) assert.equal(makeColony(none), null);
  assert.equal(ok({ side: 1 }).side, 1); for (const s of [0, 2, '1', null, true]) assert.equal(ok({ side: s }).side, 0);
  const empty = genomeOf(new Uint8Array(0));
  for (const b of [null, 'text', [1, 2], undefined]) assert.equal(ok({ bytes: b }).genome.digest, empty.digest);
  for (const seed of [NaN, '5', null, Infinity]) assert.equal(ok({ seed }).key, ok({ seed: 0 }).key);
  assert.notEqual(ok({ seed: 5 }).key, ok({ seed: 6 }).key); assert.equal(ok({ seed: 5.9 }).key, ok({ seed: 5 }).key);
  for (const fake of [null, {}, { ...ok({}) }, 7]) assert.equal(isColony(fake), false);
});

test('place: every ant in its nest, facing its own way, compass settled, nothing remembered', () => {
  const { w, col } = setup({ N: 6 }), nest = w.nest[0];
  for (let a = 0; a < 6; a++) {
    const th = (uni(col.key, a, 0, 41) * 2 - 1) * Math.PI, r = uni(col.key, a, 1, 41) * (nest.r - 1);
    assert.ok(close(get(col, a, 'X'), nest.x + r * Math.cos(th * 3.1), 1e-5)); assert.ok(close(get(col, a, 'Y'), nest.y + r * Math.sin(th * 3.1), 1e-5)); assert.ok(close(get(col, a, 'TH'), th, 1e-6));
    assert.ok(Math.hypot(get(col, a, 'X') - nest.x, get(col, a, 'Y') - nest.y) <= nest.r - 1 + 1e-5);
    assert.equal(get(col, a, 'PEND'), -1); assert.equal(get(col, a, 'HX'), get(col, a, 'X')); assert.equal(get(col, a, 'HY'), get(col, a, 'Y'));
    for (const k of ['LADEN', 'AGE', 'ODO', 'KO', 'WALK', 'TURN', 'MOVED', 'GOAL', 'GIVE', 'WINS', 'BLOCK']) assert.equal(get(col, a, k), 0);
    let d = bumpAngle(col.v[a].e) - th; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; assert.ok(Math.abs(d) < 0.12);
    assert.deepEqual([...col.v[a].h], new Array(WEDGES).fill(REST));
  }
});
test('place: only the ants asked for, and only when there is a colony, a tank and a nest', () => {
  const { w, col } = setup({ N: 6 });
  col.body.fill(7);
  assert.equal(place(col, w, 2, 4), 2);
  for (let a = 0; a < 6; a++) assert.equal(get(col, a, 'LADEN'), a === 2 || a === 3 ? 0 : 7);
  col.body.fill(7); assert.equal(place(col, w, 4), 2); assert.equal(get(col, 3, 'LADEN'), 7); assert.equal(get(col, 4, 'LADEN'), 0); assert.equal(get(col, 5, 'LADEN'), 0);
  col.body.fill(7); assert.equal(place(col, w, -3, 2), 2); assert.equal(get(col, 0, 'LADEN'), 0); assert.equal(get(col, 2, 'LADEN'), 7);
  col.body.fill(7); assert.equal(place(col, w, 4, 99), 2); assert.equal(get(col, 5, 'LADEN'), 0);
  col.body.fill(7); assert.equal(place(col, w, 4, 2), 0); assert.equal(place(col, w, 3, 3), 0); assert.equal(get(col, 3, 'LADEN'), 7);
  col.body.fill(7); assert.equal(place(col, w, '0', 1.5), 6); assert.equal(get(col, 5, 'LADEN'), 0);       // what is not a whole number is "from the first" and "to the last"
  assert.equal(place(col, w), 6);
  assert.equal(place({ ...col }, w), 0); assert.equal(place(col, { ...w }), 0); assert.equal(place(null, w), 0);
  const bare = makeWorld(W, H); generate(bare, 1, {}); assert.equal(place(col, bare), 0);                   // a tank with no nest
  const rival = makeColony({ N: 2, K, bytes: BYTES, mode: 'scripted', side: 1 }); assert.equal(place(rival, w), 0);   // the rival has no nest in this tank
});

test('stepAnts: nothing happens without a colony, a tank, a nest and a whole frame number', () => {
  const { w, col } = setup({ N: 2 }), before = [...col.body];
  for (const bad of [[{ ...col }, w, 0], [null, w, 0], [col, { ...w }, 0], [col, null, 0], [col, w, 0.5], [col, w, '0'], [col, w, NaN], [col, w, undefined]]) assert.equal(stepAnts(...bad, {}, {}, null), 0);
  const bare = makeWorld(W, H); generate(bare, 1, {}); assert.equal(stepAnts(col, bare, 0, {}, {}, null), 0);
  assert.deepEqual([...col.body], before);
  assert.equal(stepAnts(col, w, 0, {}, {}, null), 2);
  assert.notDeepEqual([...col.body], before);
  for (const loose of [[null, null, null], [undefined, undefined, undefined], [7, 'x', 7], [{}, {}, 'log']]) assert.equal(stepAnts(col, w, 1, ...loose), 2);   // no environment, no tally, no log: all fine
});
test('stepAnts: the tally starts every count at zero, keeps what was already counted, and counts the steps', () => {
  const { w, col } = setup({ N: 3 }), T = { steps: 10, delivered: 'lots', raids: NaN };
  stepAnts(col, w, 0, {}, T, null);
  assert.equal(T.steps, 13); assert.equal(T.delivered, 0); assert.equal(T.raids, 0);
  for (const k of TALLY) assert.equal(typeof T[k], 'number');
  assert.equal(T.home, 3);                                                                                 // all three are in the nest
  stepAnts(col, w, 1, {}, T, null); assert.equal(T.steps, 16);
});

test('a knocked-out ant waits its frames out, then starts again in the nest', () => {
  const { w, col } = setup({ N: 2 });
  put(col, 0, 20, 17, 0, { KO: 2, LADEN: 1, GOAL: 1, WINS: 3 });
  const T = {}; assert.equal(stepAnts(col, w, 0, {}, T, null), 1);                                          // only the other ant stepped
  assert.equal(get(col, 0, 'KO'), 1); assert.equal(get(col, 0, 'X'), 20); assert.equal(get(col, 0, 'LADEN'), 1);
  assert.equal(stepAnts(col, w, 1, {}, T, null), 1);
  assert.equal(get(col, 0, 'KO'), 0); assert.equal(get(col, 0, 'LADEN'), 0); assert.equal(get(col, 0, 'GOAL'), 0); assert.equal(get(col, 0, 'WINS'), 0);
  assert.ok(Math.hypot(get(col, 0, 'X') - 8, get(col, 0, 'Y') - 17) <= 2 + 1e-5);                            // back in the nest, not yet moved
  assert.equal(stepAnts(col, w, 2, {}, T, null), 2);
  assert.equal(T.steps, 4);
});

test('grasp: the ant that won last frame\'s claim picks the grain up, and remembers where', () => {
  const { w, col } = setup({ N: 2 }), ci = at(20, 17);
  put(col, 1, 20.5, 17.5, 0, { PEND: ci, ODO: 9, AGE: 50, HX: 9, HY: 17 });
  col.v[1].h[3] = 0.7;
  w.winner[ci] = 1;
  const T = {}, log = [];
  stepAnts(col, w, 7, {}, T, log);
  assert.equal(get(col, 1, 'LADEN'), 1); assert.equal(get(col, 1, 'WINS'), 1); assert.equal(get(col, 1, 'GOAL'), 1); assert.equal(get(col, 1, 'GIVE'), 0); assert.equal(get(col, 1, 'PEND'), -1);
  assert.equal(get(col, 1, 'PX'), 20.5); assert.equal(get(col, 1, 'PY'), 17.5); assert.equal(get(col, 1, 'AGE'), 1); assert.equal(T.pickups, 1);
  assert.ok(close(get(col, 1, 'ODO'), get(col, 1, 'MOVED')));                                              // the odometer restarts at the grain
  assert.ok(close(col.v[1].goal[3], 0.7, 1e-3)); assert.ok([...col.v[1].goal].every((x, i) => i === 3 || close(x, REST, 1e-3)));   // the feeder vector is the home vector as it stood
  assert.equal(log.length, 1);
  const hv = decode(Float32Array.from(col.v[1].goal), col.harmonic);
  assert.equal(log[0].t, 7); assert.equal(log[0].ant, 1); assert.ok(close(log[0].dist, Math.hypot(9 - 20.5, 17 - 17.5), 1e-5)); assert.ok(close(log[0].err, Math.hypot(hv[0] - (9 - 20.5), hv[1] - (17 - 17.5)), 1e-4));
});
test('grasp: a claim that lost is forgotten; no pending claim, no grasp; the log is only for circuit ants and only when it is a list', () => {
  const { w, col } = setup({ N: 2 }), ci = at(20, 17);
  put(col, 1, 20.5, 17.5, 0, { PEND: ci }); w.winner[ci] = 0;                                              // ant 0 won it, not ant 1
  const T = {}; stepAnts(col, w, 0, {}, T, []);
  assert.equal(get(col, 1, 'LADEN'), 0); assert.equal(get(col, 1, 'PEND'), -1); assert.equal(T.pickups, 0);
  put(col, 1, 20.5, 17.5, 0, { PEND: -1 }); w.winner[ci] = 1; w.winner.fill(1);                             // the winner list names it everywhere, but it claimed nothing
  stepAnts(col, w, 1, {}, T, []); assert.equal(get(col, 1, 'LADEN'), 0);
  const s = setup({ mode: 'scripted' }); put(s.col, 0, 20.5, 17.5, 0, { PEND: ci }); s.w.winner[ci] = 0;
  const log = []; stepAnts(s.col, s.w, 0, {}, {}, log); assert.equal(get(s.col, 0, 'LADEN'), 1); assert.equal(log.length, 0);
  const c = setup(); put(c.col, 0, 20.5, 17.5, 0, { PEND: ci }); c.w.winner[ci] = 0;
  for (const notList of [null, undefined, {}, 'log', 7]) assert.equal(stepAnts(c.col, c.w, 0, {}, {}, notList), 1);
  assert.equal(get(c.col, 0, 'LADEN'), 1);
});
test('grasp: a rival ant is known by its side as well as its number', () => {
  const { w } = setup({ rival: true }), rival = makeColony({ N: 2, K, bytes: BYTES, mode: 'scripted', side: 1, seed: 5 }); place(rival, w);
  const ci = at(20, 17);
  put(rival, 1, 20.5, 17.5, 0, { PEND: ci }); w.winner[ci] = 1;                                              // ant 1 of the OTHER colony won
  stepAnts(rival, w, 0, {}, {}, null); assert.equal(get(rival, 1, 'LADEN'), 0);
  put(rival, 1, 20.5, 17.5, 0, { PEND: ci }); w.winner[ci] = SIDE_ID + 1;
  stepAnts(rival, w, 1, {}, {}, null); assert.equal(get(rival, 1, 'LADEN'), 1);
});

test('fight: an ant outnumbered on its cell last frame is knocked out, drops its grain, and claims nothing', () => {
  const { w, col } = setup({ N: 2, rival: true }), ci = at(20, 17);
  put(col, 0, 20.5, 17.5, 0, { LADEN: 1 }); put(col, 1, 12.5, 12.5, 0);
  w.presPrev[w.n + ci] = 2; w.presPrev[ci] = 1; w.grain[ci] = 5;
  const T = {}; stepAnts(col, w, 0, {}, T, null);
  assert.equal(T.knocked, 1); assert.equal(get(col, 0, 'KO'), KO_FRAMES); assert.equal(get(col, 0, 'LADEN'), 0);
  const now = cell(get(col, 0, 'X'), get(col, 0, 'Y'), W);
  assert.equal(w.drop[now], 1);                                                                             // the grain falls where the ant now is
  assert.equal(get(col, 1, 'KO'), 0);
  const u = setup({ rival: true }); put(u.col, 0, 20.5, 17.5, 0); u.w.presPrev[u.w.n + ci] = 1; u.w.grain.fill(3);
  stepAnts(u.col, u.w, 0, {}, {}, null);
  assert.equal(get(u.col, 0, 'KO'), KO_FRAMES); assert.equal(get(u.col, 0, 'PEND'), -1); assert.equal(u.w.drop.reduce((a, x) => a + x, 0), 0);   // unladen: nothing to drop, and no claim on the grain underfoot
  assert.equal(u.w.claim.every((c) => c === NONE), true);
});
test('fight: even numbers hold; the rival is knocked out by the same rule, read from the other side', () => {
  const { w, col } = setup({ rival: true }), ci = at(20, 17);
  put(col, 0, 20.5, 17.5, 0); w.presPrev[w.n + ci] = 2; w.presPrev[ci] = 2;
  const T = {}; stepAnts(col, w, 0, {}, T, null); assert.equal(T.knocked, 0); assert.equal(get(col, 0, 'KO'), 0);
  const rival = makeColony({ N: 1, K, bytes: BYTES, mode: 'scripted', side: 1, seed: 5 }); place(rival, w);
  put(rival, 0, 20.5, 17.5, 0); w.presPrev[w.n + ci] = 1; w.presPrev[ci] = 2;                                // two of the player's ants to one of the rival's
  const R = {}; stepAnts(rival, w, 0, {}, R, null); assert.equal(R.knocked, 1);
  put(rival, 0, 20.5, 17.5, 0, { KO: 0 }); w.presPrev[w.n + ci] = 3; w.presPrev[ci] = 2;
  const R2 = {}; stepAnts(rival, w, 1, {}, R2, null); assert.equal(R2.knocked, 0);
});

test('nest: a laden ant inside drops its grain; how straight it came is counted from where it grasped it', () => {
  const { w, col } = setup(), nest = w.nest[0];
  put(col, 0, nest.x + 1, nest.y, 0, { LADEN: 1, PX: 28, PY: 17, ODO: 31, AGE: 60, HX: 1, HY: 1 });
  col.v[0].h.fill(0.9);
  const T = {}; stepAnts(col, w, 0, {}, T, null);
  assert.equal(get(col, 0, 'LADEN'), 0); assert.equal(T.delivered, 1); assert.equal(T.home, 1);
  assert.ok(close(T.straight, Math.hypot(28 - nest.x, 17 - nest.y) - nest.r)); assert.equal(T.walked, 31);
  assert.equal(get(col, 0, 'AGE'), 1); assert.equal(get(col, 0, 'HX'), nest.x + 1); assert.equal(get(col, 0, 'HY'), nest.y);
  for (const x of col.v[0].h) assert.ok(Math.abs(x - REST) < 0.01);                                         // the home vector starts again from zero
  const near = setup(); put(near.col, 0, nest.x + 1, nest.y, 0, { LADEN: 1, PX: nest.x + 1, PY: nest.y, ODO: 4 });
  const N2 = {}; stepAnts(near.col, near.w, 0, {}, N2, null); assert.equal(N2.straight, 0);                   // grasped inside the nest: no distance, never a negative one
});
test('nest: an unladen ant inside has its home vector reset too; exactly on the rim is outside', () => {
  const { w, col } = setup(), nest = w.nest[0];
  put(col, 0, nest.x, nest.y + 2, 0, { AGE: 400 }); col.v[0].h.fill(0.9);
  const T = {}; stepAnts(col, w, 0, {}, T, null);
  assert.equal(T.home, 1); assert.equal(T.delivered, 0); assert.equal(get(col, 0, 'AGE'), 1); for (const x of col.v[0].h) assert.ok(Math.abs(x - REST) < 0.01);
  const rim = setup(); put(rim.col, 0, nest.x + nest.r, nest.y, 0, { LADEN: 1, AGE: 400 });
  const R = {}; stepAnts(rim.col, rim.w, 0, {}, R, null);
  assert.equal(R.home, 0); assert.equal(R.delivered, 0); assert.equal(get(rim.col, 0, 'LADEN'), 1); assert.equal(get(rim.col, 0, 'AGE'), 401);
  const inside = setup(); put(inside.col, 0, nest.x + nest.r - 0.01, nest.y, 0, { LADEN: 1 });
  const I = {}; stepAnts(inside.col, inside.w, 0, {}, I, null); assert.equal(I.delivered, 1);
});

test('raid: inside the other colony\'s nest an unladen ant takes a grain if the larder holds one', () => {
  const { w, col } = setup({ rival: true }), foe = w.nest[1];
  put(col, 0, foe.x + 1, foe.y, 0, { ODO: 12, AGE: 300 });
  const T = {}; stepAnts(col, w, 0, { foeStore: 4 }, T, null);
  assert.equal(T.raids, 1); assert.equal(T.away, 1); assert.equal(T.home, 0); assert.equal(get(col, 0, 'LADEN'), 1); assert.equal(get(col, 0, 'GOAL'), 1); assert.equal(get(col, 0, 'WINS'), 1);
  assert.equal(get(col, 0, 'PX'), foe.x + 1); assert.equal(get(col, 0, 'AGE'), 1); assert.equal(T.pickups, 0);
  const empty = setup({ rival: true }); put(empty.col, 0, foe.x + 1, foe.y, 0);
  for (const store of [0, -3, NaN, undefined, 'full']) { const E = {}; stepAnts(empty.col, empty.w, 0, { foeStore: store }, E, null); assert.equal(E.raids, 0); assert.equal(E.away, 1); put(empty.col, 0, foe.x + 1, foe.y, 0); }
  assert.equal(get(empty.col, 0, 'LADEN'), 0);
  const laden = setup({ rival: true }); put(laden.col, 0, foe.x + 1, foe.y, 0, { LADEN: 1, WINS: 2 });
  const L = {}; stepAnts(laden.col, laden.w, 0, { foeStore: 4 }, L, null); assert.equal(L.raids, 0); assert.equal(L.away, 1); assert.equal(get(laden.col, 0, 'WINS'), 2);
  const rim = setup({ rival: true }); put(rim.col, 0, foe.x - foe.r, foe.y, 0);
  const R = {}; stepAnts(rim.col, rim.w, 0, { foeStore: 4 }, R, null); assert.equal(R.away, 0); assert.equal(R.raids, 0);            // exactly on the rim is outside
  const alone = setup(); put(alone.col, 0, 32, 17, 0);                                                      // no rival in this tank: nothing to raid, nothing breaks
  const A = {}; stepAnts(alone.col, alone.w, 0, { foeStore: 4 }, A, null); assert.equal(A.away, 0); assert.equal(A.raids, 0);
});
test('raid: the rival raids the player by the same rule', () => {
  const { w } = setup({ rival: true }), rival = makeColony({ N: 1, K, bytes: BYTES, mode: 'scripted', side: 1, seed: 5 }); place(rival, w);
  put(rival, 0, w.nest[0].x + 1, w.nest[0].y, 0);
  const T = {}; stepAnts(rival, w, 0, { foeStore: 1 }, T, null); assert.equal(T.raids, 1); assert.equal(T.away, 1); assert.equal(get(rival, 0, 'LADEN'), 1);
  const home = {}; put(rival, 0, w.nest[1].x, w.nest[1].y + 1, 0, { LADEN: 0 }); stepAnts(rival, w, 1, { foeStore: 1 }, home, null); assert.equal(home.home, 1); assert.equal(home.raids, 0);
});

// what the SCRIPT does with an odour laid under one antenna: the plainest way to see which odours an ant is shown
function scripted(side, field, laden, which) {
  const { w } = setup({ rival: true }), col = makeColony({ N: 1, K, bytes: BYTES, mode: 'scripted', side, seed: 5 }); place(col, w);
  put(col, 0, 20.5, 17.5, 0, { LADEN: laden });
  w.f[field * w.n + tip(20.5, 17.5, 0, which, W, H)] = 1;
  stepAnts(col, w, 3, {}, {}, null);
  const noise = tr(col).wander * tri(col.key, 3, side * SIDE_ID, 3);
  return { turn: get(col, 0, 'TURN'), toward: limit(script(which === 1 ? 1 : 0, which === 1 ? 0 : 1, noise)), blind: limit(script(0, 0, noise)) };
}
test('sense: an unladen ant looks for its own trail and for food; a laden one for its own home mark and nest', () => {
  for (const [side, own] of [[0, { trail: 0, home: 1, nest: 3 }], [1, { trail: 4, home: 5, nest: 6 }]]) {
    for (const which of [1, -1]) {
      for (const f of [own.trail, 2]) { const r = scripted(side, f, 0, which); assert.ok(close(r.turn, r.toward), `side ${side} field ${f} unladen`); assert.notEqual(r.toward, r.blind); }
      for (const f of [own.home, own.nest]) { const r = scripted(side, f, 0, which); assert.ok(close(r.turn, r.blind), `side ${side} field ${f} unladen is not looked for`); }
      for (const f of [own.home, own.nest]) { const r = scripted(side, f, 1, which); assert.ok(close(r.turn, r.toward), `side ${side} field ${f} laden`); }
      for (const f of [own.trail, 2]) { const r = scripted(side, f, 1, which); assert.ok(close(r.turn, r.blind), `side ${side} field ${f} laden is not looked for`); }
    }
    const foe = side === 0 ? [4, 5, 6] : [0, 1, 3];
    for (const f of foe) for (const laden of [0, 1]) { const r = scripted(side, f, laden, 1); assert.ok(close(r.turn, r.blind), `side ${side} never steers the script by the other colony's field ${f}`); }
  }
});
test('sense: the circuit is shown five odours per antenna, the fifth being the other colony\'s two markers', () => {
  const smelled = (side, field, which) => {
    const { w } = setup({ rival: true }), col = makeColony({ N: 1, K: 64, bytes: BYTES, mode: 'circuit', side, seed: 5 }); place(col, w);
    put(col, 0, 20.5, 17.5, 0);
    if (field >= 0) w.f[field * w.n + tip(20.5, 17.5, 0, which, W, H)] = 1;
    const T = {}; stepAnts(col, w, 3, {}, T, null); return T.kcCells;
  };
  assert.equal(smelled(0, -1, 1), 0);
  for (const f of [0, 1, 2, 3, 4, 5]) for (const which of [1, -1]) assert.equal(smelled(0, f, which), 64, `side 0 smells field ${f}`);
  assert.equal(smelled(0, 6, 1), 0);                                                                        // the other colony's nest odour is not one of the five
  for (const f of [4, 5, 2, 6, 0, 1]) assert.equal(smelled(1, f, 1), 64, `side 1 smells field ${f}`);
  assert.equal(smelled(1, 3, 1), 0);
  const both = (() => { const { w } = setup({ rival: true }), col = makeColony({ N: 1, K: 64, bytes: BYTES, mode: 'circuit', side: 0, seed: 5 }); place(col, w); put(col, 0, 20.5, 17.5, 0); w.f[tip(20.5, 17.5, 0, 1, W, H)] = 1; w.f[2 * w.n + tip(20.5, 17.5, 0, -1, W, H)] = 1; const T = {}; stepAnts(col, w, 3, {}, T, null); return T; })();
  assert.equal(both.kcCells, 128); assert.ok(both.kcFired >= 6 && both.kcFired <= 14);
});
test('sense: the circuit gives each odour its own value, the fifth being the two rival markers added together', () => {
  const value = (fields, which, laden) => {
    const { w } = setup({ rival: true }), col = makeColony({ N: 1, K: 64, bytes: BYTES, mode: 'frozen', side: 0, seed: 5 }); place(col, w);
    for (let k = 0; k < 64; k++) col.v[0].w[64 + k] = 0.1 + 0.005 * k;
    put(col, 0, 20.5, 17.5, 0, { LADEN: laden });
    for (const [f, c] of fields) w.f[f * w.n + tip(20.5, 17.5, 0, which, W, H)] = c;
    stepAnts(col, w, 3, {}, {}, null); return which === 1 ? col.val[0] : col.val[1];
  };
  const v = [0, 1, 2, 3].map((f) => value([[f, 0.5]], 1, 0));
  for (const x of v) assert.ok(x > 0.05);
  assert.equal(new Set(v.map((x) => x.toFixed(5))).size, 4);                                               // four different odours, four different values
  assert.ok(close(value([[4, 0.5]], 1, 0), value([[5, 0.5]], 1, 0)));                                       // either rival marker is the same fifth odour
  assert.ok(close(value([[4, 0.2], [5, 0.3]], 1, 0), value([[4, 0.5]], 1, 0)));                              // and they add
  assert.ok(close(value([[2, 0.5]], -1, 0), v[2]));                                                         // the other antenna reads the same way
  assert.notEqual(value([[3, 0.5]], 1, 1).toFixed(5), v[3].toFixed(5));                                     // laden, the same smell means something else
});

test('touch: the ant steers away from the antenna that feels soil or rock', () => {
  for (const [which, sign] of [[1, -1], [-1, 1]]) for (const what of ['soil', 'rock']) {
    const { w, col } = setup({ mode: 'scripted' }); put(col, 0, 20.5, 17.5, 0);
    const i = tip(20.5, 17.5, 0, which, W, H); if (what === 'soil') w.soil[i] = 1; else w.rock[i] = 1;
    stepAnts(col, w, 0, {}, {}, null);
    const want = limit(script(0, 0, tr(col).wander * tri(col.key, 0, 0, 3)) + sign * MODEL.G_TOUCH);
    assert.ok(close(get(col, 0, 'TURN'), want), `${what} under antenna ${which}`); assert.ok(sign * get(col, 0, 'TURN') > 0.05);
  }
  const { w, col } = setup({ mode: 'scripted' }); put(col, 0, 20.5, 17.5, 0);
  w.soil[tip(20.5, 17.5, 0, 1, W, H)] = 0.25;                                                               // a little soil: a little turn
  stepAnts(col, w, 0, {}, {}, null);
  assert.ok(close(get(col, 0, 'TURN'), limit(script(0, 0, tr(col).wander * tri(col.key, 0, 0, 3)) - MODEL.G_TOUCH * 0.25)));
  const both = setup({ mode: 'scripted' }); put(both.col, 0, 20.5, 17.5, 0);
  both.w.soil[tip(20.5, 17.5, 0, 1, W, H)] = 1; both.w.soil[tip(20.5, 17.5, 0, -1, W, H)] = 1;                // soil under both: no reflex either way
  stepAnts(both.col, both.w, 0, {}, {}, null);
  assert.ok(close(get(both.col, 0, 'TURN'), limit(script(0, 0, tr(both.col).wander * tri(both.col.key, 0, 0, 3)))));
});
test('free: an ant stopped by rock does not move, and next frame turns on the spot the way its dice say', () => {
  const { w, col } = setup({ mode: 'scripted' });
  put(col, 0, 20.5, 17.5, 0); for (let y = 14; y <= 20; y++) w.rock[at(21, y)] = 1;                           // a wall straight ahead, too close for the antennae to straddle
  stepAnts(col, w, 0, {}, {}, null);
  assert.equal(get(col, 0, 'BLOCK'), 1); assert.equal(get(col, 0, 'MOVED'), 0); assert.equal(get(col, 0, 'X'), 20.5); assert.equal(get(col, 0, 'Y'), 17.5);
  for (const t of [40, 77, 100, 131]) {
    put(col, 0, 20.5, 17.5, 0, { BLOCK: 1 });
    stepAnts(col, w, t, {}, {}, null);
    assert.equal(get(col, 0, 'TURN'), Math.fround(free(tri(col.key, t >> 5, 0, 5))), `frame ${t}`);
  }
  const signs = new Set(); for (let t = 0; t < 640; t += 32) signs.add(free(tri(col.key, t >> 5, 0, 5))); assert.equal(signs.size, 2);
  const open = setup({ mode: 'scripted' }); put(open.col, 0, 20.5, 17.5, 0, { BLOCK: 1 });
  stepAnts(open.col, open.w, 0, {}, {}, null);
  assert.equal(get(open.col, 0, 'BLOCK'), 0); assert.ok(get(open.col, 0, 'MOVED') > 0);                       // once it can move the flag clears
});
test('seized: the ant the player holds turns as it is told, and no other ant does', () => {
  const { w, col } = setup({ N: 3 });
  for (let a = 0; a < 3; a++) put(col, a, 20.5, 17.5, 0, { BLOCK: a === 1 ? 1 : 0 });
  stepAnts(col, w, 0, { seized: { ant: 1, turn: 0.05 } }, {}, null);
  assert.equal(get(col, 1, 'TURN'), Math.fround(0.05)); assert.notEqual(get(col, 0, 'TURN'), Math.fround(0.05)); assert.notEqual(get(col, 2, 'TURN'), Math.fround(0.05));
  put(col, 1, 20.5, 17.5, 0); stepAnts(col, w, 1, { seized: { ant: 1, turn: -9 } }, {}, null); assert.equal(get(col, 1, 'TURN'), Math.fround(-MODEL.OMEGA_MAX));
  put(col, 0, 20.5, 17.5, 0); stepAnts(col, w, 2, { seized: { ant: 0, turn: 0 } }, {}, null); assert.equal(get(col, 0, 'TURN'), 0);       // ant 0 can be held, and held straight
  const free1 = (env) => { const s = setup({ N: 2 }); put(s.col, 1, 20.5, 17.5, 0); stepAnts(s.col, s.w, 5, env, {}, null); return get(s.col, 1, 'TURN'); };
  const own = free1({});
  for (const env of [{ seized: null }, { seized: { ant: 1, turn: NaN } }, { seized: { ant: 1, turn: '0.05' } }, { seized: { ant: 1 } }, { seized: { ant: 7, turn: 0.05 } }, { seized: { turn: 0.05 } }]) assert.equal(free1(env), own);
  const { w: w2 } = setup({ rival: true }), rival = makeColony({ N: 2, K, bytes: BYTES, mode: 'scripted', side: 1, seed: 5 }); place(rival, w2);
  put(rival, 1, 20.5, 17.5, 0); stepAnts(rival, w2, 0, { seized: { ant: 1, turn: 0.05 } }, {}, null);
  assert.notEqual(get(rival, 1, 'TURN'), Math.fround(0.05));                                                // the rival's ants cannot be held
});

test('move: a stride in open air, along the heading after the turn, and the odometers count it', () => {
  const { w, col } = setup({ mode: 'scripted' }); put(col, 0, 20.5, 17.5, 1.2, { ODO: 3, WALK: 10, AGE: 7 });
  stepAnts(col, w, 0, {}, {}, null);
  const turn = limit(script(0, 0, tr(col).wander * tri(col.key, 0, 0, 3))), th = wrap(1.2 + turn), step = stride(tr(col).speed, 0, 0);
  assert.ok(close(get(col, 0, 'TURN'), turn)); assert.ok(close(get(col, 0, 'TH'), th));
  assert.ok(close(get(col, 0, 'X'), 20.5 + step * Math.cos(th), 1e-5)); assert.ok(close(get(col, 0, 'Y'), 17.5 + step * Math.sin(th), 1e-5));
  assert.ok(close(get(col, 0, 'MOVED'), step)); assert.ok(close(get(col, 0, 'ODO'), 3 + step, 1e-5)); assert.ok(close(get(col, 0, 'WALK'), 10 + step, 1e-5)); assert.equal(get(col, 0, 'AGE'), 8);
  assert.equal(w.pres[cell(get(col, 0, 'X'), get(col, 0, 'Y'), W)], 1);
  const over = setup({ mode: 'scripted' }); put(over.col, 0, 20.5, 17.5, Math.PI - 0.001);
  stepAnts(over.col, over.w, 0, { seized: { ant: 0, turn: 0.1 } }, {}, null);
  assert.ok(get(over.col, 0, 'TH') < -3 && get(over.col, 0, 'TH') > -Math.PI);                                // the heading wraps
});
test('move: hunger and standing water slow the stride', () => {
  const moved = (env, water) => { const s = setup({ mode: 'scripted' }); put(s.col, 0, 20.5, 17.5, 0); s.w.water[at(20, 17)] = water; stepAnts(s.col, s.w, 0, env, {}, null); return [get(s.col, 0, 'MOVED'), tr(s.col).speed]; };
  const [full, speed] = moved({}, 0);
  assert.ok(close(full, stride(speed, 0, 0)));
  assert.ok(close(moved({ slow: 0.3 }, 0)[0], stride(speed, 0.3, 0)));
  assert.ok(close(moved({ slow: 5 }, 0)[0], stride(speed, 0.9, 0)));                                         // hunger takes at most nine tenths
  for (const slow of [-1, NaN, '0.3', null]) assert.ok(close(moved({ slow }, 0)[0], full));
  assert.ok(close(moved({}, 0.5)[0], stride(speed, 0, 0.5)));
  assert.ok(close(moved({ slow: 0.3 }, 1)[0], stride(speed, 0.3, 1)));
});
test('move: into soil the ant digs and is slowed by how much soil is there; rock it does not dig', () => {
  for (const soil of [1, 0.4]) {
    const { w, col } = setup({ mode: 'scripted' }); put(col, 0, 20.9, 17.5, 0);
    for (let y = 15; y <= 19; y++) w.soil[at(21, y)] = soil;                                                 // a wall of soil straight ahead, too close for the antennae to straddle
    stepAnts(col, w, 0, {}, {}, null);
    const th = get(col, 0, 'TH'), step = drag(stride(tr(col).speed, 0, 0), soil);
    assert.ok(close(get(col, 0, 'MOVED'), step), `soil ${soil}: moved ${get(col, 0, 'MOVED')}`); assert.ok(close(get(col, 0, 'X'), 20.9 + step * Math.cos(th), 1e-5));
    assert.ok(close(w.dig[at(21, 17)], MODEL.DIG * tr(col).dig)); assert.equal(get(col, 0, 'BLOCK'), 0);
    assert.equal(w.dig.reduce((a, x) => a + x, 0), w.dig[at(21, 17)]);                                      // only the cell ahead is dug
  }
  const { w, col } = setup({ mode: 'scripted' }); put(col, 0, 20.9, 17.5, 0); for (let y = 15; y <= 19; y++) w.rock[at(21, y)] = 1;
  stepAnts(col, w, 0, {}, {}, null);
  assert.equal(w.dig.reduce((a, x) => a + x, 0), 0); assert.equal(get(col, 0, 'BLOCK'), 1);
});

test('claim: an unladen ant on a grain claims it; the lowest number wins; a laden ant claims nothing', () => {
  const { w, col } = setup({ N: 3, mode: 'scripted' }); w.grain.fill(1);
  for (let a = 0; a < 3; a++) put(col, a, 20.5, 17.5, 0, { LADEN: a === 0 ? 1 : 0 });
  stepAnts(col, w, 0, { seized: { ant: 0, turn: 0 } }, {}, null);
  const c1 = cell(get(col, 1, 'X'), get(col, 1, 'Y'), W), c2 = cell(get(col, 2, 'X'), get(col, 2, 'Y'), W);
  assert.equal(get(col, 0, 'PEND'), -1); assert.equal(get(col, 1, 'PEND'), c1); assert.equal(get(col, 2, 'PEND'), c2);
  assert.equal(w.claim[c1], c1 === c2 ? 1 : 1); assert.ok(w.claim[c2] === 2 || c1 === c2);
  const same = setup({ N: 3, mode: 'scripted' }); same.w.grain.fill(1);
  for (let a = 0; a < 3; a++) put(same.col, a, 20.5, 17.5, 0);
  same.col.key = 0;
  stepAnts(same.col, same.w, 0, { seized: { ant: 9, turn: 0 } }, {}, null);
  const cells = [0, 1, 2].map((a) => cell(get(same.col, a, 'X'), get(same.col, a, 'Y'), W));
  for (const c of new Set(cells)) assert.equal(same.w.claim[c], cells.indexOf(c));                           // on each cell, the lowest-numbered ant standing there
  const held = setup({ mode: 'scripted' }); held.w.grain.fill(1); put(held.col, 0, 20.5, 17.5, 0);
  const ahead = cell(20.5 + stride(tr(held.col).speed, 0, 0), 17.5, W); held.w.claim[ahead] = -5;             // an earlier, lower claim stands
  stepAnts(held.col, held.w, 0, { seized: { ant: 0, turn: 0 } }, {}, null);
  assert.equal(held.w.claim[ahead], -5); assert.equal(get(held.col, 0, 'PEND'), ahead);
  const bare = setup({ mode: 'scripted' }); put(bare.col, 0, 20.5, 17.5, 0);
  stepAnts(bare.col, bare.w, 0, {}, {}, null);
  assert.equal(get(bare.col, 0, 'PEND'), -1); assert.equal(bare.w.claim.every((c) => c === NONE), true);     // no grain, no claim
});

test('lay: a laden ant lays trail and leaves a wake; an unladen circuit ant lays nothing; an unladen scripted ant lays a home mark', () => {
  const laid = (mode, side, laden, age) => {
    const { w } = setup({ rival: true }), col = makeColony({ N: 1, K, bytes: BYTES, mode, side, seed: 5 }); place(col, w);
    put(col, 0, 20.5, 17.5, 0, { LADEN: laden, AGE: age });
    stepAnts(col, w, 0, {}, {}, null);
    const ci = cell(get(col, 0, 'X'), get(col, 0, 'Y'), W), planes = [0, 1, 2, 3].map((p) => w.dep[p * w.n + ci]);
    return { planes, wake: w.wake[ci], total: w.dep.reduce((a, x) => a + x, 0), d: deposit(age, tr(col).deposit) };
  };
  const a = laid('circuit', 0, 1, 40); assert.deepEqual(a.planes, [a.d, 0, 0, 0].map(Math.fround)); assert.equal(a.wake, 1); assert.ok(close(a.total, a.d));
  const b = laid('circuit', 1, 1, 40); assert.deepEqual(b.planes, [0, 0, b.d, 0].map(Math.fround)); assert.equal(b.wake, 1);
  const c = laid('circuit', 0, 0, 40); assert.equal(c.total, 0); assert.equal(c.wake, 0);
  const d = laid('scripted', 0, 0, 40); assert.deepEqual(d.planes, [0, d.d, 0, 0].map(Math.fround)); assert.equal(d.wake, 0);
  const e = laid('scripted', 1, 0, 40); assert.deepEqual(e.planes, [0, 0, 0, e.d].map(Math.fround));
  const f = laid('scripted', 1, 1, 40); assert.deepEqual(f.planes, [0, 0, f.d, 0].map(Math.fround)); assert.equal(f.wake, 1);
  assert.ok(laid('circuit', 0, 1, 0).d > laid('circuit', 0, 1, 400).d);                                      // less the longer since the grain was grasped
  const g = laid('frozen', 0, 0, 40); assert.equal(g.total, 0);
});
test('presence: every ant is counted on the cell it ends the frame on, on its own side', () => {
  const { w, col } = setup({ N: 2, rival: true }); put(col, 0, 20.5, 17.5, 0); put(col, 1, 20.5, 17.5, 0);
  stepAnts(col, w, 0, { seized: { ant: 9, turn: 0 } }, {}, null);
  assert.equal(w.pres.subarray(0, w.n).reduce((a, x) => a + x, 0), 2); assert.equal(w.pres.subarray(w.n).reduce((a, x) => a + x, 0), 0);
  const rival = makeColony({ N: 1, K, bytes: BYTES, mode: 'scripted', side: 1, seed: 5 }); place(rival, w); put(rival, 0, 25.5, 17.5, 0);
  stepAnts(rival, w, 0, {}, {}, null);
  assert.equal(w.pres.subarray(w.n).reduce((a, x) => a + x, 0), 1); assert.equal(w.pres[w.n + cell(get(rival, 0, 'X'), get(rival, 0, 'Y'), W)], 1);
});

test('the circuit\'s ruling, values and counts are written where the page reads them', () => {
  const { w, col } = setup({ K: 64 }); put(col, 0, 20.5, 17.5, 0);
  for (let k = 0; k < 64; k++) col.v[0].w[64 + k] = 0.1;
  w.f[2 * w.n + tip(20.5, 17.5, 0, 1, W, H)] = 1;
  const T = {}; stepAnts(col, w, 0, {}, T, null);
  assert.ok(col.val[0] > 0.1); assert.equal(col.val[1], 0);
  assert.equal(get(col, 0, 'ROUTE'), 0); assert.equal(T.routed, 0);                                          // one antenna smells something of high value: trusted
  assert.equal(T.kcCells, 64); assert.ok(T.kcFired >= 3 && T.kcFired <= 7);
  const blank = setup({ K: 64 }); put(blank.col, 0, 20.5, 17.5, 0);
  const U = {}; stepAnts(blank.col, blank.w, 0, {}, U, null); assert.equal(get(blank.col, 0, 'ROUTE'), 1); assert.equal(U.routed, 1); assert.equal(U.kcCells, 0);
});
test('the feeder vector is given up after GIVE_FRAMES at its end with nothing found', () => {
  const { w, col } = setup(); put(col, 0, 20.5, 17.5, 0, { GOAL: 1, GIVE: MODEL.GIVE_FRAMES - 1 });
  col.v[0].goal.set(col.v[0].h);                                                                           // standing exactly where the food was
  stepAnts(col, w, 0, { seized: { ant: 0, turn: 0 } }, {}, null);
  assert.equal(get(col, 0, 'GIVE'), MODEL.GIVE_FRAMES); assert.equal(get(col, 0, 'GOAL'), 1);                // the last frame of waiting
  col.v[0].goal.set(col.v[0].h); stepAnts(col, w, 1, { seized: { ant: 0, turn: 0 } }, {}, null);
  assert.equal(get(col, 0, 'GIVE'), MODEL.GIVE_FRAMES + 1); assert.equal(get(col, 0, 'GOAL'), 0);            // given up
  const far = setup(); put(far.col, 0, 20.5, 17.5, 0, { GOAL: 1, GIVE: 5 }); far.col.v[0].goal.fill(0.9);     // a long way from the food
  stepAnts(far.col, far.w, 0, {}, {}, null); assert.equal(get(far.col, 0, 'GIVE'), 5); assert.equal(get(far.col, 0, 'GOAL'), 1);
  const none = setup(); put(none.col, 0, 20.5, 17.5, 0, { GOAL: 0, GIVE: 5 }); none.col.v[0].goal.set(none.col.v[0].h);
  stepAnts(none.col, none.w, 0, {}, {}, null); assert.equal(get(none.col, 0, 'GIVE'), 5);                    // no feeder vector held: nothing to give up
});
test('an ant steers by its feeder vector only while it holds one', () => {
  const turned = (goal) => { const { w, col } = setup(); put(col, 0, 20.5, 17.5, 0, { GOAL: goal }); col.v[0].goal.fill(REST); for (let i = 0; i < 4; i++) col.v[0].goal[i] = 0.2; stepAnts(col, w, 0, {}, {}, null); return get(col, 0, 'TURN'); };
  assert.notEqual(turned(1), turned(0));
  assert.equal(Math.abs(turned(1)), Math.fround(MODEL.OMEGA_MAX));
});
test('the dopamine doses come from the environment: never negative, and the sealed dose when not given', () => {
  const after = (env, laden) => {
    const { w, col } = setup({ K: 64 }), nest = w.nest[0];
    put(col, 0, laden ? nest.x + 1 : 20.5, laden ? nest.y : 17.5, 0, laden ? { LADEN: 1 } : { PEND: at(20, 17) });
    w.winner[at(20, 17)] = 0; col.v[0].el.fill(1);
    stepAnts(col, w, 0, env, {}, null); return col.v[0].w[64 + 3];
  };
  const rest = MODEL.W0 * (1 + MODEL.W_JITTER * ((BYTES[((64 + 3) * 131) % BYTES.length] - 127.5) / 127.5));
  for (const laden of [false, true]) {
    const key = laden ? 'rDeliver' : 'rPickup', sealed = after({}, laden);
    assert.ok(sealed < rest - 0.01);                                                                        // the sealed dose depresses the traced avoid synapse
    assert.ok(close(after({ [key]: 1 }, laden), sealed));
    assert.ok(after({ [key]: 3 }, laden) < sealed - 0.01);
    assert.ok(close(after({ [key]: 0 }, laden), rest, 1e-3)); assert.ok(close(after({ [key]: -4 }, laden), rest, 1e-3));
    for (const odd of [NaN, Infinity, '2', null]) assert.ok(close(after({ [key]: odd }, laden), sealed));
  }
  const punished = (env) => { const { w, col } = setup({ K: 64, rival: true }); put(col, 0, 20.5, 17.5, 0); w.presPrev[w.n + at(20, 17)] = 1; col.v[0].el.fill(1); stepAnts(col, w, 0, env, {}, null); return col.v[0].w[3]; };
  const restP = MODEL.W0 * (1 + MODEL.W_JITTER * ((BYTES[(3 * 131) % BYTES.length] - 127.5) / 127.5));
  assert.ok(punished({}) < restP - 0.01); assert.ok(close(punished({ rPunish: 0 }), restP, 1e-3)); assert.ok(punished({ rPunish: 3 }) < punished({}) - 0.01); assert.ok(close(punished({ rPunish: NaN }), punished({})));
});
test('daylight reaches the compass: by night it runs on the turns alone', () => {
  const ring = (env) => { const { w, col } = setup(); put(col, 0, 20.5, 17.5, 0); stepAnts(col, w, 0, env, {}, null); return [...col.v[0].e].join(); };
  assert.notEqual(ring({ daylight: 0 }), ring({ daylight: 1 }));
  assert.equal(ring({}), ring({ daylight: 1 })); assert.equal(ring({ daylight: 7 }), ring({ daylight: 1 })); assert.equal(ring({ daylight: -2 }), ring({ daylight: 0 }));
  assert.notEqual(ring({ daylight: 0.5 }), ring({ daylight: 1 }));
  for (const odd of [NaN, 'noon', null]) assert.equal(ring({ daylight: odd }), ring({ daylight: 1 }));
});
test('synapses drift back toward rest once every RECOVER_EVERY frames, each ant on its own frame', () => {
  const drift = (t, a) => { const { w, col } = setup({ N: 3 }); for (let i = 0; i < 3; i++) { put(col, i, 20.5, 17.5, 0); col.v[i].w.fill(0.2); } stepAnts(col, w, t, {}, {}, null); return col.v[a].w[0]; };
  const drifted = new Float32Array(16).fill(0.2); recover(drifted, 8);
  for (const [t, a] of [[0, 0], [8, 0], [7, 1], [6, 2], [14, 2]]) assert.equal(drift(t, a), drifted[0], `frame ${t} ant ${a}`);
  for (const [t, a] of [[1, 0], [7, 0], [0, 1], [8, 1], [0, 2], [9, 0]]) assert.equal(drift(t, a), Math.fround(0.2), `frame ${t} ant ${a}`);
  assert.equal(MODEL.RECOVER_EVERY, 8);
});
test('the compass is told of the turn the body made, and the memory of the stride it took', () => {
  const { w, col } = setup(); put(col, 0, 20.5, 17.5, 0);
  stepAnts(col, w, 0, { seized: { ant: 0, turn: 0.1 } }, {}, null);
  const e1 = [...col.v[0].e], a1 = bumpAngle(col.v[0].e);
  stepAnts(col, w, 1, { seized: { ant: 0, turn: 0.1 } }, {}, null);
  assert.ok(bumpAngle(col.v[0].e) - a1 > 0.05);                                                             // the second frame's ring took the first frame's turn
  assert.ok([...col.v[0].h].some((x) => Math.abs(x - REST) > 1e-5));                                        // and the memory the first frame's stride
  assert.notDeepEqual([...col.v[0].e], e1);
});

test('resize up: every ant becomes a cube of eight; the first IS the old ant, the other seven are born in the nest with its learning', () => {
  const { w, col } = setup({ N: 8 });
  for (let t = 0; t < 30; t++) stepAnts(col, w, t, {}, {}, null);
  for (let a = 0; a < 8; a++) { col.v[a].w[0] = 0.1 + 0.01 * a; col.v[a].el[1] = 0.5; col.v[a].goal[2] = 0.7; col.v[a].co[1] = 0.3; }
  const big = resize(col, w, 64), nest = w.nest[0];
  assert.equal(isColony(big), true); assert.equal(big.N, 64); assert.equal(col.N, 8); assert.equal(big.K, col.K); assert.equal(big.v.length, 64);
  for (let a = 0; a < 8; a++) {
    assert.deepEqual([...big.body.subarray(a * 8 * B.SIZE, (a * 8 + 1) * B.SIZE)], [...col.body.subarray(a * B.SIZE, (a + 1) * B.SIZE)]);
    for (const k of ['e', 'h', 'goal', 'co', 'el', 'w']) assert.deepEqual([...big.v[a * 8][k]], [...col.v[a][k]], `ant ${a} ${k}`);
    for (let j = 1; j < 8; j++) {
      const c = a * 8 + j;
      assert.deepEqual([...big.v[c].w], [...col.v[a].w]); assert.equal(big.v[c].el[1], 0); assert.equal(big.v[c].goal[2], 0);
      assert.equal(big.v[c].co[0], MODEL.CO_PRIOR_N); assert.ok(close(big.v[c].co[1], MODEL.CO_PRIOR_MEAN));
      assert.ok(Math.hypot(get(big, c, 'X') - nest.x, get(big, c, 'Y') - nest.y) <= nest.r - 1 + 1e-5); assert.equal(get(big, c, 'PEND'), -1); assert.equal(get(big, c, 'WINS'), 0);
      assert.deepEqual([...big.v[c].h], new Array(WEDGES).fill(REST));
    }
  }
  assert.equal(stepAnts(big, w, 30, {}, {}, null), 64);
  big.v[0].w[0] = 0.9; assert.notEqual(col.v[0].w[0], Math.fround(0.9));                                     // the new colony has buffers of its own
});
test('resize down: the first ant of every cube is kept, exactly as it was', () => {
  const { w, col } = setup({ N: 64 });
  for (let t = 0; t < 10; t++) stepAnts(col, w, t, {}, {}, null);
  const small = resize(col, w, 8);
  assert.equal(small.N, 8); assert.equal(isColony(small), true);
  for (let a = 0; a < 8; a++) { assert.deepEqual([...small.body.subarray(a * B.SIZE, (a + 1) * B.SIZE)], [...col.body.subarray(a * 8 * B.SIZE, (a * 8 + 1) * B.SIZE)]); for (const k of ['e', 'h', 'goal', 'co', 'el', 'w']) assert.deepEqual([...small.v[a][k]], [...col.v[a * 8][k]]); }
  assert.equal(resize(small, w, 1).N, 1);
});
test('resize: only one level at a time, never past 4096, never without a colony, a tank and a nest', () => {
  const { w, col } = setup({ N: 8 });
  for (const bad of [8, 16, 512, 0, 2, 9, 0.5, '64', null, NaN]) assert.equal(resize(col, w, bad), null);
  assert.equal(resize(col, w, 64).N, 64); assert.equal(resize(col, w, 1).N, 1);
  const one = setup({ N: 1 }); assert.equal(resize(one.col, one.w, 0.125), null); assert.equal(resize(one.col, one.w, 8).N, 8);
  const top = makeColony({ N: 4096, K: 8, bytes: BYTES, mode: 'frozen' }); place(top, w);
  assert.equal(resize(top, w, 32768), null); assert.equal(resize(top, w, 512).N, 512);
  assert.equal(resize(resize(top, w, 512), w, 4096).N, 4096);                                                // 4096 is the last level, and it can be reached
  assert.equal(resize({ ...col }, w, 64), null); assert.equal(resize(col, { ...w }, 64), null);
  const bare = makeWorld(W, H); generate(bare, 1, {}); assert.equal(resize(col, bare, 64), null);
});

test('lone: one ant\'s brain as it is, in a colony of its own that cannot learn', () => {
  const { w, col } = setup({ N: 4 });
  col.v[2].w[5] = 0.123;
  const one = lone(col, 2);
  assert.equal(isColony(one), true); assert.equal(one.N, 1); assert.equal(one.plastic, false); assert.equal(col.plastic, true);
  assert.deepEqual([...one.v[0].w], [...col.v[2].w]); assert.equal(one.claws, col.claws); assert.equal(one.ringW, col.ringW);
  assert.equal(one.body[B.PEND], -1); assert.equal(one.v[0].co[0], MODEL.CO_PRIOR_N); assert.equal(one.body.length, B.SIZE);
  one.v[0].w[5] = 0.9; assert.ok(close(col.v[2].w[5], 0.123));                                               // a copy, not a window
  put(one, 0, 20.5, 17.5, 0, { PEND: at(20, 17) }); w.winner[at(20, 17)] = 0; one.v[0].el.fill(1);
  const before = [...one.v[0].w]; stepAnts(one, w, 0, {}, {}, null);
  assert.deepEqual([...one.v[0].w], before);                                                                // rewarded, and nothing learned
  assert.deepEqual([...lone(col, 0).v[0].w], [...col.v[0].w]); assert.deepEqual([...lone(col, 3).v[0].w], [...col.v[3].w]);
  for (const bad of [-1, 4, 1.5, '2', null, NaN]) assert.equal(lone(col, bad), null);
  assert.equal(lone({ ...col }, 0), null); assert.equal(lone(null, 0), null);
});
