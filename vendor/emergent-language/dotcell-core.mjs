// dotcell-core.mjs — CUT, not written: bits, dotRows, popcount, renderText taken by name out of vendor/emergent-language/dotcell.mjs (pinned in SOURCE.json).
// Regenerate with node scripts/vendor.mjs; test/vendor.test.mjs fails if this file is anything else.
function bits(value) {
  const out = [];
  for (let r = 0; r < 6; r++) out.push((value >> (5 - r)) & 1);
  return out;
}
function dotRows(value) {
  const b = bits(value);
  return [[!!b[0], !!b[1]], [!!b[2], !!b[3]], [!!b[4], !!b[5]]];
}
function popcount(value) {
  let n = 0;
  for (const bit of bits(value)) n += bit;
  return n;
}
function renderText(value) {
  return dotRows(value).map((row) => row.map((on) => (on ? '●' : '○')).join('')).join('/');
}
export { bits, dotRows, popcount, renderText };
