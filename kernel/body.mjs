// body.mjs — THE BODY. What an ant does with no brain involved: where its antennae are, how far a step carries it, how
// much marker it lays, how it turns free of a rock, and the ordinary rule the SCRIPTED control steers by. Every number
// in, every number out; nothing here knows about a tank or a colony.
import { MODEL } from './params.mjs';
// every argument of every function here is a number; given anything else the answer is NaN, never a throw
const numbers = (...xs) => xs.every((x) => typeof x === 'number');

/** wrap(th) → a heading back inside (-pi, pi] after one frame's turn (a frame never turns it by more than a quarter turn). */
export function wrap(th) {
  if (!numbers(th)) return NaN;
  if (th > Math.PI) return th - 2 * Math.PI;
  if (th < -Math.PI) return th + 2 * Math.PI;
  return th;
}

/** limit(turn) → the turn the body can make: no more than OMEGA_MAX either way. */
export function limit(turn) {
  if (!numbers(turn)) return NaN;
  return Math.min(MODEL.OMEGA_MAX, Math.max(-MODEL.OMEGA_MAX, turn));
}

/** tip(x, y, th, side, W, H) → the cell under one antenna's tip: side +1 is the antenna a positive turn swings toward,
 *  -1 the other. The tip never leaves the grid. */
export function tip(x, y, th, side, W, H) {
  if (!numbers(x, y, th, side, W, H)) return NaN;
  const tx = Math.min(W - 1, Math.max(0, Math.floor(x + MODEL.ANT_A * Math.cos(th + side * MODEL.ANT_ALPHA))));
  const ty = Math.min(H - 1, Math.max(0, Math.floor(y + MODEL.ANT_A * Math.sin(th + side * MODEL.ANT_ALPHA))));
  return ty * W + tx;
}

/** cell(x, y, W) → the cell a point is in. */
export function cell(x, y, W) {
  if (!numbers(x, y, W)) return NaN;
  return Math.floor(y) * W + Math.floor(x);
}

/** script(wantP, wantM, noise) → THE ORDINARY RULE: turn toward the antenna that smells more of what the ant is looking
 *  for, by SCR_G times the difference over the sum; when neither smells enough (the sum is at most SCR_EPS) only wander.
 *  noise: the frame's random draw, already scaled by the colony's wander trait. */
export function script(wantP, wantM, noise) {
  if (!numbers(wantP, wantM, noise)) return NaN;
  const sum = wantP + wantM, wander = MODEL.SCR_WANDER * noise;
  if (sum > MODEL.SCR_EPS) return (MODEL.SCR_G * (wantP - wantM)) / sum + wander;
  return wander;
}

/** deposit(age, trait) → marker laid this frame: DEP times the colony's deposit trait, less the longer since the ant's
 *  last stop (halved after DEP_TAU frames), in whole 1024ths so that a sum of deposits is the same number anywhere. */
export function deposit(age, trait) {
  if (!numbers(age, trait)) return NaN;
  return Math.round((MODEL.DEP_UNIT * MODEL.DEP * trait) / (1 + age / MODEL.DEP_TAU)) / MODEL.DEP_UNIT;
}

/** stride(trait, slow, water) → cells an ant would walk this frame in open air: V0 times the colony's speed trait, less
 *  what hunger takes (slow, 0..0.9) and what standing water takes (0.7 of it when the cell is full). */
export function stride(trait, slow, water) {
  if (!numbers(trait, slow, water)) return NaN;
  return MODEL.V0 * trait * (1 - slow) * (1 - 0.7 * Math.min(1, water));
}

/** drag(step, soil) → that step when the cell ahead holds soil: packed soil takes DRAG of it. */
export function drag(step, soil) {
  if (!numbers(step, soil)) return NaN;
  return step * (1 - MODEL.DRAG * Math.min(1, soil));
}

/** free(draw) → the turn of an ant stopped by rock: as fast as it can, one way; which way is the sign of a draw it holds for 32 frames. */
export function free(draw) {
  if (!numbers(draw)) return NaN;
  if (draw > 0) return MODEL.OMEGA_MAX;
  return -MODEL.OMEGA_MAX;
}
