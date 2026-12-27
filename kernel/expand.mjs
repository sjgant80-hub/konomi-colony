// expand.mjs — THE CUBE OF CUBES, COUNTED. One brain is a cube of Kenyon cells. Eight brains are a cube; eight of those
// the next; the colony is the outer cube. EXPAND walks that nesting: 1, 8, 64, 512, 4,096 brains. census() is the
// exact count of what one brain simulates, part by part, so the number on screen is the number of units and connections
// the kernel computes each frame, and nothing is rounded up to sound like a brain.
import { ANATOMY } from './params.mjs';
import { okK } from './mushroom.mjs';
export const LEVELS = Object.freeze([1, 8, 64, 512, 4096]);
const W = ANATOMY.WEDGES, CL = ANATOMY.CLAWS, G = 5 * ANATOMY.GLOM_PER_ODOUR;

/** census(K) → { neurons, synapses, parts } for ONE brain with K Kenyon cells per calyx. parts lists every population
 *  and every connection the kernel computes, with its count. null when K is not a cube of cubes. */
export function census(K) {
  if (!okK(K)) return null;
  const parts = [
    ['compass wedge units (E-PG)', W, 0], ['shift units, left and right (P-EN)', 2 * W, 0], ['global inhibitory unit', 1, 0],
    ['home-vector memory columns', W, 0], ['steering units, left and right (PFL3)', 2 * W, 0],
    ['glomeruli, two antennae', 2 * G, 0], ['Kenyon cells, two calyces', 2 * K, 0], ['APL inhibitory neurons', 2, 0], ['output neurons (MBON)', 4, 0], ['dopamine neurons', 2, 0],
    ['wedge to wedge excitation', 0, W * 7], ['wedge to inhibitory unit and back', 0, 2 * W], ['wedge to shift unit and back', 0, 4 * W], ['sky compass to wedge', 0, W],
    ['wedge and inhibitory unit to memory column', 0, 2 * W], ['memory, feeder copy and wedge to steering unit', 0, 6 * W],
    ['claws: glomerulus to Kenyon cell', 0, 2 * K * CL], ['Kenyon cell to APL and back', 0, 4 * K], ['block inhibition between Kenyon cells', 0, 2 * K * 8],
    ['Kenyon cell to output neuron', 0, 4 * K], ['dopamine onto those synapses (the ones that learn)', 0, 2 * K],
  ].map(([name, neurons, synapses]) => ({ name, neurons, synapses }));
  return { neurons: parts.reduce((a, p) => a + p.neurons, 0), synapses: parts.reduce((a, p) => a + p.synapses, 0), parts };
}

/** totals(level, K) → { brains, neurons, synapses, side } at an EXPAND level 0..4: side is the edge of the cube of brains. null for a bad level or K. */
export function totals(level, K) {
  const c = census(K);
  if (c === null || !Number.isInteger(level) || level < 0 || level >= LEVELS.length) return null;
  return { brains: LEVELS[level], neurons: LEVELS[level] * c.neurons, synapses: LEVELS[level] * c.synapses, side: 1 << level };
}

/** levelOf(N) → the EXPAND level whose colony has N brains, or -1. */
export function levelOf(N) { return LEVELS.indexOf(N); }

/** parent(a) → the brain the cube above folds brain a into (eight siblings share one). -1 for a bad index. */
export function parent(a) { return Number.isInteger(a) && a >= 0 ? a >> 3 : -1; }
