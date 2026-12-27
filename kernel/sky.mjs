// sky.mjs — DAY, NIGHT AND RAIN. The sky is three numbers a frame: how much daylight (the sky compass works only by day),
// whether it is raining (water falls on the ground line and washes odour out), and how fast a trail fades on the surface
// it was laid on. The length of a day and when it rains are the game's own; the two half-lives are measured.
import { ANATOMY, decayPerFrame } from './params.mjs';
import { uni } from './dice.mjs';
export const DAY = 7200;                       // frames in a day and a night (12 minutes of ant time)
export const LIGHT = 4320, RAMP = 360;         // frames of it that are light, and how long dawn and dusk each take
export const STORM = 500;                      // frames a storm lasts
export const SUBSTRATES = Object.freeze({ plastic: ANATOMY.TRAIL_HALF_LIFE_S, paper: ANATOMY.TRAIL_HALF_LIFE_PAPER_S });
const frame = (t) => (Number.isInteger(t) ? Math.max(0, t) : 0);

/** daylight(t) → 0 at night, 1 by day, a straight ramp over dawn and over dusk. */
export function daylight(t) {
  const f = frame(t) % DAY;
  return Math.max(0, Math.min(1, f / RAMP, (LIGHT - f) / RAMP));
}

/** rain(seed, t) → 0..1, how hard it rains at frame t. Each day has a storm half the time, at an hour the seed picks. */
export function rain(seed, t) {
  const f = frame(t), day = Math.floor(f / DAY);                          // the dice take the seed as the number it is, or as 0
  const dry = Math.floor(uni(seed, day, 0, 51) * 2);                       // 0 or 1: one day in two has no storm
  const start = day * DAY + Math.floor(uni(seed, day, 1, 51) * (DAY - STORM)), into = f - start;
  return (1 - dry) * Math.max(0, Math.min(1, into / 60, (STORM - into) / 60));
}

/** trailDecay(substrate) → the share of a trail lost per frame on 'plastic' (9 min half-life) or 'paper' (3 min). Anything else is plastic. */
export function trailDecay(substrate) {
  return decayPerFrame(substrate === 'paper' ? SUBSTRATES.paper : SUBSTRATES.plastic);
}
