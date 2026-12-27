// homevec.mjs — THE WAY HOME. Sixteen memory columns hold the home vector as a sinusoid: its phase is the direction home,
// its height above the 0.5 rest level is the distance. Every frame each column gains 1 - (its own wedge / the ring's mean),
// times the distance the ant just walked, so walking one way raises the columns that point back; dividing by the mean
// keeps the vector's length the same whether the bump is tall (the sky leaning on it) or short. Steering reads it the
// way PFL3 does: two populations each see the bump a quarter turn to one side, add the memory, threshold, and the
// difference between them is the turn. No x, no y: the only inputs are the ring and the odometer.
// THE WAY BACK TO FOOD is the same circuit with a second set of columns: at the moment of grasp the memory is copied (the
// feeder vector), and an unladen ant steers by memory minus that copy, which points from where it is to where the food was.
// That a desert ant reloads a learned feeder vector at the nest is measured; how the insect stores it is not known, and
// the copy is this model's choice.
import { MODEL } from './params.mjs';
import { N } from './ring.mjs';
const F32 = (x, n) => x instanceof Float32Array && x.length >= n;
const num = (x) => typeof x === 'number' && Number.isFinite(x);
export const REST = 0.5;
export const SILENT = 2 ** -10; // a ring whose total activity is below this carries no bump (a power of two: exact in f32)

/** accumulate(h, e, total, walked) → the 16 memory columns after the ant walks `walked` cells with ring e (total = its sum).
 *  A silent ring (no bump) adds nothing: there is no heading to integrate. Returns true when it wrote. */
export function accumulate(h, e, total, walked) {
  if (!F32(h, N) || !F32(e, N) || !num(total) || !num(walked)) return false;
  if (total < SILENT) return false;
  const mean = total / N;
  for (let i = 0; i !== N; i++) h[i] = Math.min(1, Math.max(0, h[i] + MODEL.KAPPA * walked * (1 - e[i] / mean)));
  return true;
}

/** steer(e, h, goal) → the turn the vector asks for, in radians per frame before the body's limit: positive turns to
 *  higher wedges. goal: the feeder vector's 16 columns to steer back to food, or null to steer home. 0 when unreadable. */
export function steer(e, h, goal) {
  if (!F32(e, N) || !F32(h, N)) return 0;
  const g = F32(goal, N) ? goal : null;
  let right = 0, left = 0;
  for (let i = 0; i !== N; i++) {
    const m = MODEL.PFL_GH * (h[i] - (g ? g[i] : REST)) - MODEL.PFL_THR;
    right += Math.max(0, e[(i + N - MODEL.PFL_SHIFT) % N] + m);
    left += Math.max(0, e[(i + MODEL.PFL_SHIFT) % N] + m);
  }
  return MODEL.PFL_GS * (right - left);
}

/** gap(h, goal) → how far the memory is from the feeder vector: the largest difference between a column and its copy.
 *  Near zero means the ant is where the food was. Infinity when unreadable. */
export function gap(h, goal) {
  if (!F32(h, N) || !F32(goal, N)) return Infinity;
  let m = 0;
  for (let i = 0; i !== N; i++) m = Math.max(m, Math.abs(h[i] - goal[i]));
  return m;
}

/** reset(h) → the columns back at rest: the ant is in the nest. Returns true when it wrote. */
export function reset(h) {
  if (!F32(h, N)) return false;
  for (let i = 0; i !== N; i++) h[i] = REST;
  return true;
}

/** decode(h, harmonic) → [dx, dy], the home vector in cells as the experimenter reads it off the columns. harmonic: harmonicOf
 *  the resting bump (measured from the ring itself, once). [NaN, NaN] when unreadable. */
export function decode(h, harmonic) {
  if (!F32(h, N) || !num(harmonic) || harmonic <= 0) return [NaN, NaN];
  let c = 0, s = 0;
  for (let i = 0; i !== N; i++) { c += (h[i] - REST) * Math.cos((2 * Math.PI * i) / N); s += (h[i] - REST) * Math.sin((2 * Math.PI * i) / N); }
  const k = (N / 2) * MODEL.KAPPA * harmonic;
  return [c / k, s / k];
}

/** harmonicOf(e) → the first Fourier amplitude of a bump, as a share of its mean (what decode needs). 0 when there is no bump. */
export function harmonicOf(e) {
  if (!F32(e, N)) return 0;
  let c = 0, s = 0, total = 0;
  for (let i = 0; i !== N; i++) { c += e[i] * Math.cos((2 * Math.PI * i) / N); s += e[i] * Math.sin((2 * Math.PI * i) / N); total += e[i]; }
  if (total < SILENT) return 0;
  return (Math.hypot(c, s) * 2) / total;
}
