// score.mjs — THE GAME. The colony eats, the queen lays when there is grain to spare, and the run is won or lost on
// numbers the simulation holds: grain returned, how straight the foragers came home, brood raised. Nothing here is drawn
// and nothing is random.
export const EAT_EVERY = 600, EAT_PER = 32;      // every 600 frames the colony eats one grain per 32 ants (at least one)
export const LAY_EVERY = 300, BROOD_COST = 6;    // every 300 frames the queen turns 6 grains into one brood, if the larder allows
export const STARVE_LIMIT = 6, OVERRUN_LIMIT = 900;
const count = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : 0);
const isGame = (g) => !!g && typeof g === 'object' && typeof g.status === 'string' && Number.isFinite(g.store);

/** rations(N) → grains the colony eats at each meal. */
export function rations(N) { return Math.max(1, Math.ceil(count(N) / EAT_PER)); }
/** target(N) → brood to raise to win: one and a half times the square root of the colony, at least three. */
export function target(N) { return Math.max(3, Math.round(1.5 * Math.sqrt(count(N)))); }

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
  if (game.frame % LAY_EVERY === 0 && game.store >= BROOD_COST + rations(N)) { game.store -= BROOD_COST; game.brood += 1; }
  if (game.store === 0 && count(t.foesInNest) > count(t.ownInNest)) game.overrun += 1; else game.overrun = 0;
  if (game.brood >= target(N)) game.status = 'won';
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
