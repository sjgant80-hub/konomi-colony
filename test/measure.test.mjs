import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stats, homeError, perThousand, percent, choiceIndex, trailLength, isTrail } from '../kernel/measure.mjs';
import { MODEL } from '../kernel/params.mjs';

test('stats: n, mean, sample sd, min, max of the finite numbers', () => {
  assert.deepEqual(stats([2, 4, 4, 4, 5, 5, 7, 9]), { n: 8, mean: 5, sd: Math.sqrt(32 / 7), min: 2, max: 9 });
  assert.deepEqual(stats([3]), { n: 1, mean: 3, sd: 0, min: 3, max: 3 });
  const long = stats(new Array(200000).fill(2)); assert.equal(long.n, 200000); assert.equal(long.min, 2); assert.equal(long.max, 2);   // a list longer than a call can take
  assert.deepEqual(stats([1, NaN, 3, 'x', Infinity, null]), { n: 2, mean: 2, sd: Math.sqrt(2), min: 1, max: 3 });
  for (const none of [[], [NaN], null, undefined, 'abc', 7, {}]) { const s = stats(none); assert.equal(s.n, 0); for (const k of ['mean', 'sd', 'min', 'max']) assert.ok(Number.isNaN(s[k])); }
});
test('homeError: the error against the distance, in body lengths, and the ratio an ant with no vector would score 1 on', () => {
  const h = homeError([{ err: 4, dist: 40 }, { err: 8, dist: 20 }]);
  assert.deepEqual(h, { n: 2, errBL: 6 / MODEL.BL, distBL: 30 / MODEL.BL, nullBL: 30 / MODEL.BL, ratio: 0.2 });
  assert.equal(MODEL.BL, 2);
  assert.equal(homeError([{ err: 10, dist: 10 }]).ratio, 1);
  const mixed = homeError([{ err: 2, dist: 4 }, null, { err: NaN, dist: 4 }, { err: 2 }, { dist: 4 }, 'x', { err: '2', dist: 4 }]);
  assert.equal(mixed.n, 1); assert.equal(mixed.ratio, 0.5);
  const atNest = homeError([{ err: 3, dist: 0 }]); assert.equal(atNest.n, 1); assert.ok(Number.isNaN(atNest.ratio)); assert.equal(atNest.errBL, 1.5);
  for (const none of [[], null, undefined, 'x', [{}]]) { const z = homeError(none); assert.equal(z.n, 0); assert.ok(Number.isNaN(z.errBL) && Number.isNaN(z.ratio)); }
});
test('perThousand and percent', () => {
  assert.equal(perThousand(30, 12000), 2.5); assert.equal(perThousand(0, 500), 0);
  for (const bad of [[1, 0], [1, -5], [NaN, 10], [1, NaN], ['1', 10], [1, '10']]) assert.ok(Number.isNaN(perThousand(...bad)));
  assert.ok(Math.abs(perThousand(1, 1e-9) / 1e12 - 1) < 1e-9);
  assert.equal(percent(7, 100), 7); assert.equal(percent(0, 4), 0); assert.equal(percent(3, 4), 75);
  for (const bad of [[1, 0], [1, -4], [NaN, 4], [1, NaN], ['1', 4], [1, null]]) assert.ok(Number.isNaN(percent(...bad)));
  assert.ok(Math.abs(percent(1, 1e-9) / 1e11 - 1) < 1e-9);
});
test('choiceIndex: +1 all chose A, -1 all chose B, 0 no preference', () => {
  assert.equal(choiceIndex(10, 0), 1); assert.equal(choiceIndex(0, 10), -1); assert.equal(choiceIndex(5, 5), 0); assert.equal(choiceIndex(30, 10), 0.5);
  for (const bad of [[0, 0], [-1, 5], [5, -1], [NaN, 5], [5, NaN], ['5', 5], [5, null]]) assert.ok(Number.isNaN(choiceIndex(...bad)));
});
test('isTrail: a marked path is a trail when it is at most 1.5 times the straight distance', () => {
  assert.equal(isTrail(30, 20), true); assert.equal(isTrail(31, 20), false); assert.equal(isTrail(20, 20), true); assert.equal(isTrail(0, 20), true);
  assert.equal(isTrail(-1, 20), false); assert.equal(isTrail(10, 0), false); assert.equal(isTrail(10, -3), false);
  assert.equal(isTrail(0, 0), false);                            // no distance at all is never a trail, even for a path of no length
  assert.equal(isTrail(-1, -1), false);                          // no path and a negative distance: -1 <= -1.5 is false, but each is refused on its own
  assert.equal(isTrail(-3, -1), false);
  for (const bad of [[NaN, 20], [30, NaN], ['30', 20], [30, null]]) assert.equal(isTrail(...bad), false);
});

