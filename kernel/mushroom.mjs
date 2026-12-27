// mushroom.mjs — SMELL. Antennal-lobe glomeruli feed a large layer of Kenyon cells, each reading seven of them through
// its claws; one inhibitory neuron (APL) holds the layer down so only the best-driven few per cent fire; and two output
// neurons read the survivors. The Kenyon cells sit on a cube lattice: cell k is the point whose x, y, z are the three
// de-interleaved bit-strands of k, so eight consecutive cells are one 2x2x2 block, eight blocks the next, and so on up.
// Inhibition is local in that lattice (a cell is held back by its own block) and then global (one threshold for all).
//   Facts in, numbers out. Total: a bad input writes nothing and returns 0.
import { ANATOMY, MODEL } from './params.mjs';
import { uni } from './dice.mjs';
export const CLAWS = ANATOMY.CLAWS, PER_ODOUR = ANATOMY.GLOM_PER_ODOUR, ODOURS = 5, LINES = MODEL.LINES;
export const LADEN = ODOURS * PER_ODOUR, UNLADEN = LADEN + 1;
export const SLOTS = ODOURS * PER_ODOUR + 2 * MODEL.STATE_SLOTS;
// which input line each claw slot is: one slot per odour glomerulus, then STATE_SLOTS for laden, then STATE_SLOTS for unladen
const SLOT_LINE = [...Array(LADEN).keys(), ...Array(MODEL.STATE_SLOTS).fill(LADEN), ...Array(MODEL.STATE_SLOTS).fill(UNLADEN)];
const F32 = (x, n) => x instanceof Float32Array && x.length >= n;
/** okK(K) → K is a cube of cubes this layer can be: 8, 64, 512 or 4096 cells. */
export function okK(K) { return K === 8 || K === 64 || K === 512 || K === 4096; }

/** glomeruli(out, odours, laden) → the 32 inputs to one calyx. Each of five odours drives six glomeruli, the first
 *  half-firing at ODOUR_K0 and each next one needing ODOUR_KSTEP times more; an odour below ODOUR_MIN is not smelled at
 *  all; the last two lines say laden / unladen. Returns how many odours were smelled. */
export function glomeruli(out, odours, laden) {
  if (!F32(out, LINES) || !F32(odours, ODOURS)) return 0;
  let smelled = 0;
  for (let o = 0; o !== ODOURS; o++) {
    const c = odours[o] >= MODEL.ODOUR_MIN ? odours[o] : 0;
    let half = MODEL.ODOUR_K0;
    if (c > 0) smelled += 1;
    for (let q = 0; q !== PER_ODOUR; q++) { out[o * PER_ODOUR + q] = c / (c + half); half *= MODEL.ODOUR_KSTEP; }
  }
  out[LADEN] = laden === true ? 1 : 0;
  out[UNLADEN] = laden === true ? 0 : 1;
  return smelled;
}

/** clawTable(K, key) → for each of K Kenyon cells, the seven input lines its claws read, drawn from the genome's dice.
 *  Each odour glomerulus fills one slot and each state line STATE_SLOTS slots, so a claw lands on a state line as often
 *  as on three glomeruli. null when K is not a cube of cubes. */
export function clawTable(K, key) {
  if (!okK(K)) return null;
  const t = new Uint8Array(K * CLAWS);
  for (let k = 0; k !== K; k++) for (let c = 0; c !== CLAWS; c++) {
    t[k * CLAWS + c] = SLOT_LINE[Math.floor(uni(key, k, c, 11) * SLOTS)];
  }
  return t;
}

/** kenyon(act, g, claws, K) → act = the K Kenyon-cell rates for inputs g; returns how many fire. Each cell sums the odour
 *  glomeruli its claws read, and each claw it has on the state line that is on (laden or unladen) multiplies that sum by
 *  1 + STATE_GAIN: the state decides WHICH cells an odour drives hardest, and no cell fires in clean air. Then the cell
 *  loses APL_LOCAL of its block's mean drive; then one threshold T is found for the whole layer so that the mean rate
 *  equals T / APL_G (feedback inhibition at its fixed point, APL_ITERS rounds). The rule has no fixed threshold, so the
 *  share of cells that fire does not change with how strong the odour is. */
export function kenyon(act, g, claws, K) {
  if (!okK(K) || !F32(act, K) || !F32(g, LINES) || !(claws instanceof Uint8Array) || claws.length < K * CLAWS) return 0;
  for (let k = 0; k !== K; k++) {
    let d = 0, state = 0;
    for (let c = 0; c !== CLAWS; c++) { const line = claws[k * CLAWS + c]; if (line < LADEN) d += g[line]; else state += g[line]; }
    act[k] = d * (1 + MODEL.STATE_GAIN * state);
  }
  for (let b = 0; b !== K; b += 8) {
    let m = 0;
    for (let k = b; k !== b + 8; k++) m += act[k];
    m = (MODEL.APL_LOCAL * m) / 8;
    for (let k = b; k !== b + 8; k++) act[k] -= m;
  }
  let T = 0;
  for (let it = 0; it !== MODEL.APL_ITERS; it++) {
    let sum = 0, n = 0;
    for (let k = 0; k !== K; k++) { const over = Math.sign(Math.max(0, act[k] - T)); sum += over * act[k]; n += over; }   // over: 1 for a cell above the threshold, else 0
    T = sum / (n + K / MODEL.APL_G);
  }
  let active = 0;
  for (let k = 0; k !== K; k++) {
    const a = act[k] - T;
    if (a > 0) { act[k] = a; active += 1; } else act[k] = 0;
  }
  return active;
}

/** readout(act, w, K) → the learned value of what one antenna smells: (approach output) - (avoid output). w holds the K
 *  approach weights then the K avoid weights. Divided by the number of cells expected to fire, so K does not scale it. */
export function readout(act, w, K) {
  if (!okK(K) || !F32(act, K) || !F32(w, 2 * K)) return 0;
  let v = 0;
  for (let k = 0; k !== K; k++) v += (w[k] - w[K + k]) * act[k];
  return v / (MODEL.KC_EXPECT * K);
}

/** lattice(k) → [x, y, z] of Kenyon cell k on the cube: the three interleaved bit-strands of k. [-1, -1, -1] for a k that is not a cell. */
export function lattice(k) {
  if (!Number.isInteger(k) || k < 0 || k >= 4096) return [-1, -1, -1];
  let x = 0, y = 0, z = 0;
  for (let b = 0; b !== 4; b++) { x |= ((k >> (3 * b)) & 1) << b; y |= ((k >> (3 * b + 1)) & 1) << b; z |= ((k >> (3 * b + 2)) & 1) << b; }
  return [x, y, z];
}
