import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTROLS, MARGIN, WINS, versus, rule, band, dissociation } from '../kernel/verdict.mjs';
import { MODES } from '../kernel/colony.mjs';

test('the controls are declared in the kernel: one for every mode that is not the circuit', () => {
  assert.deepEqual(Object.keys(CONTROLS).sort(), MODES.filter((m) => m !== 'circuit').sort());
  for (const c of Object.values(CONTROLS)) { assert.ok(c.name.length > 3 && c.what.length > 20 && c.asks.length > 10); }
  assert.equal(CONTROLS['ablate-cx'].mustBreak, 'home vector'); assert.equal(CONTROLS['ablate-cx'].mustSpare, 'odour learning');
  assert.equal(CONTROLS['ablate-mb'].mustBreak, 'odour learning'); assert.equal(CONTROLS['ablate-mb'].mustSpare, 'home vector');
  assert.equal(MARGIN, 1.25); assert.equal(WINS, 0.75);
});
test('versus: higher is better — the ratio of the means and the share of seeds won', () => {
  assert.deepEqual(versus([10, 12, 9, 11], [5, 6, 10, 4], true), { n: 4, ratio: 1.68, wins: 0.75, beats: true });
  assert.equal(versus([10, 10, 10, 10], [8, 8, 8, 8], true).beats, true);          // exactly the margin: 1.25
  assert.equal(versus([10, 10, 10, 10], [8.01, 8, 8, 8], true).beats, false);      // a hair under it
  assert.equal(versus([20, 20, 1, 1], [5, 5, 5, 5], true).beats, false);           // a big mean won in only half the seeds
  assert.equal(versus([20, 20, 20, 1], [5, 5, 5, 5], true).wins, 0.75);
  assert.equal(versus([5, 5, 5, 5], [5, 5, 5, 5], true).wins, 0);                   // a tie is not a win
  assert.equal(versus([5, 5, 5, 5], [5, 5, 5, 5], true).beats, false);
});
test('versus: lower is better — the control over the circuit', () => {
  const r = versus([2, 2, 2, 2], [10, 10, 10, 1], false);
  assert.equal(r.ratio, 31 / 8); assert.equal(r.wins, 0.75); assert.equal(r.beats, true);
  assert.equal(versus([10, 10], [2, 2], false).beats, false);
  assert.equal(versus([2, 2], [2, 2], false).wins, 0);
  assert.equal(versus([4, 4], [5, 5], false).ratio, 1.25); assert.equal(versus([4, 4], [5, 5], false).beats, true);
  for (const flag of [undefined, null, 0, 'true', 1]) assert.equal(versus([4, 4], [5, 5], flag).beats, true);      // only the boolean true means higher is better
});
test('versus: a control that scored nothing', () => {
  assert.equal(versus([3, 4], [0, 0], true).ratio, Infinity); assert.equal(versus([3, 4], [0, 0], true).beats, true);
  assert.ok(Number.isNaN(versus([0, 0], [0, 0], true).ratio)); assert.equal(versus([0, 0], [0, 0], true).beats, false);
  assert.equal(versus([0, 0], [3, 4], false).ratio, Infinity); assert.equal(versus([0, 0], [3, 4], false).beats, true);
  assert.ok(Number.isNaN(versus([0, 0], [0, 0], false).ratio));
  assert.equal(versus([0, 0], [3, 4], true).ratio, 0); assert.equal(versus([3, 4], [0, 0], false).ratio, 0);
});
test('versus: unpaired, empty or unreadable lists never beat', () => {
  for (const [a, b] of [[[1, 2], [1]], [[], []], [null, [1]], [[1], null], ['x', 'y'], [[1, NaN], [1, 2]], [[1, 2], [1, 'x']]]) assert.deepEqual(versus(a, b, true), { n: 0, ratio: NaN, wins: NaN, beats: false });
  assert.equal(versus([1, NaN, 3], [1, NaN, 2], true).n, 2);                        // the same hole on both sides still pairs
});
test('rule: MEASURED only when every control is beaten; no comparison at all is VOID', () => {
  assert.equal(rule([{ beats: true }, { beats: true }]), 'MEASURED');
  assert.equal(rule([{ beats: true }, { beats: false }]), 'VOID');
  assert.equal(rule([{ beats: false }]), 'VOID');
  assert.equal(rule([{ beats: true }]), 'MEASURED');
  for (const none of [[], null, undefined, 'MEASURED', {}]) assert.equal(rule(none), 'VOID');
  for (const odd of [[null], [{}], [{ beats: 'true' }], [{ beats: 1 }], [{ beats: true }, undefined]]) assert.equal(rule(odd), 'VOID');
});
test('band: MET inside the bar, ends included, RED outside or unreadable', () => {
  assert.equal(band(7, 5, 10), 'MET'); assert.equal(band(5, 5, 10), 'MET'); assert.equal(band(10, 5, 10), 'MET');
  assert.equal(band(4.99, 5, 10), 'RED'); assert.equal(band(10.01, 5, 10), 'RED');
  for (const bad of [[NaN, 5, 10], [7, NaN, 10], [7, 5, NaN], ['7', 5, 10], [7, '5', 10], [7, 5, null]]) assert.equal(band(...bad), 'RED');
});
test('dissociation: an ablation must break its own job and spare the other', () => {
  assert.equal(dissociation(true, true), 'HELD'); assert.equal(dissociation(true, false), 'UNSPARING');
  assert.equal(dissociation(false, true), 'DECORATION'); assert.equal(dissociation(false, false), 'DECORATION');
  for (const odd of [1, 'true', null, undefined]) { assert.equal(dissociation(odd, true), 'DECORATION'); assert.equal(dissociation(true, odd), 'UNSPARING'); }
});

