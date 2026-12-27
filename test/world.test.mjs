import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, NONE, FLOOR, DAMP, SKY_ROWS, DIFFUSE, isWorld, makeWorld, carve, addGrain, addRock, setNest, generate, fieldPass } from '../kernel/world.mjs';
import { MODEL, ANATOMY, decayPerFrame } from '../kernel/params.mjs';
import { uni } from '../kernel/dice.mjs';

const close = (a, b, tol = 1e-5) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
// a tank of packed soil below the ground line, rock frame, nothing else (generate with no pebbles and no pockets)
const tank = (W = 40, H = 30, seed = 1) => { const w = makeWorld(W, H); generate(w, seed, { pebbles: 0, pockets: 0 }); return w; };
const at = (w, x, y) => y * w.W + x;
const count = (a, f) => { let n = 0; for (const x of a) if (f(x)) n++; return n; };

test('makeWorld: a side is a whole number from 16 to 1024', () => {
  for (const [W, H] of [[16, 16], [1024, 16], [16, 1024], [320, 180]]) { const w = makeWorld(W, H); assert.equal(w.W, W); assert.equal(w.H, H); assert.equal(w.n, W * H); assert.equal(w.soil.length, W * H); assert.equal(w.f.length, FIELDS * W * H); }
  for (const [W, H] of [[15, 16], [16, 15], [1025, 16], [16, 1025], [16.5, 16], [16, 16.5], ['16', 16], [16, null], [NaN, 16], [16, Infinity]]) assert.equal(makeWorld(W, H), null);
  const w = makeWorld(40, 30);
  assert.equal(w.ground, Math.round(30 * SKY_ROWS)); assert.equal(makeWorld(16, 16).ground, 2);
  assert.deepEqual([...w.claim.subarray(0, 3)], [NONE, NONE, NONE]); assert.deepEqual([...w.winner.subarray(0, 3)], [NONE, NONE, NONE]);
  assert.deepEqual(w.nest, [null, null]); assert.equal(w.rival, false); assert.equal(w.wet, 0);
  assert.equal(FIELDS, 7); assert.equal(NONE, 0x7fffffff);
});
test('isWorld: only a tank this file made', () => {
  const w = makeWorld(16, 16);
  assert.equal(isWorld(w), true);
  for (const fake of [null, undefined, 7, 'w', {}, { ...w }, [], Object.create(w)]) assert.equal(isWorld(fake), false);
});

