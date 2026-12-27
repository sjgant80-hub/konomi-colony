// learn.mjs — LEARNING. Dopamine arriving while a Kenyon cell's recent activity is still traced DEPRESSES that cell's
// synapse onto an output neuron: reward depresses the synapses onto the avoid output, so the odour is approached;
// punishment depresses the synapses onto the approach output, so it is avoided. Nothing is ever strengthened by
// dopamine; a synapse only drifts back to rest, slowly. The trace is what lets a reward reach the odours on the way to it.
// EXTINCTION is the same rule: an odour that promises food and brings none sends a share of the promise to the
// punishment dopamine (the output neurons feed back onto the dopamine neurons), which depresses the approach synapses
// until the promise is gone. So an odour that is always there and rarely pays ends up meaning nothing.
import { MODEL } from './params.mjs';
import { okK } from './mushroom.mjs';
const F32 = (x, n) => x instanceof Float32Array && x.length >= n;
const dose = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : 0);

/** trace(el, left, right, K) → the eligibility trace one frame on: it fades by EL_DECAY and gains the mean of the two
 *  antennae's Kenyon rates. Returns true when it wrote. */
export function trace(el, left, right, K) {
  if (!okK(K) || !F32(el, K) || !F32(left, K) || !F32(right, K)) return false;
  for (let k = 0; k !== K; k++) el[k] = MODEL.EL_DECAY * el[k] + 0.5 * (left[k] + right[k]);
  return true;
}

/** learn(w, el, K, reward, punish) → the 2K output weights after this frame's dopamine. reward depresses the avoid half
 *  (w[K..2K)), punish the approach half (w[0..K)), each by ETA x dose x trace, at most DEPRESS_MAX of the synapse in one frame and never below W_MIN. Returns how many
 *  synapses dopamine changed: 0 on a frame with no dopamine, which is nearly every frame. */
export function learn(w, el, K, reward, punish) {
  if (!okK(K) || !F32(w, 2 * K) || !F32(el, K)) return 0;
  const r = dose(reward), p = dose(punish);
  let changed = 0;
  if (r > 0) for (let k = 0; k !== K; k++) if (el[k] > 0) { w[K + k] = Math.max(MODEL.W_MIN, w[K + k] * (1 - Math.min(MODEL.DEPRESS_MAX, MODEL.ETA * r * el[k]))); changed += 1; }
  if (p > 0) for (let k = 0; k !== K; k++) if (el[k] > 0) { w[k] = Math.max(MODEL.W_MIN, w[k] * (1 - Math.min(MODEL.DEPRESS_MAX, MODEL.ETA * p * el[k]))); changed += 1; }
  return changed;
}

/** recover(w, K) → every output weight moves RECOVER of the way back to W0: forgetting. Returns true when it wrote. */
export function recover(w, K) {
  if (!okK(K) || !F32(w, 2 * K)) return false;
  for (let k = 0; k !== 2 * K; k++) w[k] += MODEL.RECOVER * (MODEL.W0 - w[k]);
  return true;
}
