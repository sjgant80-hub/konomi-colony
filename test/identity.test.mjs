// identity.test.mjs — THE HARNESS, GATED BY REPRODUCTION. src/assays.mjs and src/run.mjs decide nothing the kernels do
// not, so they are not mutation-gated; instead a small run is repeated from its seed here and every number must come
// back exactly as written down. Change anything that can change a result and this fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { one, assemble, SEALED, DEV_SEEDS, ARMS, STATS } from '../src/run.mjs';
import { MODES } from '../kernel/colony.mjs';
import { PLAN, BANDS } from '../kernel/verdict.mjs';

const SMALL = { N: 12, K: 64, frames: 1500, choiceDice: 1 };
const PINNED = {
  circuit: { delivered: 0, grasps: 2, hvN: 2, hvErrBL: 2.557962157341714, sparsityPct: 7.742071480861744, routedPct: 2.088888888888889, firstTrail: 1500, dug: 1620.3673449411074, choiceA: 5, choiceB: 6, choiceNone: 1 },
  scripted: { delivered: 8, grasps: 17, hvN: 0, sparsityPct: NaN, routedPct: 0, firstTrail: 250, dug: 1595.8631818725087, choiceA: 0, choiceB: 0, choiceNone: 0 },
  night: { delivered: 0, grasps: 2, hvN: 2, hvErrBL: 3.5422303805382453, sparsityPct: 7.781072293597304, routedPct: 2.0555555555555554, firstTrail: 1500, dug: 1596.5747329564579, choiceA: 5, choiceB: 6, choiceNone: 1 },
};
for (const [arm, want] of Object.entries(PINNED)) test(`a small ${arm} run comes back number for number`, () => {
  const r = one(arm, 4, SMALL);
  assert.equal(r.arm, arm); assert.equal(r.seed, 4); assert.equal(r.config.N, 12); assert.equal(r.config.K, 64); assert.equal(r.config.frames, 1500);
  for (const [k, v] of Object.entries(want)) { if (Number.isNaN(v)) assert.ok(Number.isNaN(r.numbers[k]), k); else assert.equal(r.numbers[k], v, k); }
  assert.equal(r.numbers.firstTrailSeen, want.firstTrail < 1500);
});
test('the sealed seeds are fresh: none was used while the model was being built', () => {
  assert.deepEqual([...SEALED.seeds], [9001, 9002, 9003, 9004, 9005, 9006, 9007, 9008]);
  for (const s of SEALED.seeds) assert.ok(!DEV_SEEDS.includes(s));
  assert.equal(SEALED.N, 64); assert.equal(SEALED.K, 512); assert.equal(SEALED.frames, 12000); assert.equal(SEALED.choiceDice, 8);
  assert.deepEqual([...ARMS], [...MODES, 'night']);
  for (const m of PLAN) assert.ok(STATS.includes(m.stat), m.stat); for (const b of BANDS) assert.ok(STATS.includes(b.stat));
});
test('assemble: one column per arm and statistic, in seed order, a missing run named and left as a hole', () => {
  const runs = []; for (const arm of ARMS) for (const seed of [11, 12]) if (!(arm === 'frozen' && seed === 12)) runs.push({ arm, seed, numbers: Object.fromEntries(STATS.map((s, i) => [s, arm === 'circuit' ? 10 + i + seed : 1 + i])) });
  const rec = assemble(runs, [11, 12]);
  assert.deepEqual(rec.missing, ['frozen-12']);
  assert.deepEqual(rec.table.circuit.hvRatio, [21, 22]); assert.deepEqual(rec.table.random.hvRatio, [1, 1]);
  assert.equal(rec.table.frozen.ratePerK[0], 4); assert.ok(Number.isNaN(rec.table.frozen.ratePerK[1]));
  assert.equal(rec.summary.circuit.hvRatio.mean, 21.5); assert.equal(rec.summary.frozen.ratePerK.n, 1);
  assert.equal(rec.rulings.measures.length, PLAN.length);
  assert.equal(rec.rulings.measures.find((m) => m.id === 'food').ruling, 'MEASURED');                     // 24.5 a seed against 4
  assert.equal(rec.rulings.measures.find((m) => m.id === 'food-without-learning').ruling, 'VOID');         // the arm with a hole cannot be paired
});