test('generate: frame, sky, soil and hardness are exactly what the seed says', () => {
  for (const [W, H, seed] of [[40, 30, 7], [64, 36, 99]]) {
    const w = makeWorld(W, H); generate(w, seed, { pebbles: 0, pockets: 0 });
    const g = w.ground;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, frame = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      assert.equal(w.rock[i], frame || y < g - 1 ? 1 : 0, `rock ${x},${y}`);
      assert.equal(w.soil[i], !frame && y >= g ? 1 : 0, `soil ${x},${y}`);
      const band = Math.floor((y + 3 * Math.sin(x / 17 + uni(seed, 0, 0, 31) * 6.28)) / 6);
      assert.ok(close(w.hard[i], 0.25 + 0.5 * uni(seed, band, 0, 32) + 0.25 * uni(seed, x >> 1, y >> 1, 33), 1e-6), `hard ${x},${y}`);
      assert.ok(w.hard[i] >= 0.25 && w.hard[i] <= 1);
    }
    assert.equal(w.soil[(g - 1) * W + 5], 0); assert.equal(w.rock[(g - 1) * W + 5], 0);        // one row of open air on the ground line
    assert.equal(w.rock[(g - 2) * W + 5], 1); assert.equal(w.soil[g * W + 5], 1);
  }
});
test('generate: pebbles and grain pockets are put where their dice say, pulled inside the tank', () => {
  const W = 64, H = 40, seed = 12, opt = { pebbles: 5, pockets: 6, grains: 4, near: 10, far: 60, nestX: 30, nestY: 22 };
  const w = makeWorld(W, H), out = generate(w, seed, opt), bare = makeWorld(W, H); generate(bare, seed, { pebbles: 0, pockets: 0 });
  const rock = new Uint8Array(bare.rock), grain = new Float32Array(W * H), want = [];
  for (let p = 0; p < 5; p++) {
    const ang = uni(seed, p, 1, 34) * 2 * Math.PI, d = 16 + uni(seed, p, 2, 34) * (W / 2);
    const px = Math.min(W - 5, Math.max(4, Math.round(30 + d * Math.cos(ang)))), py = Math.min(H - 5, Math.max(w.ground + 3, Math.round(22 + d * Math.sin(ang))));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.hypot(x - px, y - py) <= 2) rock[y * W + x] = 1;
  }
  for (let p = 0; p < 6; p++) {
    const ang = uni(seed, p, 3, 35) * 2 * Math.PI, d = 10 + uni(seed, p, 4, 35) * 50;
    const gx = Math.min(W - 6, Math.max(5, Math.round(30 + d * Math.cos(ang)))), gy = Math.min(H - 6, Math.max(w.ground + 4, Math.round(22 + d * Math.sin(ang))));
    let laid = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (Math.hypot(x - gx, y - gy) <= 2 && rock[y * W + x] === 0) { grain[y * W + x] += 4; laid += 4; }
    want.push({ x: gx, y: gy, grains: laid });
  }
  assert.deepEqual([...w.rock], [...rock]); assert.deepEqual([...w.grain], [...grain]); assert.deepEqual(out, want);
  for (let i = 0; i < W * H; i++) if (w.rock[i] === 1) assert.equal(w.soil[i], 0);                // a rock cell holds no soil
  assert.ok(out.some((p) => p.x === 5 || p.x === W - 6 || p.y === w.ground + 4 || p.y === H - 6));   // at least one was pulled in from outside
  assert.ok(count(w.rock, (r) => r === 1) > count(bare.rock, (r) => r === 1));
});
test('generate: defaults, and a tank that has been used is wiped', () => {
  const w = makeWorld(64, 40), out = generate(w, 3);
  assert.equal(out.length, 4);
  for (const p of out) assert.ok(p.grains > 0 && p.grains <= 13 * 6 && p.grains % 6 === 0);
  const d = out.map((p) => Math.hypot(p.x - 32, p.y - (40 + w.ground) / 2));
  for (const x of d) assert.ok(x < 56.5);
  assert.deepEqual(generate(makeWorld(64, 40), 3, {}), out);
  assert.deepEqual(generate(makeWorld(64, 40), 3, { pockets: 2 }), out.slice(0, 2));
  assert.equal(generate(makeWorld(64, 40), 3, { pockets: 2.9 }).length, 2);
  assert.equal(generate(makeWorld(64, 40), 3, { pockets: -3 }).length, 0);
  assert.deepEqual(generate(makeWorld(64, 40), 3, { pockets: 'many', pebbles: null, near: NaN, grains: 6 }), out);
  assert.notDeepEqual(generate(makeWorld(64, 40), 4), out);
  // wipe
  setNest(w, 0, 32, 24, 4); setNest(w, 1, 50, 24, 3); w.f.fill(2); w.dep.fill(2); w.wake.fill(2); w.dig.fill(2); w.drop.fill(2); w.claim.fill(5); w.winner.fill(5); w.pres.fill(2); w.presPrev.fill(2); w.water.fill(1); w.wet = 9; w.dug = 9; w.taken = 9;
  generate(w, 3, { pebbles: 0, pockets: 0 });
  for (const a of [w.f, w.dep, w.wake, w.dig, w.drop, w.pres, w.presPrev, w.water, w.grain]) assert.equal(count(a, (x) => x !== 0), 0);
  assert.equal(count(w.claim, (x) => x !== NONE), 0); assert.equal(count(w.winner, (x) => x !== NONE), 0);
  assert.deepEqual(w.nest, [null, null]); assert.equal(w.rival, false); assert.equal(w.wet, 0); assert.equal(w.dug, 0); assert.equal(w.taken, 0);
  assert.deepEqual(generate({}, 1, {}), []); assert.deepEqual(generate(null, 1), []);
  assert.deepEqual(generate(makeWorld(64, 40), 'seed', {}), generate(makeWorld(64, 40), 0, {}));   // a seed that is not a number is seed 0
});

test('carve: an ellipse of soil is emptied, its rim included, the frame never', () => {
  const w = tank(), g = w.ground;
  const opened = carve(w, 20, 18, 4, 2);
  let want = 0; for (let y = 1; y < w.H - 1; y++) for (let x = 1; x < w.W - 1; x++) if (((x - 20) / 4) ** 2 + ((y - 18) / 2) ** 2 <= 1) want++;
  assert.equal(opened, want); assert.equal(opened, 25);
  for (const [x, y] of [[16, 18], [24, 18], [20, 16], [20, 20]]) assert.equal(w.soil[at(w, x, y)], 0);       // the four ends of the axes
  for (const [x, y] of [[15, 18], [25, 18], [20, 15], [20, 21], [24, 20]]) assert.equal(w.soil[at(w, x, y)], 1);
  assert.equal(carve(w, 20, 18, 4, 2), 0);                                                                  // already empty: nothing opened
  const round = tank(); let disc = 0; for (let y = 1; y < 29; y++) for (let x = 1; x < 39; x++) if (((x - 20.5) / 1.6) ** 2 + ((y - 18.5) / 1.6) ** 2 <= 1) disc++;
  assert.equal(carve(round, 20.5, 18.5, 1.6, 1.6), disc); assert.equal(disc, 12);                           // a centre between cells
  const edge = tank();
  carve(edge, 0, 15, 3, 3); carve(edge, 39, 15, 3, 3); carve(edge, 20, 29, 3, 3); carve(edge, 20, g - 1, 3, 3);
  for (let i = 0; i < edge.n; i++) if (edge.rock[i] === 1) assert.equal(edge.soil[i], 0);
  assert.equal(edge.soil[at(edge, 1, 15)], 0); assert.equal(edge.soil[at(edge, 38, 15)], 0); assert.equal(edge.soil[at(edge, 20, 28)], 0);
  assert.equal(count(edge.rock, (r) => r === 1), count(tank().rock, (r) => r === 1));                         // rock is not soil: carving leaves it
});
test('carve refuses what is not a tank or not numbers, one argument at a time', () => {
  const w = tank(), before = [...w.soil];
  for (const bad of [[{}, 20, 18, 3, 3], [null, 20, 18, 3, 3], [w, NaN, 18, 3, 3], [w, 20, '18', 3, 3], [w, 20, 18, 10n, 3], [w, 20, 18, 3, null], [w, Infinity, 18, 3, 3]]) assert.equal(carve(...bad), 0);
  assert.deepEqual([...w.soil], before);
  assert.equal(carve(w, 20, 18, 0, 3), 0); assert.equal(carve(w, 20, 18, 3, 0), 0); assert.equal(carve(w, 20, 18, -3, -3), 0);
  assert.deepEqual([...w.soil], before);
});

