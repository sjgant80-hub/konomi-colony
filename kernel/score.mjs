// score.mjs — THE GAME. The colony eats, the queen lays when there is grain to spare, and the run is won or lost on
// numbers the simulation holds: grain returned, how straight the foragers came home, brood raised. Nothing here is drawn
// and nothing is random.
export const EAT_EVERY = 600, EAT_PER = 32;      // every 600 frames the colony eats one grain per 32 ants (at least one)
export const LAY_EVERY = 300, BROOD_MEALS = 3, RESERVE_MEALS = 2;   // every 300 frames the queen turns three meals into one brood, if two more meals are left over
export const TARGET = 10;                        // brood to raise to win, whatever the size of the colony
export const STARVE_LIMIT = 6, OVERRUN_LIMIT = 900;
const count = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : 0);
const isGame = (g) => !!g && typeof g === 'object' && typeof g.status === 'string' && Number.isFinite(g.store);

/** rations(N) → grains the colony eats at each meal. */
export function rations(N) { return Math.max(1, Math.ceil(count(N) / EAT_PER)); }
/** broodCost(N) → grains one brood costs: BROOD_MEALS meals, so the game is the same game at every size of colony. */
export function broodCost(N) { return BROOD_MEALS * rations(N); }

/** newGame(N) → a colony at the start of a run: a larder of six meals, no brood. */
export function newGame(N) {
  return { status: 'alive', frame: 0, store: 6 * rations(N), brood: 0, delivered: 0, eaten: 0, hungry: 0, raided: 0, overrun: 0, straight: 0, walked: 0 };
}

/** tick(game, N, tally) → the game one frame on. tally: what the ants did this frame { delivered, straight, walked,
 *  raided, foesInNest, ownInNest }. Returns the game (the same object), untouched once the run is over or when it is not a game. */
export function tick(game, N, tally) {
  if (!isGame(game) || game.status !== 'alive') return game;
  const t = tally && typeof tally === 'object' ? tally : {};
  game.frame += 1;
  game.delivered += count(t.delivered); game.store += count(t.delivered);
  game.straight += count(t.straight); game.walked += count(t.walked);
  const taken = Math.min(game.store, count(t.raided));
  game.store -= taken; game.raided += taken;
  if (game.frame % EAT_EVERY === 0) {
    const need = rations(N);
    if (game.store >= need) { game.store -= need; game.eaten += need; game.hungry = 0; } else { game.eaten += game.store; game.store = 0; game.hungry += 1; }
  }
  if (game.frame % LAY_EVERY === 0 && game.store >= broodCost(N) + RESERVE_MEALS * rations(N)) { game.store -= broodCost(N); game.brood += 1; }
  if (game.store === 0 && count(t.foesInNest) > count(t.ownInNest)) game.overrun += 1; else game.overrun = 0;
  if (game.brood >= TARGET) game.status = 'won';
  else if (game.hungry >= STARVE_LIMIT) game.status = 'starved';
  else if (game.overrun >= OVERRUN_LIMIT) game.status = 'overrun';
  return game;
}

/** efficiency(game) → how straight the foragers came home: straight-line distance over distance walked, 0..1. 0 before the first grain. */
export function efficiency(game) {
  if (!isGame(game) || !(game.walked > 0)) return 0;
  return Math.min(1, count(game.straight) / game.walked);
}

/** score(game) → one number: grains returned, plus 25 a brood, plus up to 100 for coming home straight. 0 when it is not a game. */
export function score(game) {
  if (!isGame(game)) return 0;
  return Math.round(count(game.delivered) + 25 * count(game.brood) + 100 * efficiency(game));
}

/** hunger(game) → the share of walking speed a hungry colony has lost: a tenth for each missed meal, at most a half. */
export function hunger(game) {
  if (!isGame(game)) return 0;
  return Math.min(0.5, 0.1 * count(game.hungry));
}

// ---------------------------------------------------------------------------------------------------------------------
// WHAT THE WORLD GIVES AND WHAT THE PLAYER HOLDS. Grain falls somewhere in the tank on a clock, scaled to the colony, so
// every EXPAND level is the same game; the player's own hand is small and comes back slowly, so where it is spent matters.
export const FOOD_EVERY = 1500, SUPPLY = 2;      // every 1,500 frames, twice the grain the colony eats in that time
export const HAND = Object.freeze({ grain: Object.freeze({ max: 3, every: 1500 }), rock: Object.freeze({ max: 4, every: 900 }), queen: Object.freeze({ max: 1, every: 3000 }) });
const isHand = (h) => h instanceof Object;

/** supply(N) → { pockets, radius, each }: the grain that falls every FOOD_EVERY frames, as pockets of that radius (1:
 *  five cells; 2: thirteen) with `each` grains a cell, never more than 8 a cell. A small colony's share fits a small
 *  pocket. A handful from the player is one such pocket. */
export function supply(N) {
  const need = (SUPPLY * rations(N) * FOOD_EVERY) / EAT_EVERY;
  let radius = 2, cells = 13;
  if (need <= 30) { radius = 1; cells = 5; }
  const pockets = Math.max(1, Math.ceil(need / (cells * 8)));
  return { pockets, radius, each: Math.ceil(need / cells / pockets) };
}

/** rescale(game, from, to) → the game after the colony changed size from `from` ants to `to`: the larder holds the same
 *  number of meals as before. The game is returned (the same object); not a game is returned untouched. */
export function rescale(game, from, to) {
  if (!isGame(game)) return game;
  game.store = Math.round((game.store * rations(to)) / rations(from));
  return game;
}

/** newHand() → what the player holds at the start: three handfuls of grain, four rocks, one move of the queen. A handful
 *  comes back on the same clock as the grain that falls, so the hand at best doubles what the world gives. */
export function newHand() { return { grain: HAND.grain.max, rock: HAND.rock.max, queen: HAND.queen.max }; }

/** refill(hand, frame) → the hand at that frame: each thing comes back one at a time, whenever the frame is a multiple
 *  of its clock, never past its limit (so at frame 0, where the hand is full, nothing changes). Returned as given when
 *  it is not a hand or the frame is not a whole number. */
export function refill(hand, frame) {
  if (!isHand(hand)) return hand;
  if (!Number.isInteger(frame)) return hand;
  try {
    for (const k of Object.keys(HAND)) if (frame % HAND[k].every === 0) hand[k] = Math.min(HAND[k].max, count(hand[k]) + 1);
  } catch { /* a hand that cannot be read or written is left as it is */ }
  return hand;
}

/** spend(hand, what) → true, and one fewer in the hand, when the hand holds at least one of it; false otherwise. */
export function spend(hand, what) {
  if (!isHand(hand)) return false;
  if (!Object.keys(HAND).includes(what)) return false;
  try {
    if (count(hand[what]) < 1) return false;
    hand[what] = count(hand[what]) - 1;
    return true;
  } catch { return false; }                       // a hand that cannot be read or written holds nothing
}
