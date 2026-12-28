// fuzz.test.mjs — A PURE KERNEL NEVER THROWS ON GARBAGE. Every function every kernel exports is called with good
// arguments, and then again with each argument in turn replaced by each of witness's hostile values (null, NaN, a
// BigInt, a circular object, an object whose getters throw, a huge array ...), and once with every argument hostile.
// None may throw. The table below must name every exported function: one that is missing fails the suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { hostileInputs } from '../vendor/witness/witness.mjs';
import { makeWorld, generate, setNest, carve } from '../kernel/world.mjs';
import { makeColony, place } from '../kernel/colony.mjs';
import { ringWeights, seedBump } from '../kernel/ring.mjs';
import { clawTable } from '../kernel/mushroom.mjs';
import { uni } from '../kernel/dice.mjs';
import { newGame, newHand } from '../kernel/score.mjs';
import { pack } from '../kernel/save.mjs';

const f32 = (n, v = 0) => new Float32Array(n).fill(v);
const world = () => { const w = makeWorld(32, 24); generate(w, 1, { pebbles: 1, pockets: 1 }); carve(w, 16, 14, 10, 6); setNest(w, 0, 10, 14, 3); setNest(w, 1, 24, 14, 2); return w; };
const colony = (w, N = 2) => { const c = makeColony({ N, K: 8, bytes: new Uint8Array([1, 2, 3]), mode: 'circuit', side: 0, seed: 1 }); place(c, w); return c; };
const ant = () => ({ e: (() => { const e = f32(16); seedBump(e, 0, ringWeights(null)); return e; })(), h: f32(16, 0.5), goal: f32(16, 0.5), co: Float32Array.from([20, 0.9, 0.01]), el: f32(8), w: f32(16, 0.5), ap: f32(8), am: f32(8) });
const sense = () => ({ oP: f32(5, 0.3), oM: f32(5), laden: false, day: 1, heading: 0, turned: 0, walked: 0.5, reward: 1, punish: 0, hasGoal: false, age: 0, wander: 1, n1: 0, n2: 0, n3: 0, n4: 0, rest: true });

