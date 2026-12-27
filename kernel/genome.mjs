// genome.mjs — YOUR DATA BECOMES THE COLONY. Any bytes at all: a text file, a spreadsheet, a photograph, a typed word.
//   weights   Kenyon-cell output weight k starts at W0 moved by byte (k x 131) of the file: the bytes ARE the weights
//   ring      each of the compass's 256 recurrent weights is moved up to 3 % by byte (i x 7)
//   wiring    which seven inputs each Kenyon cell's claws read is drawn with dice keyed by the file's SHA-256
//   traits    walking speed, how much marker is laid, how much it wanders, how fast it digs, and its colour
//   signature twelve six-dot cells of the SHA-256: the colony's name, readable at a glance
// No bytes at all is a colony too: every weight at rest, the ring exactly symmetric. Total: never throws.
import { sha256, hex } from '../vendor/house-standard/sha256.mjs';
import { MODEL } from './params.mjs';
import { clawTable, okK } from './mushroom.mjs';
import { ringWeights, N } from './ring.mjs';
const bytesOf = (x) => (x instanceof Uint8Array ? x : new Uint8Array(0));
const signed = (b) => (b - 127.5) / 127.5;

/** genomeOf(bytes) → { digest, key, traits, signature, length }: what the file is, before it is wired into brains. */
export function genomeOf(bytes) {
  const b = bytesOf(bytes), d = sha256(b);
  const key = ((d[0] << 24) | (d[1] << 16) | (d[2] << 8) | d[3]) >>> 0;
  const signature = [];
  for (let i = 0; i !== 12; i++) { let v = 0; for (let j = 0; j !== 6; j++) { const bit = i * 6 + j; v = (v << 1) | ((d[bit >> 3] >> (7 - (bit & 7))) & 1); } signature.push(v); }
  return {
    digest: hex(d), key, length: b.length, signature,
    traits: { hue: Math.round((d[4] / 255) * 360), speed: 0.9 + (0.2 * d[5]) / 255, deposit: 0.8 + (0.4 * d[6]) / 255, wander: 0.85 + (0.3 * d[7]) / 255, dig: 0.8 + (0.4 * d[8]) / 255 },
  };
}

/** wiring(bytes, K) → { claws, ringW, w }: the brain every ant of this colony starts with. w is one ant's 2K output
 *  weights. null when K is not a cube of cubes. */
export function wiring(bytes, K) {
  if (!okK(K)) return null;
  const b = bytesOf(bytes), g = genomeOf(b), w = new Float32Array(2 * K), jitter = new Float32Array(N * N);
  if (b.length > 0) {
    for (let k = 0; k !== 2 * K; k++) w[k] = MODEL.W0 * (1 + MODEL.W_JITTER * signed(b[(k * 131) % b.length]));
    for (let i = 0; i !== N * N; i++) jitter[i] = signed(b[(i * 7) % b.length]);
  } else w.fill(MODEL.W0);
  return { claws: clawTable(K, g.key), ringW: ringWeights(jitter), w };
}

/** scramble(K, key) → { claws, ringW, w } with every weight drawn at random: the RANDOM control. The ring keeps its
 *  mean weight but loses its shape; the output weights are spread over their whole range. null for a bad K. */
export function scramble(K, key, draw) {
  if (!okK(K) || typeof draw !== 'function') return null;
  const base = ringWeights(null); let mean = 0;
  for (let i = 0; i !== N * N; i++) mean += base[i];
  mean /= N * N;
  const ringW = new Float32Array(N * N), w = new Float32Array(2 * K);
  for (let i = 0; i !== N * N; i++) ringW[i] = 2 * mean * draw(key, i, 0, 21);
  for (let k = 0; k !== 2 * K; k++) w[k] = MODEL.W_MIN + (2 * MODEL.W0 - MODEL.W_MIN) * draw(key, k, 0, 22);
  return { claws: clawTable(K, key), ringW, w };
}