test('addGrain: whole grains on every cell within r that is not rock', () => {
  const w = tank();
  assert.equal(addGrain(w, 20, 18, 2, 3), 13 * 3);
  for (const [x, y] of [[20, 18], [22, 18], [18, 18], [20, 16], [20, 20], [21, 19]]) assert.equal(w.grain[at(w, x, y)], 3);
  for (const [x, y] of [[23, 18], [22, 19], [20, 21]]) assert.equal(w.grain[at(w, x, y)], 0);
  assert.equal(addGrain(w, 20, 18, 0, 2.9), 2); assert.equal(w.grain[at(w, 20, 18)], 5);                     // a part grain is no grain
  assert.equal(addGrain(w, 20, 18, 2, 0.5), 0); assert.equal(addGrain(w, 20, 18, 2, -4), 0); assert.equal(w.grain[at(w, 20, 18)], 5);
  assert.equal(addGrain(w, 1, 15, 1, 1), 4);                                                                 // against the frame: the frame cell gets none
  assert.equal(w.grain[at(w, 0, 15)], 0);
  w.rock[at(w, 10, 18)] = 1;
  assert.equal(addGrain(w, 10, 18, 1, 1), 4); assert.equal(w.grain[at(w, 10, 18)], 0);
  assert.equal(addGrain(w, 38, 28, 1, 1), 3); assert.equal(w.grain[at(w, 38, 28)], 1);                       // the corner inside the frame
  for (const bad of [[{}, 20, 18, 2, 1], [w, NaN, 18, 2, 1], [w, 20, '18', 2, 1], [w, 20, 18, null, 1], [w, 20, 18, 2, 10n], [w, 20, 18, 2, '1']]) assert.equal(addGrain(...bad), 0);
});

test('addRock: cells within r turn to rock and lose what they held; never inside or against a nest', () => {
  const w = tank(); setNest(w, 0, 12, 18, 3);
  addGrain(w, 30, 18, 2, 2); w.water[at(w, 30, 18)] = 0.5; for (let k = 0; k < FIELDS; k++) w.f[k * w.n + at(w, 30, 18)] = 1;
  assert.equal(addRock(w, 30, 18, 2), 13);
  for (const [x, y] of [[30, 18], [32, 18], [28, 18], [30, 16], [30, 20]]) { const i = at(w, x, y); assert.equal(w.rock[i], 1); assert.equal(w.soil[i], 0); assert.equal(w.grain[i], 0); }
  assert.equal(w.water[at(w, 30, 18)], 0); for (let k = 0; k < FIELDS; k++) assert.equal(w.f[k * w.n + at(w, 30, 18)], 0);
  assert.equal(w.rock[at(w, 33, 18)], 0); assert.equal(w.grain[at(w, 31, 20)], 0);
  assert.equal(addRock(w, 30, 18, 2), 0);                                                                    // already rock: nothing turned
  assert.equal(addRock(w, 12, 18, 1), 0); assert.equal(w.rock[at(w, 12, 18)], 0);                            // inside the nest
  assert.equal(addRock(w, 15, 18, 0), 0);                                                                    // on its edge (3 from the centre: inside the reach of 4)
  assert.equal(addRock(w, 16, 18, 0), 1);                                                                    // exactly one cell clear of the edge: allowed
  setNest(w, 1, 26, 24, 2);
  assert.equal(addRock(w, 26, 22, 0), 0); assert.equal(addRock(w, 26, 21, 0), 1);                            // the rival's nest is protected the same way
  assert.equal(addRock(w, 0, 15, 1), 1);                                                                     // against the frame: only the one cell that was not rock
  for (const bad of [[{}, 20, 18, 1], [w, NaN, 18, 1], [w, 20, null, 1], [w, 20, 18, '1'], [w, 20, 18, 10n]]) assert.equal(addRock(...bad), 0);
});