// name of the kernel file → name of the export → a function returning fresh, good arguments
const GOOD = {
  body: {
    wrap: () => [3.5], limit: () => [0.3], tip: () => [10, 10, 0.5, 1, 32, 24], cell: () => [3.5, 2.5, 32], script: () => [1, 2, 0.1],
    deposit: () => [10, 1], stride: () => [1, 0.1, 0.2], drag: () => [0.5, 0.5], free: () => [0.3],
  },
  brain: { think: () => [f32(8), ant(), { claws: clawTable(8, 3), ringW: ringWeights(null), K: 8 }, { noMB: false, noCX: false, fixedNoise: false, plastic: true }, sense()] },
  colony: {
    isColony: () => [colony(world())], makeColony: () => [{ N: 2, K: 8, bytes: new Uint8Array([9]), mode: 'scripted', side: 1, seed: 3 }],
    place: () => { const w = world(); return [colony(w), w, 0, 2]; },
    stepAnts: () => { const w = world(); return [colony(w), w, 4, { daylight: 1, slow: 0.1, seized: { ant: 0, turn: 0.05 }, foeStore: 2 }, {}, []]; },
    resize: () => { const w = world(); return [colony(w, 8), w, 64]; }, lone: () => [colony(world()), 1],
  },
  dice: { uni: () => [1, 2, 3, 4], tri: () => [1, 2, 3, 4] },
  expand: { census: () => [512], totals: () => [2, 512], levelOf: () => [64], parent: () => [9] },
  gate: { prior: () => [f32(3)], verdictEntropy: () => [0.1, 0.3], decide: () => [Float32Array.from([20, 0.9, 0.01]), 0.1, 0.3] },
  genome: { genomeOf: () => [new Uint8Array([1, 2, 3])], wiring: () => [new Uint8Array([1, 2, 3]), 8], scramble: () => [8, 5, uni] },
  ladder: { rungOf: () => [{ webgpu: true, touch: false, cores: 8, storageMB: 128 }] },
  homevec: {
    accumulate: () => [f32(16, 0.5), ant().e, 2.7, 0.5], steer: () => [ant().e, f32(16, 0.4), f32(16, 0.5)], gap: () => [f32(16, 0.4), f32(16, 0.5)],
    reset: () => [f32(16)], decode: () => [f32(16, 0.4), 1.4], harmonicOf: () => [ant().e],
  },
  learn: { trace: () => [f32(8), f32(8, 0.2), f32(8, 0.1), 8], learn: () => [f32(16, 0.5), f32(8, 1), 8, 1, 0.5], recover: () => [f32(16, 0.3), 8] },
  measure: {
    stats: () => [[1, 2, 3]], homeError: () => [[{ err: 1, dist: 4 }]], perThousand: () => [3, 1000], percent: () => [3, 10], choiceIndex: () => [3, 1],
    trailLength: () => { const w = world(); w.f.fill(1); return [w, { x: 20, y: 14 }, 0.5]; }, isTrail: () => [10, 8],
  },
  mushroom: {
    okK: () => [8], glomeruli: () => [f32(32), f32(5, 0.2), true], clawTable: () => [8, 3], kenyon: () => [f32(8), f32(32, 0.3), clawTable(8, 3), 8],
    readout: () => [f32(8, 0.2), f32(16, 0.5), 8], lattice: () => [9],
  },
  params: { decayPerFrame: () => [540] },
  ring: { ringWeights: () => [f32(256, 0.2)], ringStep: () => [ant().e, f32(16), ringWeights(null), 0.05, f32(16, 0.01)], skyInput: () => [f32(16), 0.3, 1], bumpAngle: () => [ant().e], seedBump: () => [f32(16), 0.4, ringWeights(null)] },
  save: { pack: () => [{ a: 1 }, { w: f32(4, 1) }], unpack: () => [pack({ a: 1 }, { w: f32(4, 1) })] },
  score: { rations: () => [64], broodCost: () => [64], newGame: () => [64], tick: () => [newGame(64), 64, { delivered: 2 }], efficiency: () => [newGame(64)], score: () => [newGame(64)], hunger: () => [newGame(64)], supply: () => [64], rescale: () => [newGame(64), 64, 512], newHand: () => [], refill: () => [newHand(), 600], spend: () => [newHand(), 'grain'] },
  sky: { daylight: () => [100], rain: () => [5, 100], trailDecay: () => ['paper'] },
  verdict: { versus: () => [[3, 4], [1, 2], true], rule: () => [[{ beats: true }]], band: () => [7, 5, 10], dissociation: () => [true, true], judge: () => [{ circuit: { ratePerK: [3, 4] }, random: { ratePerK: [1, 2] } }] },
  world: {
    isWorld: () => [world()], makeWorld: () => [32, 24], carve: () => [world(), 16, 14, 3, 2], addGrain: () => [world(), 16, 14, 2, 3], addRock: () => [world(), 16, 18, 1],
    setNest: () => [world(), 0, 16, 14, 3], generate: () => [makeWorld(32, 24), 7, { pockets: 2, pebbles: 2 }], fieldPass: () => [world(), { rain: 1, trailDecay: 0.01 }],
  },
};

const files = readdirSync(new URL('../kernel/', import.meta.url)).filter((f) => f.endsWith('.mjs')).sort();
test('the table names every kernel and every function a kernel exports', async () => {
  assert.deepEqual(files.map((f) => f.replace('.mjs', '')), Object.keys(GOOD).sort());
  for (const f of files) {
    const mod = await import(new URL('../kernel/' + f, import.meta.url)), fns = Object.keys(mod).filter((k) => typeof mod[k] === 'function').sort();
    assert.deepEqual(fns, Object.keys(GOOD[f.replace('.mjs', '')]).sort(), `kernel/${f}`);
  }
});
for (const f of files) {
  const name = f.replace('.mjs', '');
  test(`kernel/${f}: no export throws, whatever it is handed`, async () => {
    const mod = await import(new URL('../kernel/' + f, import.meta.url));
    let calls = 0;
    for (const [fn, good] of Object.entries(GOOD[name] || {})) {
      const call = (args, label) => { try { mod[fn](...args); calls++; } catch (e) { assert.fail(`${name}.${fn} threw on ${label}: ${String(e && e.message).slice(0, 120)}`); } };
      call(good(), 'its own good arguments');
      call([], 'no arguments at all');
      for (const [label, value] of hostileInputs()) {
        const n = good().length;
        for (let i = 0; i < n; i++) { const args = good(); args[i] = value; call(args, `argument ${i} = ${label}`); }
        call(new Array(n + 1).fill(value), `every argument = ${label}`);
      }
    }
    assert.ok(calls > 0);
  });
}
