// ring.mjs — THE COMPASS. A ring attractor: sixteen wedge units (E-PG), each exciting its near neighbours, one global
// inhibitory unit holding the total down, so a single bump of activity lives on the ring and stays where it is. Two shift
// populations (P-EN, left and right) each copy the bump one wedge over; a turn drives one harder than the other by PEN_G
// per radian, and the bump walks round the ring exactly as far as the ant turned. The sky compass leans on it by day.
// The bump is the ant's heading. Nothing else in the brain knows which way the ant faces.
//   Facts in, numbers out: no canvas, no clock, no dice. Total: a bad input leaves the ring as it was.
import { ANATOMY, MODEL } from './params.mjs';
export const N = ANATOMY.WEDGES;
export const FAINT = 2 ** -20;   // a population vector shorter than this is no bump (a power of two, so the bound is exact in f32)
const F32 = (x, n) => x instanceof Float32Array && x.length >= n;
const num = (x) => typeof x === 'number' && Number.isFinite(x);

/** ringWeights(jitter) → the 16x16 excitatory weights between wedges (row i reads column j), the P-EN share at one wedge's
 *  distance left out because it runs through the shift populations. jitter: 256 numbers in [-1, 1] from the genome, each
 *  moving its weight by at most 3 %; without it the ring is exactly symmetric. */
export function ringWeights(jitter) {
  const W = new Float32Array(N * N), j = F32(jitter, N * N) ? jitter : null;
  for (let i = 0; i !== N; i++) for (let c = 0; c !== N; c++) {
    const d = Math.min(Math.abs(i - c), N - Math.abs(i - c));          // how many wedges apart, the short way round
    if (d > MODEL.RING_R) continue;
    let w = MODEL.RING_C * Math.exp(-(d * d) / (2 * MODEL.RING_S * MODEL.RING_S));
    if (d === 1) w -= MODEL.PEN_W;
    W[i * N + c] = w * (1 + (j ? 0.03 * j[i * N + c] : 0));
  }
  return W;
}

/** ringStep(e, out, W, turn, sky) → out = the ring one frame on. e, out: 16 wedge rates. W: ringWeights(). turn: the copy
 *  of the turn the ant just made, in radians (positive = the bump moves to higher wedges). sky: 16 inputs from the sky
 *  compass, or null at night. Returns the total activity (the global inhibitory unit's input), 0 when it refused. */
export function ringStep(e, out, W, turn, sky) {
  if (!F32(e, N) || !F32(out, N) || !F32(W, N * N) || !num(turn)) return 0;
  const s = F32(sky, N) ? sky : null;
  let total = 0;
  for (let i = 0; i !== N; i++) total += e[i];
  const right = Math.max(0, 1 + MODEL.PEN_G * turn), left = Math.max(0, 1 - MODEL.PEN_G * turn);
  for (let i = 0; i !== N; i++) {
    let u = MODEL.RING_B - MODEL.RING_GI * total;
    for (let c = 0; c !== N; c++) u += W[i * N + c] * e[c];
    u += MODEL.PEN_W * (right * e[(i + N - 1) % N] + left * e[(i + 1) % N]);
    if (s) u += s[i];
    out[i] = e[i] + MODEL.RING_TAU * (Math.min(1, Math.max(0, u)) - e[i]);
  }
  return total;
}

/** skyInput(out, heading, daylight) → the sky compass's push on each wedge: a half-cosine centred on the heading it reads,
 *  scaled by daylight (0 at night). Returns true when it wrote. */
export function skyInput(out, heading, daylight) {
  if (!F32(out, N) || !num(heading) || !num(daylight)) return false;
  const g = MODEL.SKY_G * Math.min(1, Math.max(0, daylight));
  for (let i = 0; i !== N; i++) out[i] = g * Math.max(0, Math.cos(heading - (2 * Math.PI * i) / N));
  return true;
}

/** bumpAngle(e) → where the bump is, in radians (-pi, pi]: the experimenter's readout, never an input to the ant. NaN when there is no bump to read. */
export function bumpAngle(e) {
  if (!F32(e, N)) return NaN;
  let c = 0, s = 0;
  for (let i = 0; i !== N; i++) { c += e[i] * Math.cos((2 * Math.PI * i) / N); s += e[i] * Math.sin((2 * Math.PI * i) / N); }
  if (Math.hypot(c, s) < FAINT) return NaN;
  return Math.atan2(s, c);
}

/** seedBump(e, heading) → a settled bump at a heading (what an ant leaves the nest with). Returns true when it wrote. */
export function seedBump(e, heading, W) {
  if (!F32(e, N) || !num(heading) || !F32(W, N * N)) return false;
  const a = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i !== N; i++) a[i] = 0.2 + 0.2 * Math.cos(heading - (2 * Math.PI * i) / N);
  for (let t = 0; t !== 60; t++) { ringStep(a, b, W, 0, null); a.set(b); }
  e.set(a.subarray(0, N));
  return true;
}