test('setNest: a chamber is dug, rock there is cleared, and the nest is where the queen is', () => {
  const w = tank();
  addRock(w, 20, 18, 2);
  assert.equal(setNest(w, 0, 20, 18, 3), true);
  assert.deepEqual(w.nest[0], { x: 20, y: 18, r: 3 }); assert.equal(w.nest[1], null); assert.equal(w.rival, false);
  for (let y = 12; y < 25; y++) for (let x = 14; x < 27; x++) {
    const d2 = (x - 20) ** 2 + (y - 18) ** 2, i = at(w, x, y);
    if (d2 <= 9) { assert.equal(w.soil[i], 0, `soil ${x},${y}`); assert.equal(w.rock[i], 0); }
    if (d2 <= 16) assert.equal(w.rock[i], 0, `rock ${x},${y}`);
    if (d2 > 9 && d2 <= 16) assert.equal(w.soil[i], Math.hypot(x - 20, y - 18) <= 3 ? 0 : (Math.abs(x - 20) <= 2 && Math.abs(y - 18) <= 2 && d2 <= 4 ? 0 : w.soil[i]));
  }
  assert.equal(w.soil[at(w, 23, 18)], 0); assert.equal(w.soil[at(w, 24, 18)], 1);                            // the chamber's rim is open, one cell past it is not
  assert.equal(setNest(w, 1, 30, 20, 2), true);
  assert.deepEqual(w.nest[1], { x: 30, y: 20, r: 2 }); assert.equal(w.rival, true);
});
test('setNest: rock is cleared from the chamber and one cell beyond its rim, and no further', () => {
  const w = tank(40, 30);
  for (let y = 9; y <= 27; y++) for (let x = 10; x <= 30; x++) { const i = at(w, x, y); w.rock[i] = 1; w.soil[i] = 0; }   // a slab of rock all round where the nest will go
  setNest(w, 0, 20, 18, 3);
  for (let y = 9; y <= 27; y++) for (let x = 10; x <= 30; x++) assert.equal(w.rock[at(w, x, y)], (x - 20) ** 2 + (y - 18) ** 2 <= 16 ? 0 : 1, `rock ${x},${y}`);
  for (const [x, y] of [[24, 18], [16, 18], [20, 22], [20, 14]]) assert.equal(w.rock[at(w, x, y)], 0);        // exactly one cell beyond the rim, at the four ends
  for (const [x, y] of [[25, 18], [15, 18], [20, 23], [20, 13], [23, 21]]) assert.equal(w.rock[at(w, x, y)], 1);
});
test('setNest: the nest is kept inside the tank and under the ground line', () => {
  const w = tank(40, 30), g = w.ground;
  setNest(w, 0, -50, -50, 3); assert.deepEqual(w.nest[0], { x: 5, y: g + 4, r: 3 });
  setNest(w, 0, 500, 500, 3); assert.deepEqual(w.nest[0], { x: 40 - 6, y: 30 - 6, r: 3 });
  setNest(w, 0, 5, g + 4, 3); assert.deepEqual(w.nest[0], { x: 5, y: g + 4, r: 3 });                         // exactly at the limit: left where it is
  for (let i = 0; i < w.n; i++) { const x = i % 40, y = (i - x) / 40; if (x === 0 || y === 0 || x === 39 || y === 29) assert.equal(w.rock[i], 1); }   // the frame survives a nest in the corner
  assert.equal(w.rock[at(w, 1, g + 4)], 0);
});
test('setNest refuses a side that is not 0 or 1, a chamber smaller than 2, and anything that is not a number', () => {
  const w = tank();
  for (const bad of [[w, 2, 20, 18, 3], [w, -1, 20, 18, 3], [w, '0', 20, 18, 3], [w, null, 20, 18, 3], [w, 0, 20, 18, 1.99], [w, 0, NaN, 18, 3], [w, 0, 20, '18', 3], [w, 0, 20, 18, 10n], [{}, 0, 20, 18, 3]]) assert.equal(setNest(...bad), false);
  assert.deepEqual(w.nest, [null, null]); assert.equal(w.rival, false);
  assert.equal(setNest(w, 0, 20, 18, 2), true);
  assert.equal(setNest(w, 1, 30, 18, 2), true);
});

