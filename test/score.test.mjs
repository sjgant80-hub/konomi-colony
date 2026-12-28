import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAT_EVERY, EAT_PER, LAY_EVERY, BROOD_MEALS, RESERVE_MEALS, TARGET, STARVE_LIMIT, OVERRUN_LIMIT, FOOD_EVERY, SUPPLY, HAND, rations, broodCost, newGame, tick, efficiency, score, hunger, supply, rescale, newHand, refill, spend } from '../kernel/score.mjs';

const run = (game, N, frames, tally) => { for (let t = 0; t < frames; t++) tick(game, N, typeof tally === 'function' ? tally(t) : tally); return game; };

test('rations and the cost of a brood scale with the colony; the target does not', () => {
  assert.deepEqual([1, 8, 32, 33, 64, 512, 4096].map(rations), [1, 1, 1, 2, 2, 16, 128]);
  assert.deepEqual([1, 8, 64, 512, 4096].map(broodCost), [3, 3, 6, 48, 384]);
  for (const bad of [0, -5, NaN, '64', null, Infinity]) { assert.equal(rations(bad), 1); assert.equal(broodCost(bad), 3); }
  assert.equal(EAT_PER, 32); assert.equal(BROOD_MEALS, 3); assert.equal(TARGET, 10);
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
test('the queen lays every LAY_EVERY frames when the larder holds a brood and two meals to spare', () => {
  assert.equal(RESERVE_MEALS, 2);
  const g = newGame(64);                                   // larder 12, a meal is 2, a brood costs three meals
  run(g, 64, LAY_EVERY, {});
  assert.equal(g.brood, 1); assert.equal(g.store, 6);
  const exact = newGame(64); exact.store = broodCost(64) + 4;  // exactly a brood and two meals: she lays
  run(exact, 64, LAY_EVERY, {}); assert.equal(exact.brood, 1); assert.equal(exact.store, 4);
  const short = newGame(64); short.store = broodCost(64) + 3;  // one grain short: she does not
  run(short, 64, LAY_EVERY, {}); assert.equal(short.brood, 0); assert.equal(short.store, broodCost(64) + 3);
  const big = newGame(512); run(big, 512, LAY_EVERY, {}); assert.equal(big.brood, 1); assert.equal(big.store, 96 - 48);          // a large colony pays in its own meals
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
  const g = newGame(64); g.brood = TARGET - 1; g.store = 0;
  tick(g, 64, {}); assert.equal(g.status, 'alive');
  g.brood = TARGET; tick(g, 64, {}); assert.equal(g.status, 'won');
  const both = newGame(64); both.brood = TARGET; both.hungry = STARVE_LIMIT; tick(both, 64, {}); assert.equal(both.status, 'won');   // winning is ruled first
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

test('the grain that falls is twice what the colony eats, in pockets sized to the colony', () => {
  assert.equal(FOOD_EVERY, 1500); assert.equal(SUPPLY, 2);
  assert.deepEqual([1, 8, 64, 512, 4096].map(supply), [{ pockets: 1, radius: 1, each: 1 }, { pockets: 1, radius: 1, each: 1 }, { pockets: 1, radius: 1, each: 2 }, { pockets: 1, radius: 2, each: 7 }, { pockets: 7, radius: 2, each: 8 }]);
  assert.deepEqual(supply(192), { pockets: 1, radius: 1, each: 6 });           // a share of exactly 30 grains still fits the small pocket
  assert.deepEqual(supply(193), { pockets: 1, radius: 2, each: 3 });           // one meal more and it is the large one
  for (const N of [1, 8, 64, 192, 512, 4096]) {
    const s = supply(N), eaten = (rations(N) * FOOD_EVERY) / EAT_EVERY, falls = s.pockets * s.each * [0, 5, 13][s.radius];
    assert.ok(falls >= SUPPLY * eaten, 'at least twice what is eaten falls'); assert.ok(falls <= 1.15 * SUPPLY * eaten, 'and no more than 15 % over'); assert.ok(s.each >= 1 && s.each <= 8);
  }
  for (const bad of [0, -5, NaN, '64', null, Infinity]) assert.deepEqual(supply(bad), { pockets: 1, radius: 1, each: 1 });
});
test('a colony that changes size keeps the same number of meals in its larder', () => {
  const g = newGame(64);                                    // 12 grains = six meals of 2
  assert.equal(rescale(g, 64, 512), g); assert.equal(g.store, 96);          // six meals of 16
  rescale(g, 512, 4096); assert.equal(g.store, 768);
  rescale(g, 4096, 64); assert.equal(g.store, 12);
  g.store = 7; rescale(g, 64, 8); assert.equal(g.store, 4);                 // 3.5 meals of 1, rounded
  for (const bad of [null, undefined, 7, 'game', {}, { status: 'alive' }]) assert.equal(rescale(bad, 64, 512), bad);
});
test('the hand: three handfuls of grain, four rocks, one move of the queen, each back on its own clock', () => {
  assert.deepEqual(newHand(), { grain: 3, rock: 4, queen: 1 });
  assert.deepEqual(HAND, { grain: { max: 3, every: 1500 }, rock: { max: 4, every: 900 }, queen: { max: 1, every: 3000 } });
  const full = newHand(); assert.equal(refill(full, 0), full); assert.deepEqual(full, newHand());       // at frame 0 the hand is full: nothing changes
  const h = { grain: 0, rock: 0, queen: 0 };
  refill(h, 1); refill(h, 899); assert.deepEqual(h, { grain: 0, rock: 0, queen: 0 });
  refill(h, 900); assert.deepEqual(h, { grain: 0, rock: 1, queen: 0 });
  refill(h, 1500); assert.deepEqual(h, { grain: 1, rock: 1, queen: 0 });
  refill(h, 4500); assert.deepEqual(h, { grain: 2, rock: 2, queen: 0 });                             // two clocks at once
  refill(h, 3000); assert.deepEqual(h, { grain: 3, rock: 2, queen: 1 });
  refill(h, 9000); assert.deepEqual(h, { grain: 3, rock: 3, queen: 1 });                             // never past the limit
  const odd = { grain: 'many', rock: -3, queen: NaN }; refill(odd, 9000); assert.deepEqual(odd, { grain: 1, rock: 1, queen: 1 });
  for (const bad of [null, undefined, 7, 'hand']) assert.equal(refill(bad, 1500), bad);
  const kept = { grain: 0, rock: 0, queen: 0 };
  for (const frame of [1500.5, '1500', NaN, null, undefined, Infinity]) { refill(kept, frame); assert.deepEqual(kept, { grain: 0, rock: 0, queen: 0 }); }
  const stuck = Object.freeze({ grain: 0, rock: 0, queen: 0 }); assert.equal(refill(stuck, 1500), stuck); assert.equal(stuck.grain, 0);   // a hand that cannot be written is left as it is
});
test('spending from the hand: one at a time, and never what it does not hold', () => {
  const h = newHand();
  assert.equal(spend(h, 'grain'), true); assert.equal(h.grain, 2);
  assert.equal(spend(h, 'grain'), true); assert.equal(spend(h, 'grain'), true); assert.equal(h.grain, 0);      // exactly one left is spendable
  assert.equal(spend(h, 'grain'), false); assert.equal(h.grain, 0);
  assert.equal(spend(h, 'queen'), true); assert.equal(spend(h, 'queen'), false);
  assert.equal(spend(h, 'gold'), false); assert.equal(spend(h, 'toString'), false); assert.deepEqual(h, { grain: 0, rock: 4, queen: 0 });
  for (const bad of [null, undefined, 7, 'hand']) assert.equal(spend(bad, 'grain'), false);
  const odd = { grain: 0.5 }; assert.equal(spend(odd, 'grain'), false); assert.equal(odd.grain, 0.5);
  const stuck = Object.freeze({ grain: 2 }); assert.equal(spend(stuck, 'grain'), false); assert.equal(stuck.grain, 2);           // it cannot be taken from: nothing is spent
  const toxic = { get grain() { throw new Error('no'); } }; assert.equal(spend(toxic, 'grain'), false);
  const fn = Object.assign(() => {}, { grain: 2 }); assert.equal(spend(fn, 'grain'), true); assert.equal(fn.grain, 1);   // anything that can hold a count is a hand
});