// ---- the plan and judge
import { PLAN, BANDS, DISSOCIATIONS, judge } from '../kernel/verdict.mjs';
const seeds = (v, n = 8) => new Array(n).fill(v);
// a table in which the circuit wins everything it is meant to
const winning = () => ({
  circuit: { hvRatio: seeds(0.1), ratePerK: seeds(40), firstTrail: seeds(200), choiceShare: seeds(0.9), sparsityPct: seeds(7) },
  random: { hvRatio: seeds(5), ratePerK: seeds(3), firstTrail: seeds(900), choiceShare: seeds(0.5), sparsityPct: seeds(7) },
  scripted: { hvRatio: seeds(NaN), ratePerK: seeds(8), firstTrail: seeds(600), choiceShare: seeds(NaN), sparsityPct: seeds(NaN) },
  'ablate-cx': { hvRatio: seeds(1), ratePerK: seeds(4), firstTrail: seeds(2000), choiceShare: seeds(0.9), sparsityPct: seeds(7) },
  'ablate-mb': { hvRatio: seeds(0.1), ratePerK: seeds(24), firstTrail: seeds(200), choiceShare: seeds(0.5), sparsityPct: seeds(NaN) },
  frozen: { hvRatio: seeds(0.1), ratePerK: seeds(25), firstTrail: seeds(200), choiceShare: seeds(0.55), sparsityPct: seeds(7) },
  'coord-off': { hvRatio: seeds(0.1), ratePerK: seeds(38), firstTrail: seeds(200), choiceShare: seeds(0.9), sparsityPct: seeds(7) },
  night: { hvRatio: seeds(0.3), ratePerK: seeds(20), firstTrail: seeds(300), choiceShare: seeds(0.9), sparsityPct: seeds(7) },
});
const ruling = (j, id) => [...j.measures, ...j.bands, ...j.dissociations].find((x) => x.id === id).ruling;

