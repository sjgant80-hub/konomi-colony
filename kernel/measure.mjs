// measure.mjs — WHAT IS MEASURED, AND HOW. Every number the proof reports is computed here from what the kernels did:
// nothing is read off a screen. Lengths come in cells and leave in body lengths.
import { MODEL } from './params.mjs';
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const list = (x) => (Array.isArray(x) ? x : []);

/** stats(values) → { n, mean, sd, min, max } of the finite numbers in a list. n is 0 and the rest NaN when there are none. */
export function stats(values) {
  const v = list(values).filter(num);
  if (v.length === 0) return { n: 0, mean: NaN, sd: NaN, min: NaN, max: NaN };
  const mean = v.reduce((a, x) => a + x, 0) / v.length;
  const sd = v.length > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - mean) * (x - mean), 0) / (v.length - 1)) : 0;
  return { n: v.length, mean, sd, min: v.reduce((a, x) => Math.min(a, x), Infinity), max: v.reduce((a, x) => Math.max(a, x), -Infinity) };   // one at a time: a list can be longer than a call can take
}

/** homeError(events) → { n, errBL, distBL, nullBL, ratio }: over every grasp, the mean distance between the home vector
 *  the ant held and the true one (errBL), the mean true distance (distBL), and what an ant with no vector at all would
 *  score, which is that distance (nullBL). ratio = errBL / nullBL: 0 is perfect, 1 is no better than having no vector. */
export function homeError(events) {
  const e = list(events).filter((x) => x && num(x.err) && num(x.dist));
  if (e.length === 0) return { n: 0, errBL: NaN, distBL: NaN, nullBL: NaN, ratio: NaN };
  const err = e.reduce((a, x) => a + x.err, 0) / e.length / MODEL.BL, dist = e.reduce((a, x) => a + x.dist, 0) / e.length / MODEL.BL;
  return { n: e.length, errBL: err, distBL: dist, nullBL: dist, ratio: dist > 0 ? err / dist : NaN };
}

/** perThousand(count, frames) → a count as a rate per thousand frames. NaN without frames. */
export function perThousand(count, frames) {
  if (!num(count) || !num(frames) || frames <= 0) return NaN;
  return (1000 * count) / frames;
}

/** percent(part, whole) → part as a percentage of whole. NaN when there is no whole. */
export function percent(part, whole) {
  if (!num(part) || !num(whole) || whole <= 0) return NaN;
  return (100 * part) / whole;
}

/** choiceIndex(a, b) → (a - b) / (a + b): +1 every ant chose A, -1 every ant chose B, 0 no preference. NaN when no ant chose. */
export function choiceIndex(a, b) {
  if (!num(a) || !num(b) || a < 0 || b < 0 || a + b === 0) return NaN;
  return (a - b) / (a + b);
}

/** trailLength(world, to, tau) → the length, in cells, of the shortest path of marked cells (trail marker at least tau)
 *  from the nest (any cell within one cell of its edge) to within 3 cells of a point, or -1 when no such path exists.
 *  4-connected. Each thing it needs is checked on its own line, so no check can hide behind another. */
export function trailLength(world, to, tau) {
  const w = world;
  if (!w) return -1;
  if (!(w.f instanceof Float32Array)) return -1;
  if (!Number.isInteger(w.W)) return -1;
  if (!Number.isInteger(w.H)) return -1;
  if (w.f.length < w.W * w.H) return -1;
  if (!Array.isArray(w.nest)) return -1;
  if (!w.nest[0]) return -1;
  if (!to) return -1;
  if (!num(tau)) return -1;
  let tx, ty;
  try { tx = to.x; ty = to.y; } catch { return -1; }                     // a point that cannot even be asked where it is
  const { W, H } = w, nest = w.nest[0], reach = nest.r + 1, dist = new Int32Array(W * H).fill(-1), queue = [];
  for (let y = Math.max(1, Math.ceil(nest.y - reach)); y <= Math.min(H - 2, Math.floor(nest.y + reach)); y++) for (let x = Math.max(1, Math.ceil(nest.x - reach)); x <= Math.min(W - 2, Math.floor(nest.x + reach)); x++) {
    if ((x - nest.x) * (x - nest.x) + (y - nest.y) * (y - nest.y) <= reach * reach) { dist[y * W + x] = 0; queue.push(y * W + x); }
  }
  for (let q = 0; q !== queue.length; q++) {
    const i = queue[q], x = i % W, y = (i - x) / W;
    if ((x - tx) * (x - tx) + (y - ty) * (y - ty) <= 9) return dist[i];
    for (const j of [i - 1, i + 1, i - W, i + W]) if (dist[j] === -1 && w.f[j] >= tau) { dist[j] = dist[i] + 1; queue.push(j); }
  }
  return -1;
}

/** isTrail(length, straight) → a marked path counts as a trail when it is no more than 1.5 times the straight distance:
 *  a smear of marker that happens to connect is not one. No path (a negative length) and no distance are never a trail. */
export function isTrail(length, straight) {
  if (!num(length)) return false;
  if (!num(straight)) return false;
  if (length < 0) return false;
  if (straight <= 0) return false;
  return length <= 1.5 * straight;
}