// ---- fieldPass against a plain re-statement of the rules, cell by cell, in doubles
function expected(w, env) {
  const { W, H, n } = w, e = env || {};
  let decayT = 1 - Math.pow(0.5, 0.1 / 540), rain = 0;
  if (typeof e.trailDecay === 'number' && Number.isFinite(e.trailDecay)) decayT = Math.min(0.999, Math.max(0, e.trailDecay));
  if (typeof e.rain === 'number' && Number.isFinite(e.rain)) rain = Math.min(1, Math.max(0, e.rain));
  const soil = new Float64Array(n), grain = new Float64Array(n), winner = new Int32Array(n), f = new Float64Array(FIELDS * n), water = new Float64Array(w.water);
  let dug = w.dug, taken = w.taken;
  for (let i = 0; i < n; i++) {
    const took = Math.min(w.soil[i], w.dig[i] * (1.4 - w.hard[i]));
    soil[i] = Math.fround(w.soil[i] - took); dug += took; winner[i] = w.claim[i];
    grain[i] = w.grain[i] + w.drop[i]; if (w.claim[i] !== NONE) { grain[i] -= 1; taken += 1; }
  }
  const perm = (i) => (w.rock[i] === 1 ? 0 : 1 - 0.65 * soil[i]);
  const D = [0.03, 0.03, 0.2, 0.2, 0.03, 0.03, 0.2], keep = [1 - decayT, 1 - decayT, 0.998, 0.9992, 1 - decayT, 1 - decayT, 0.9992], plane = [0, 1, -1, -1, 2, 3, -1];
  for (let k = 0; k < FIELDS; k++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, c = w.f[k * n + i];
    let lap = 0;
    for (const j of [i - 1, i + 1, i - W, i + W]) lap += Math.min(perm(i), perm(j)) * (w.f[k * n + j] - c);
    let v = (c + D[k] * lap) * keep[k];
    if (plane[k] >= 0) v += w.dep[plane[k] * n + i];
    if (k === 2) v += 0.05 * (grain[i] + w.wake[i]);
    v *= 1 - 0.5 * Math.min(1, w.water[i]);
    f[k * n + i] = v > FLOOR ? v : 0;
  }
  for (const [s, k] of [[0, 3], [1, 6]]) { const nest = w.nest[s]; if (!nest) continue; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (Math.hypot(x - nest.x, y - nest.y) <= nest.r && w.rock[y * W + x] === 0) f[k * n + y * W + x] += 0.2; }
  let wet = w.wet;
  if (w.wet + rain !== 0) {
    const open = (i) => w.rock[i] === 0 && soil[i] < 0.5;
    const top = (w.ground - 1) * W; for (let x = 0; x < W; x++) if (open(top + x)) water[top + x] += 0.05 * rain;
    const now = new Float64Array(n), down = (i) => (open(i) && open(i + W) ? 0.6 * Math.min(water[i], 1 - water[i + W]) : 0), side = (a, b) => (open(a) && open(b) ? 0.2 * (water[a] - water[b]) : 0);
    wet = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!open(i)) continue; const v = Math.min(1, (water[i] - down(i) + down(i - W) - side(i, i + 1) + side(i - 1, i)) * 0.998); now[i] = v > DAMP ? v : 0; wet += now[i]; }
    water.set(now);
  }
  return { soil, grain, winner, f, water, wet, dug, taken, presPrev: new Float32Array(w.pres) };
}
function busy(seed, rival) {
  const w = makeWorld(36, 26); generate(w, seed, { pebbles: 3, pockets: 3, grains: 2, near: 6, far: 14, nestX: 18, nestY: 16 });
  setNest(w, 0, 18, 16, 3); if (rival) setNest(w, 1, 28, 18, 2);
  carve(w, 18, 8, 2, 8); carve(w, 9, 16, 8, 1.5);
  for (let i = 0; i < w.n; i++) {
    if (w.rock[i] === 1) continue;
    for (let k = 0; k < FIELDS; k++) if (uni(seed, i, k, 71) < 0.25) w.f[k * w.n + i] = uni(seed, i, k, 72) * 3;
    if (uni(seed, i, 0, 73) < 0.2) w.dig[i] = uni(seed, i, 1, 73);
    if (uni(seed, i, 0, 74) < 0.1) w.dep[Math.floor(uni(seed, i, 1, 74) * 4) * w.n + i] = Math.round(uni(seed, i, 2, 74) * 2048) / 1024;
    if (uni(seed, i, 0, 75) < 0.1) w.wake[i] = 1 + Math.floor(uni(seed, i, 1, 75) * 3);
    if (uni(seed, i, 0, 76) < 0.08) w.drop[i] = 1;
    if (w.grain[i] > 0 && uni(seed, i, 0, 77) < 0.5) w.claim[i] = Math.floor(uni(seed, i, 1, 77) * 500);
    if (w.soil[i] < 0.5 && uni(seed, i, 0, 78) < 0.3) w.water[i] = uni(seed, i, 1, 78);
    w.pres[i] = Math.floor(uni(seed, i, 0, 79) * 3); w.pres[w.n + i] = Math.floor(uni(seed, i, 1, 79) * 2);
  }
  w.wet = [...w.water].reduce((a, x) => a + x, 0);
  return w;
}
function agree(w, want, label) {
  const { n } = w;
  for (let i = 0; i < n; i++) {
    assert.ok(close(w.soil[i], want.soil[i]), `${label}: soil ${i}: ${w.soil[i]} vs ${want.soil[i]}`);
    assert.equal(w.grain[i], want.grain[i], `${label}: grain ${i}`);
    assert.equal(w.winner[i], want.winner[i], `${label}: winner ${i}`);
    assert.equal(w.claim[i], NONE); assert.equal(w.dig[i], 0); assert.equal(w.drop[i], 0); assert.equal(w.wake[i], 0);
    assert.ok(close(w.water[i], want.water[i]), `${label}: water ${i}: ${w.water[i]} vs ${want.water[i]}`);
    assert.equal(w.presPrev[i], want.presPrev[i]); assert.equal(w.presPrev[n + i], want.presPrev[n + i]); assert.equal(w.pres[i], 0); assert.equal(w.pres[n + i], 0);
  }
  for (let j = 0; j < FIELDS * n; j++) assert.ok(close(w.f[j], want.f[j]), `${label}: field ${Math.floor(j / n)} cell ${j % n}: ${w.f[j]} vs ${want.f[j]}`);
  for (let j = 0; j < 4 * n; j++) assert.equal(w.dep[j], 0);
  assert.ok(close(w.wet, want.wet, 1e-4), `${label}: wet ${w.wet} vs ${want.wet}`); assert.ok(close(w.dug, want.dug, 1e-4)); assert.equal(w.taken, want.taken);
}
test('fieldPass: every cell of a busy tank, against the rules restated in plain terms', () => {
  for (const [seed, rival, env] of [[1, false, {}], [2, true, { rain: 0.7 }], [3, true, { trailDecay: 0.01, rain: 1 }], [4, false, { trailDecay: 0 }], [5, true, undefined]]) {
    const w = busy(seed, rival), want = expected(w, env);
    assert.equal(fieldPass(w, env), true);
    agree(w, want, `seed ${seed}`);
  }
});
test('fieldPass: twenty frames in a row stay in step with the restated rules, and nothing leaks into rock', () => {
  const w = busy(9, true);
  for (let t = 0; t < 20; t++) {
    const env = { rain: t < 8 ? 1 : 0 }, want = expected(w, env);
    fieldPass(w, env); agree(w, want, `frame ${t}`);
    if (t % 3 === 0) { w.dep[w.n + at(w, 18, 16)] = 1; w.wake[at(w, 10, 16)] = 2; w.dig[at(w, 20, 20)] = 0.5; w.pres[at(w, 18, 16)] = 4; }
  }
  for (let i = 0; i < w.n; i++) if (w.rock[i] === 1) { for (let k = 0; k < FIELDS; k++) assert.equal(w.f[k * w.n + i], 0); assert.equal(w.water[i], 0); }
});
test('fieldPass: the environment is read one number at a time, and what is not a number is the default', () => {
  const same = (envA, envB) => { const a = busy(6, true), b = busy(6, true); fieldPass(a, envA); fieldPass(b, envB); assert.deepEqual([...a.f], [...b.f]); assert.deepEqual([...a.water], [...b.water]); };
  const plastic = decayPerFrame(ANATOMY.TRAIL_HALF_LIFE_S);
  same({}, { trailDecay: plastic, rain: 0 }); same(null, {}); same(7, {}); same('env', {});
  same({ trailDecay: 'fast' }, {}); same({ trailDecay: NaN }, {}); same({ rain: 'hard' }, {}); same({ rain: NaN }, {});
  same({ trailDecay: -5 }, { trailDecay: 0 }); same({ trailDecay: 5 }, { trailDecay: 0.999 });
  same({ rain: 9 }, { rain: 1 }); same({ rain: -9 }, { rain: 0 });
  const differ = (envA, envB) => { const a = busy(6, true), b = busy(6, true); fieldPass(a, envA); fieldPass(b, envB); assert.notDeepEqual([...a.f, ...a.water], [...b.f, ...b.water]); };
  differ({ trailDecay: 0.5 }, {}); differ({ rain: 1 }, {});
  for (const fake of [null, {}, 7, { ...makeWorld(16, 16) }]) assert.equal(fieldPass(fake, {}), false);
});
test('fieldPass: the trail fades at its measured half-life, and the odour floor is exact', () => {
  const w = makeWorld(16, 16);                                            // an open tank with a rock frame and nothing else
  for (let i = 0; i < w.n; i++) { const x = i % 16, y = (i - x) / 16; w.rock[i] = x === 0 || y === 0 || x === 15 || y === 15 ? 1 : 0; }
  for (let i = 0; i < w.n; i++) if (w.rock[i] === 0) w.f[i] = 8;         // trail everywhere: nothing to spread, only fading
  fieldPass(w, {});
  assert.ok(close(w.f[at(w, 7, 7)], 8 * (1 - decayPerFrame(540)), 1e-6));
  for (let t = 0; t < 99; t++) fieldPass(w, {});
  assert.ok(close(w.f[at(w, 7, 7)], 8 * Math.pow(0.5, 100 * MODEL.FRAME_S / 540), 1e-4));
  // the floor: one enclosed cell, nothing to spread to, no fading
  const cell = makeWorld(16, 16); cell.rock.fill(1); cell.rock[at(cell, 7, 7)] = 0;
  cell.f[at(cell, 7, 7)] = FLOOR; fieldPass(cell, { trailDecay: 0 }); assert.equal(cell.f[at(cell, 7, 7)], 0);                    // exactly at the floor: nothing
  cell.f[at(cell, 7, 7)] = FLOOR * 1.5; fieldPass(cell, { trailDecay: 0 }); assert.equal(cell.f[at(cell, 7, 7)], Math.fround(FLOOR * 1.5));   // above it: kept
  assert.equal(FLOOR, 2 ** -20); assert.equal(DAMP, 2 ** -13);
});
test('fieldPass: odour passes soil at SOIL_PERM of the open rate, passes rock not at all, and what leaves one cell arrives in the next', () => {
  const pair = (soilNext) => { const w = makeWorld(16, 16); w.rock.fill(1); const a = at(w, 7, 7), b = at(w, 8, 7); w.rock[a] = 0; w.rock[b] = 0; w.soil[b] = soilNext; w.f[2 * w.n + a] = 10; fieldPass(w, {}); return [w.f[2 * w.n + a], w.f[2 * w.n + b]]; };
  const [a0, b0] = pair(0);
  assert.ok(close(b0, 10 * MODEL.FOOD_D * (1 - MODEL.FOOD_DECAY), 1e-6)); assert.ok(close(a0, 10 * (1 - MODEL.FOOD_D) * (1 - MODEL.FOOD_DECAY), 1e-6));
  assert.ok(close(a0 + b0, 10 * (1 - MODEL.FOOD_DECAY), 1e-6));                                             // what one cell lost the other gained
  const [, b1] = pair(1);
  assert.ok(close(b1, 10 * MODEL.FOOD_D * MODEL.SOIL_PERM * (1 - MODEL.FOOD_DECAY), 1e-6));
  const [, bHalf] = pair(0.5); assert.ok(close(bHalf, 10 * MODEL.FOOD_D * (1 - 0.65 * 0.5) * (1 - MODEL.FOOD_DECAY), 1e-6));
  assert.deepEqual([...DIFFUSE], [MODEL.TRAIL_D, MODEL.HOME_D, MODEL.FOOD_D, MODEL.NEST_D, MODEL.TRAIL_D, MODEL.HOME_D, MODEL.NEST_D]);
  const walled = makeWorld(16, 16); walled.rock.fill(1); walled.rock[at(walled, 7, 7)] = 0; walled.f[2 * walled.n + at(walled, 7, 7)] = 10; fieldPass(walled, {});
  assert.equal(count(walled.f, (x) => x !== 0), 1);
});
test('fieldPass: each deposit plane feeds its own field, grain and wake feed the food odour, the nest feeds its own', () => {
  for (const [plane, field] of [[0, 0], [1, 1], [2, 4], [3, 5]]) {
    const w = tank(); const i = at(w, 20, 20); w.dep[plane * w.n + i] = 1.5; fieldPass(w, {});
    for (let k = 0; k < FIELDS; k++) assert.equal(w.f[k * w.n + i], k === field ? 1.5 : 0, `plane ${plane} field ${k}`);
  }
  const w = tank(); const i = at(w, 20, 20), j = at(w, 25, 20); w.grain[i] = 3; w.wake[j] = 2; fieldPass(w, {});
  assert.ok(close(w.f[2 * w.n + i], MODEL.FOOD_SRC * 3, 1e-6)); assert.ok(close(w.f[2 * w.n + j], MODEL.FOOD_SRC * 2, 1e-6));
  for (const k of [0, 1, 3, 4, 5, 6]) { assert.equal(w.f[k * w.n + i], 0); assert.equal(w.f[k * w.n + j], 0); }
  const n = tank(); setNest(n, 0, 12, 18, 3); setNest(n, 1, 28, 18, 2); fieldPass(n, {});
  for (let y = 12; y < 25; y++) for (let x = 6; x < 34; x++) {
    const c = at(n, x, y);
    assert.ok(close(n.f[3 * n.n + c], (x - 12) ** 2 + (y - 18) ** 2 <= 9 ? MODEL.NEST_SRC : 0, 1e-6), `own nest ${x},${y}`);
    assert.ok(close(n.f[6 * n.n + c], (x - 28) ** 2 + (y - 18) ** 2 <= 4 ? MODEL.NEST_SRC : 0, 1e-6), `rival nest ${x},${y}`);
  }
});
test('fieldPass: digging takes soil, slower from hard soil, never more than is there', () => {
  const w = tank(), i = at(w, 20, 20), hard = w.hard[i];
  w.dig[i] = 0.2; fieldPass(w, {});
  assert.ok(close(w.soil[i], 1 - 0.2 * (1.4 - hard), 1e-6)); assert.ok(close(w.dug, 0.2 * (1.4 - hard), 1e-6)); assert.equal(w.dig[i], 0);
  w.dig[i] = 50; fieldPass(w, {}); assert.equal(w.soil[i], 0); assert.ok(close(w.dug, 1, 1e-6));
  w.dig[i] = 50; fieldPass(w, {}); assert.equal(w.soil[i], 0); assert.ok(close(w.dug, 1, 1e-6));           // nothing left to take
});
test('fieldPass: a claimed grain is taken by the claimant named, a dropped grain is put back', () => {
  const w = tank(), i = at(w, 20, 20), j = at(w, 22, 20);
  w.grain[i] = 2; w.claim[i] = 41; w.drop[j] = 1;
  fieldPass(w, {});
  assert.equal(w.grain[i], 1); assert.equal(w.winner[i], 41); assert.equal(w.claim[i], NONE); assert.equal(w.taken, 1);
  assert.equal(w.grain[j], 1); assert.equal(w.winner[j], NONE); assert.equal(w.drop[j], 0);
  fieldPass(w, {});
  assert.equal(w.grain[i], 1); assert.equal(w.winner[i], NONE); assert.equal(w.taken, 1);                  // the winner is named for one frame only
  w.claim[i] = 0; fieldPass(w, {}); assert.equal(w.winner[i], 0); assert.equal(w.grain[i], 0);              // ant 0 can win too
});
test('fieldPass: rain lands on the open ground line, falls into what is dug, and dries', () => {
  const w = tank(40, 30), g = w.ground;
  carve(w, 20, g + 5, 0.6, 6);                                                                            // a shaft down from the surface
  fieldPass(w, { rain: 1 });
  for (let x = 1; x < 39; x++) if (Math.abs(x - 20) > 1) assert.ok(close(w.water[at(w, x, g - 1)], 0.05 * 0.998, 1e-6), `ground line at ${x}`);
  assert.equal(w.water[at(w, 5, g)], 0);                                                                  // soil holds no water
  assert.ok(w.wet > 0);
  for (let t = 0; t < 120; t++) fieldPass(w, { rain: 1 });
  assert.ok(w.water[at(w, 20, g + 8)] > 0.2, `the bottom of the shaft holds ${w.water[at(w, 20, g + 8)]}`);
  assert.equal(w.water[at(w, 22, g + 8)], 0);
  for (let i = 0; i < w.n; i++) assert.ok(w.water[i] >= 0 && w.water[i] <= 1);                            // never negative, never more than a cellful
  for (let t = 0; t < 12000 && w.wet > 0; t++) fieldPass(w, {});
  assert.equal(w.wet, 0); assert.equal(count(w.water, (x) => x !== 0), 0);                                 // it dries out completely
});
test('fieldPass: a dry tank with no rain is left dry, water washes odour out, and a half-full cell of soil is closed to it', () => {
  const dry = tank(); fieldPass(dry, {}); assert.equal(count(dry.water, (x) => x !== 0), 0); assert.equal(dry.wet, 0);
  const w = tank(), i = at(w, 20, 20); carve(w, 20, 20, 1, 1);
  w.dep[i] = 1; w.water[i] = 1; w.wet = 1; fieldPass(w, {}); assert.ok(close(w.f[i], 0.5, 1e-6));           // a full cell halves what is laid in it
  const h = tank(), a = at(h, 20, 20), b = at(h, 21, 20), c = at(h, 19, 20);
  carve(h, 20, 20, 0.5, 0.5); h.soil[b] = 0.5; h.soil[c] = Math.fround(0.4999);
  h.water[a] = 1; h.wet = 1; fieldPass(h, {});
  assert.equal(h.water[b], 0); assert.ok(h.water[c] > 0);                                                 // exactly half soil is closed; just under half is open
  const still = tank(), s = at(still, 20, 20); carve(still, 20, 20, 0.5, 0.5); still.water[s] = 0.5; still.wet = 0;   // water the tank does not know about is not moved
  fieldPass(still, {}); assert.equal(still.water[s], 0.5);
});
test('fieldPass: water that is exactly at the drying floor is gone, above it is kept', () => {
  const w = makeWorld(16, 16); w.rock.fill(1); const i = at(w, 7, 7); w.rock[i] = 0;
  w.water[i] = DAMP / 0.998 * 1.0000001; w.wet = 1; fieldPass(w, {}); const kept = w.water[i];
  assert.ok(kept > DAMP && kept < DAMP * 1.001);
  w.water[i] = DAMP; w.wet = 1; fieldPass(w, {}); assert.equal(w.water[i], 0);
});
test('fieldPass: who was where this frame is who was where last frame, next frame', () => {
  const w = tank(), i = at(w, 20, 20); w.pres[i] = 3; w.pres[w.n + i] = 2;
  fieldPass(w, {}); assert.equal(w.presPrev[i], 3); assert.equal(w.presPrev[w.n + i], 2); assert.equal(w.pres[i], 0);
  fieldPass(w, {}); assert.equal(w.presPrev[i], 0);
});
