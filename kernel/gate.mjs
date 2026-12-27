// gate.mjs — THE COORDINATOR. Not insect anatomy: this is the estate's cube coordinator (femto-cube), the reading of
// Gary W. Floyd's Guided Entropy Principle that entropy is the measurement AND the control signal. The measurement is
// the entropy of the mushroom body's left-or-right verdict. The baseline is the ant's OWN last CO_W verdicts. When a
// verdict is less sure than that baseline plus CO_K spreads, the decision is handed on: the ant searches (turns more at
// random) instead of trusting a smell it cannot read. No threshold is fixed: an ant that has never smelled anything
// treats "no idea" as normal and walks straight; an ant that was on a trail and lost it searches.
//   entropy, baseline, observe and threshold are femto-cube's own code (vendor/femto-cube/coordinator-core.mjs).
import { entropy, baseline, observe, threshold } from '../vendor/femto-cube/coordinator-core.mjs';
import { MODEL } from './params.mjs';
const F32 = (x, n) => x instanceof Float32Array && x.length >= n;
const num = (x) => typeof x === 'number' && Number.isFinite(x);

/** prior(s) → writes the starting baseline (n, mean, variance) into s[0..3). Returns true when it wrote. */
export function prior(s) {
  if (!F32(s, 3)) return false;
  const b = baseline({ mean: MODEL.CO_PRIOR_MEAN, sd: MODEL.CO_PRIOR_SD, n: MODEL.CO_PRIOR_N });
  s[0] = b.n; s[1] = b.mean; s[2] = b.v;
  return true;
}

/** verdictEntropy(left, right) → the entropy, 0..1, of choosing a side by the two antennae's learned values: 1 when they
 *  are equal (no idea), near 0 when one clearly wins. NaN when a value is not a number. */
export function verdictEntropy(left, right) {
  if (!num(left) || !num(right)) return NaN;
  const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, (right - left) / MODEL.CO_TEMP))));
  return entropy([p, 1 - p]);
}

/** decide(s, left, right) → 1 when this verdict is handed on (search), 0 when the smell is trusted; folds the verdict's
 *  entropy into the baseline s afterwards. An unreadable verdict is always handed on and changes no baseline. */
export function decide(s, left, right) {
  if (!F32(s, 3)) return 1;
  const h = verdictEntropy(left, right), state = { n: s[0], mean: s[1], v: s[2] };
  const route = !(h <= threshold(state, MODEL.CO_K));
  const next = observe(state, h, MODEL.CO_W);
  s[0] = next.n; s[1] = next.mean; s[2] = next.v;
  return route ? 1 : 0;
}
