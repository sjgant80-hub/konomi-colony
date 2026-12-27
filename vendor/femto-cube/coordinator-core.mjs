// coordinator-core.mjs — CUT, not written: entropy, baseline, observe, threshold taken by name out of vendor/femto-cube/coordinator.mjs (pinned in SOURCE.json).
// Regenerate with node scripts/vendor.mjs; test/vendor.test.mjs fails if this file is anything else.
function entropy(p) {
  if (!Array.isArray(p) || p.length < 2 || !p.every((x) => typeof x === 'number' && x >= 0 && x <= 1)) return NaN;
  return -p.reduce((a, x) => a + (x > 0 ? x * Math.log(x) : 0), 0) / Math.log(p.length);
}
function baseline(prior) {
  const p = prior && typeof prior === 'object' ? prior : {};
  const ok = [p.mean, p.sd, p.n].every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0);
  return ok ? { n: p.n, mean: p.mean, v: p.sd * p.sd } : { n: 0, mean: 0, v: 0 };
}
function observe(s, h, W) {
  if (!Number.isFinite(h)) return s;
  const n = Math.min(s.n + 1, W), d = h - s.mean, mean = s.mean + d / n;
  return { n, mean, v: s.v + (d * (h - mean) - s.v) / n };
}
const threshold = (s, k) => s.mean + k * Math.sqrt(Math.max(s.v, 0));
export { entropy, baseline, observe, threshold };