const tank = (W, H) => ({ W, H, f: new Float32Array(W * H), nest: [{ x: 6, y: 6, r: 2 }, null] });
const mark = (w, cells, v = 1) => { for (const [x, y] of cells) w.f[y * w.W + x] = v; };
test('trailLength: the shortest path of marked cells from the edge of the nest to a point', () => {
  const w = tank(40, 14), line = []; for (let x = 8; x <= 30; x++) line.push([x, 6]);
  mark(w, line);
  assert.equal(trailLength(w, { x: 30, y: 6 }, 0.5), 18);        // the nest ring reaches x = 9; the point is reached three cells short, at x = 27
  assert.equal(trailLength(w, { x: 30, y: 6 }, 1), 18);          // a cell exactly at the threshold counts
  assert.equal(trailLength(w, { x: 30, y: 6 }, 1.01), -1);       // nothing marked that strongly
  w.f[6 * 40 + 20] = 0;                                          // one cell missing: no path
  assert.equal(trailLength(w, { x: 30, y: 6 }, 0.5), -1);
  mark(w, [[19, 7], [20, 7], [21, 7]]);                          // a detour round the gap, two cells longer
  assert.equal(trailLength(w, { x: 30, y: 6 }, 0.5), 20);
});
test('trailLength: paths join through sides, never through corners, and the nearest end of the target counts', () => {
  const w = tank(40, 14);
  mark(w, [[8, 6], [9, 6], [10, 7], [11, 7], [12, 7]]);          // 9,6 and 10,7 touch only at a corner
  assert.equal(trailLength(w, { x: 12, y: 7 }, 0.5), -1);
  mark(w, [[10, 6]]);
  assert.equal(trailLength(w, { x: 15, y: 7 }, 0.5), 4);         // 12,7 is exactly three cells from the point: reached
  assert.equal(trailLength(w, { x: 16, y: 7 }, 0.5), -1);        // four cells short
  assert.equal(trailLength(w, { x: 6, y: 6 }, 0.5), 0);          // a point inside the nest ring is reached at once
});
test('trailLength: the nest is every cell within one cell of its edge, and no further', () => {
  const far = tank(40, 20); const col = []; for (let y = 8; y <= 16; y++) col.push([6, y]); mark(far, col);
  assert.equal(trailLength(far, { x: 6, y: 16 }, 0.5), 4);        // down the column from the nest's reach at y = 9 to y = 13
  const up = tank(40, 20); up.nest[0] = { x: 6, y: 10, r: 2 }; const rise = []; for (let y = 1; y <= 8; y++) rise.push([6, y]); mark(up, rise);
  assert.equal(trailLength(up, { x: 6, y: 1 }, 0.5), 3);          // up from y = 7 to y = 4
  const left = tank(40, 20); left.nest[0] = { x: 12, y: 10, r: 2 }; const row = []; for (let x = 1; x <= 10; x++) row.push([x, 10]); mark(left, row);
  assert.equal(trailLength(left, { x: 1, y: 10 }, 0.5), 5);       // left from x = 9 to x = 4
  const w = tank(40, 14); mark(w, [[3, 6], [2, 6], [1, 6]]);
  assert.equal(trailLength(w, { x: 1, y: 6 }, 0.5), 0);           // the nest's reach is itself within three cells of the point
  const diag = tank(40, 20); diag.nest[0] = { x: 10, y: 10, r: 2 };                     // (12, 12) is 2.83 from the centre: inside the reach of 3
  mark(diag, [[13, 12], [14, 12], [15, 12], [16, 12], [17, 12], [18, 12], [19, 12], [20, 12]]);
  assert.equal(trailLength(diag, { x: 20, y: 12 }, 0.5), 5);      // from (12, 12) to (17, 12)
  const corner = tank(40, 20); corner.nest[0] = { x: 10, y: 10, r: 2 };                 // (13, 13) is 4.24 from the centre: outside it
  mark(corner, [[14, 13], [15, 13], [16, 13], [17, 13], [18, 13], [19, 13], [20, 13], [21, 13]]);
  assert.equal(trailLength(corner, { x: 21, y: 13 }, 0.5), -1);   // a marked row that does not touch the nest's reach
  const tight = tank(8, 8); tight.nest[0] = { x: 4, y: 4, r: 3 };                       // a nest that fills its tank: the frame cells are never the nest
  assert.equal(trailLength(tight, { x: 1, y: 1 }, 0.5), 0);
  assert.equal(trailLength(tight, { x: 30, y: 30 }, 0.5), -1);
});
test('trailLength: every thing it needs, missing one at a time', () => {
  const w = tank(40, 14), at = { x: 6, y: 6 };                                           // a point in the nest: a readable tank answers 0
  assert.equal(trailLength(w, at, 0.5), 0);
  for (const bad of [null, undefined, 0, '']) assert.equal(trailLength(bad, at, 0.5), -1);
  assert.equal(trailLength({ ...w, f: new Array(40 * 14).fill(0) }, at, 0.5), -1);         // marker that is not a float array, though long enough
  assert.equal(trailLength({ ...w, W: 39.5 }, at, 0.5), -1);                              // a width that is not a whole number (the array is long enough for it)
  assert.equal(trailLength({ ...w, H: '14' }, at, 0.5), -1);                              // a height that is not a number
  assert.equal(trailLength({ ...w, f: new Float32Array(40 * 14 - 1) }, at, 0.5), -1);      // one cell short
  assert.equal(trailLength({ ...w, f: new Float32Array(40 * 14 + 5) }, at, 0.5), 0);       // longer than needed is fine
  assert.equal(trailLength({ ...w, nest: null }, at, 0.5), -1);
  assert.equal(trailLength({ ...w, nest: { 0: { x: 6, y: 6, r: 2 } } }, at, 0.5), -1);      // a nest list that is not a list
  assert.equal(trailLength({ ...w, nest: [null] }, at, 0.5), -1);
  for (const noPoint of [null, undefined, 0]) assert.equal(trailLength(w, noPoint, 0.5), -1);
  for (const noTau of [NaN, '0.5', null, undefined, Infinity]) assert.equal(trailLength(w, at, noTau), -1);
  assert.equal(trailLength(w, { x: NaN, y: 6 }, 0.5), -1); assert.equal(trailLength(w, 'point', 0.5), -1);   // a point with no place is never reached
});
