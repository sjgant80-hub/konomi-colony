import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAT_EVERY, EAT_PER, LAY_EVERY, BROOD_COST, STARVE_LIMIT, OVERRUN_LIMIT, rations, target, newGame, tick, efficiency, score, hunger } from '../kernel/score.mjs';

const run = (game, N, frames, tally) => { for (let t = 0; t < frames; t++) tick(game, N, typeof tally === 'function' ? tally(t) : tally); return game; };

test('rations and the brood target scale with the colony', () => {
  assert.deepEqual([1, 8, 32, 33, 64, 512, 4096].map(rations), [1, 1, 1, 2, 2, 16, 128]);
  assert.deepEqual([1, 8, 64, 512, 4096].map(target), [3, 4, 12, 34, 96]);
  for (const bad of [0, -5, NaN, '64', null, Infinity]) { assert.equal(rations(bad), 1); assert.equal(target(bad), 3); }
  assert.equal(EAT_PER, 32);
});
test('a new colony has a larder of six meals and nothing else', () => {
  assert.deepEqual(newGame(64), { status: 'alive', frame: 0, store: 12, brood: 0, delivered: 0, eaten: 0, hungry: 0, raided: 0, overrun: 0, straight: 0, walked: 0 });
  assert.equal(newGame(4096).store, 768); assert.equal(newGame(1).store, 6);
});
test('grain delivered goes into the larder; every EAT_EVERY frames the colony eats', () => {
  const g = newGame(64);
  tick(g, 64, { delivered: 3, straight: 30, walked: 60 });
  assert.equal(g.store, 15); assert.equal(g.delivered, 3); assert.equal(g.frame, 1); assert.equal(g.straight, 30); assert.equal(g.walked, 60);
  run(g, 64, EAT_EVERY - 2, {});
  assert.equal(g.eaten, 0); assert.equal(g.frame, EAT_EVERY - 1);
  tick(g, 64, {});
  assert.equal(g.frame, EAT_EVERY); assert.equal(g.eaten, 2);
});
test('the queen lays every LAY_EVERY frames when the larder holds a brood and a meal to spare', () => {
  const g = newGame(64);                                   // larder 12, a meal is 2, a brood costs 6
  run(g, 64, LAY_EVERY, {});
  assert.equal(g.brood, 1); assert.equal(g.store, 6);
  const exact = newGame(64); exact.store = BROOD_COST + 2;  // exactly a brood and a meal: she lays
  run(exact, 64, LAY_EVERY, {}); assert.equal(exact.brood, 1); assert.equal(exact.store, 2);
  const short = newGame(64); short.store = BROOD_COST + 1;  // one grain short: she does not
  run(short, 64, LAY_EVERY, {}); assert.equal(short.brood, 0); assert.equal(short.store, BROOD_COST + 1);
  const early = newGame(64); run(early, 64, LAY_EVERY - 1, {}); assert.equal(early.brood, 0);
});
test('an empty larder at mealtime is a missed meal; STARVE_LIMIT of them in a row and the colony has starved', () => {
  const g = newGame(64); g.store = 1;
  run(g, 64, EAT_EVERY, {});
  assert.equal(g.hungry, 1); assert.equal(g.store, 0); assert.equal(g.eaten, 1); assert.equal(g.status, 'alive');
  run(g, 64, EAT_EVERY * (STARVE_LIMIT - 2), {});
  assert.equal(g.hungry, STARVE_LIMIT - 1); assert.equal(g.status, 'alive');
  run(g, 64, EAT_EVERY, {});
  assert.equal(g.hungry, STARVE_LIMIT); assert.equal(g.status, 'starved');
  const frozen = { ...g }; tick(g, 64, { delivered: 50 }); assert.deepEqual(g, frozen);          // a finished run does not move
  const fed = newGame(64); fed.store = 0; run(fed, 64, EAT_EVERY, {}); assert.equal(fed.hungry, 1);
  fed.store = 2; run(fed, 64, EAT_EVERY, {}); assert.equal(fed.hungry, 0);                        // exactly one meal in the larder: fed, and the count resets
});
test('raiders take what is in the larder and no more', () => {
  const g = newGame(64);
  tick(g, 64, { raided: 5 }); assert.equal(g.store, 7); assert.equal(g.raided, 5);
  tick(g, 64, { raided: 50 }); assert.equal(g.store, 0); assert.equal(g.raided, 12);
  tick(g, 64, { raided: 3 }); assert.equal(g.store, 0); assert.equal(g.raided, 12);
});
test('a colony with an empty larder and more foes than ants in the nest for OVERRUN_LIMIT frames is overrun', () => {
  const g = newGame(64); g.store = 0;
  run(g, 64, OVERRUN_LIMIT - 1, { foesInNest: 3, ownInNest: 2 });
  assert.equal(g.overrun, OVERRUN_LIMIT - 1);
  assert.ok(g.status === 'alive' || g.status === 'starved');
  const h = newGame(4096); h.store = 0; h.hungry = -1000;
  run(h, 4096, OVERRUN_LIMIT - 1, { foesInNest: 3, ownInNest: 2 }); assert.equal(h.status, 'alive'); assert.equal(h.overrun, OVERRUN_LIMIT - 1);
  tick(h, 4096, { foesInNest: 3, ownInNest: 2 }); assert.equal(h.status, 'overrun');
  const even = newGame(64); even.store = 0; tick(even, 64, { foesInNest: 2, ownInNest: 2 }); assert.equal(even.overrun, 0);    // as many defenders as foes: held
  const stocked = newGame(64); tick(stocked, 64, { foesInNest: 9, ownInNest: 0 }); assert.equal(stocked.overrun, 0);          // grain in the larder: not overrun
  const reset = newGame(64); reset.store = 0; run(reset, 64, 10, { foesInNest: 3, ownInNest: 0 }); assert.equal(reset.overrun, 10); tick(reset, 64, {}); assert.equal(reset.overrun, 0);
});
test('raising the target brood wins, exactly at the target', () => {
  const g = newGame(64); g.brood = target(64) - 1; g.store = 0;
  tick(g, 64, {}); assert.equal(g.status, 'alive');
  g.brood = target(64); tick(g, 64, {}); assert.equal(g.status, 'won');
  const both = newGame(64); both.brood = target(64); both.hungry = STARVE_LIMIT; tick(both, 64, {}); assert.equal(both.status, 'won');   // winning is ruled first
});
test('efficiency, score and hunger are read off the game', () => {
  const g = newGame(64);
  assert.equal(efficiency(g), 0); assert.equal(score(g), 0); assert.equal(hunger(g), 0);
  g.delivered = 40; g.brood = 3; g.straight = 300; g.walked = 600;
  assert.equal(efficiency(g), 0.5); assert.equal(score(g), 40 + 75 + 50);
  g.straight = 900; assert.equal(efficiency(g), 1);                                                   // never more than straight
  g.hungry = 2; assert.ok(Math.abs(hunger(g) - 0.2) < 1e-12); g.hungry = 9; assert.equal(hunger(g), 0.5);
  for (const bad of [null, undefined, 7, 'game', {}, { status: 'alive' }, { store: 3 }, { status: 5, store: 3 }, { status: 'alive', store: NaN }]) { assert.equal(efficiency(bad), 0); assert.equal(score(bad), 0); assert.equal(hunger(bad), 0); assert.equal(tick(bad, 64, {}), bad); }
});
test('tick ignores a tally that is not numbers', () => {
  const g = newGame(64);
  tick(g, 64, { delivered: 'many', straight: NaN, walked: -5, raided: null, foesInNest: Infinity, ownInNest: {} });
  assert.equal(g.store, 12); assert.equal(g.delivered, 0); assert.equal(g.walked, 0); assert.equal(g.frame, 1);
  for (const tally of [null, undefined, 7, 'x', []]) tick(g, 64, tally);
  assert.equal(g.frame, 6); assert.equal(g.store, 12);
});