test('the plan names real controls, real measures and real ablations, each once', () => {
  const arms = [...MODES.filter((m) => m !== 'circuit'), 'night'];
  for (const m of PLAN) { assert.ok(m.controls.length > 0); for (const c of m.controls) assert.ok(arms.includes(c), `${m.id}: ${c}`); assert.equal(typeof m.higher, 'boolean'); assert.ok(m.asks.length > 15); }
  assert.equal(new Set(PLAN.map((m) => m.id)).size, PLAN.length);
  assert.deepEqual(PLAN.map((m) => m.id), ['home-vector', 'food', 'food-without-compass', 'food-without-mushroom-body', 'food-without-learning', 'food-without-coordinator', 'first-trail', 'odour-choice', 'compass-by-day']);
  assert.deepEqual(PLAN.find((m) => m.id === 'food').controls, ['random', 'scripted']);
  assert.deepEqual(PLAN.find((m) => m.id === 'home-vector').controls, ['ablate-cx', 'random']);
  assert.deepEqual(PLAN.find((m) => m.id === 'odour-choice').controls, ['frozen', 'ablate-mb']);
  assert.deepEqual(BANDS.map((b) => [b.id, b.stat, b.lo, b.hi]), [['sparsity', 'sparsityPct', 5, 10], ['home-vector-size', 'hvRatio', 0, 0.25]]);
  assert.deepEqual(DISSOCIATIONS.map((d) => [d.id, d.arm, d.breaks, d.spares]), [['no-compass', 'ablate-cx', 'home-vector', 'odour-choice'], ['no-mushroom-body', 'ablate-mb', 'odour-choice', 'home-vector']]);
  for (const d of DISSOCIATIONS) { assert.ok(PLAN.some((m) => m.id === d.breaks)); assert.ok(PLAN.some((m) => m.id === d.spares)); assert.equal(CONTROLS[d.arm].mustBreak.replace(' ', '-'), d.breaks === 'odour-choice' ? 'odour-learning' : d.breaks); }
  assert.ok(Object.isFrozen(PLAN) && Object.isFrozen(BANDS) && Object.isFrozen(DISSOCIATIONS));
});
test('judge: a circuit that beats what it should is MEASURED, MET and HELD, and the coordinator that adds 5 per cent is VOID', () => {
  const j = judge(winning());
  for (const id of ['home-vector', 'food', 'food-without-compass', 'food-without-mushroom-body', 'food-without-learning', 'first-trail', 'odour-choice', 'compass-by-day']) assert.equal(ruling(j, id), 'MEASURED', id);
  assert.equal(ruling(j, 'food-without-coordinator'), 'VOID');                       // 40 against 38: under the margin
  assert.equal(ruling(j, 'sparsity'), 'MET'); assert.equal(ruling(j, 'home-vector-size'), 'MET');
  assert.equal(ruling(j, 'no-compass'), 'HELD'); assert.equal(ruling(j, 'no-mushroom-body'), 'HELD');
  const food = j.measures.find((m) => m.id === 'food');
  assert.deepEqual(food.comparisons.map((c) => [c.control, c.n, c.ratio, c.wins, c.beats]), [['random', 8, 40 / 3, 1, true], ['scripted', 8, 5, 1, true]]);
  assert.equal(food.stat, 'ratePerK'); assert.equal(j.bands[0].value, 7); assert.equal(j.bands[0].lo, 5); assert.equal(j.bands[0].hi, 10);
  const hv = j.measures.find((m) => m.id === 'home-vector'); assert.equal(hv.comparisons[0].ratio, 10);                   // lower is better: the control over the circuit
});
test('judge: one control not beaten makes its measure VOID and leaves the others alone', () => {
  const t = winning(); t.scripted.ratePerK = seeds(60);                             // the ordinary rule wins on food
  const j = judge(t);
  assert.equal(ruling(j, 'food'), 'VOID'); assert.equal(ruling(j, 'home-vector'), 'MEASURED'); assert.equal(ruling(j, 'food-without-compass'), 'MEASURED');
  assert.equal(j.measures.find((m) => m.id === 'food').comparisons[0].beats, true); assert.equal(j.measures.find((m) => m.id === 'food').comparisons[1].beats, false);
});
test('judge: the bands are the circuit\'s own mean against the bar', () => {
  const t = winning(); t.circuit.sparsityPct = [4, 4, 4, 4, 5, 5, 5, 5]; assert.equal(ruling(judge(t), 'sparsity'), 'RED');          // mean 4.5
  t.circuit.sparsityPct = [4, 6, 4, 6, 5, 5, 5, 5]; assert.equal(ruling(judge(t), 'sparsity'), 'MET');                               // mean exactly 5
  t.circuit.hvRatio = seeds(0.26); assert.equal(ruling(judge(t), 'home-vector-size'), 'RED');
  t.circuit.sparsityPct = [7, NaN, 7]; assert.equal(judge(t).bands[0].value, 7);                                                    // a hole is left out of the mean
  t.circuit.sparsityPct = []; assert.equal(ruling(judge(t), 'sparsity'), 'RED'); assert.ok(Number.isNaN(judge(t).bands[0].value));
});
test('judge: an ablation that breaks nothing is DECORATION; one that breaks both jobs is UNSPARING', () => {
  const dec = winning(); dec['ablate-cx'].hvRatio = seeds(0.1);                      // without the compass the home vector is as good as with it
  assert.equal(ruling(judge(dec), 'no-compass'), 'DECORATION'); assert.equal(ruling(judge(dec), 'no-mushroom-body'), 'UNSPARING');   // and then the other ablation has no broken compass to beat
  const uns = winning(); uns['ablate-cx'].choiceShare = seeds(0.5);                   // without the compass the odour is not learned either
  assert.equal(ruling(judge(uns), 'no-compass'), 'UNSPARING');
  const mb = winning(); mb['ablate-mb'].choiceShare = seeds(0.9);
  assert.equal(ruling(judge(mb), 'no-mushroom-body'), 'DECORATION');
  const j = judge(winning()), d = j.dissociations[0];
  assert.equal(d.broke.beats, true); assert.deepEqual(d.spared.map((s) => s.control), ['frozen', 'ablate-mb']);                     // spared: the ablated arm against the other measure's controls
  assert.deepEqual(j.dissociations[1].spared.map((s) => s.control), ['ablate-cx', 'random']);
  const self = winning(); self.random.hvRatio = seeds(0.1);                           // if the home vector's own control is as good, nothing was spared
  assert.equal(ruling(judge(self), 'no-mushroom-body'), 'UNSPARING');
});
test('judge: a table with holes in it rules VOID, RED and DECORATION, and never throws', () => {
  for (const hole of [null, undefined, 7, 'table', {}, [], { circuit: null }, { circuit: {} }, { circuit: { ratePerK: 'x' } }, { circuit: 7, random: [] }]) {
    const j = judge(hole);
    assert.ok(j.measures.every((m) => m.ruling === 'VOID')); assert.ok(j.bands.every((b) => b.ruling === 'RED')); assert.ok(j.dissociations.every((d) => d.ruling === 'DECORATION'));
    assert.equal(j.measures.length, PLAN.length); assert.equal(j.bands.length, BANDS.length); assert.equal(j.dissociations.length, DISSOCIATIONS.length);
  }
  const short = winning(); short.random.ratePerK = seeds(3, 7);                       // one seed missing from a control: unpaired, so not beaten
  assert.equal(ruling(judge(short), 'food'), 'VOID');
});
