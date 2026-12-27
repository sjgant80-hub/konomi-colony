// world.mjs — THE TANK. A glass ant farm seen side-on: a grid of cells, each holding how much soil is in it, how hard that
// soil is, whether it is rock, how many grains lie there, how much water, and seven odours. Nothing here is drawn: the
// renderer shows this grid and nothing else. The tunnels are whatever cells the ants have emptied.
//   fields  0 trail (A)  1 home mark (A)  2 food odour  3 nest odour (A)  4 trail (B)  5 home mark (B)  6 nest odour (B)
// One fieldPass per frame, every cell from the tank as it stood: soil dug, grain taken and dropped, odours spread (more
// freely through open cells than through soil), fade (the trail at its measured half-life) and take that frame's
// deposits; water falls, spreads, drains and washes odour out. A grain smells of food wherever it is: in the soil, or
// in the jaws of the ant carrying it home (its wake).
//   Facts in, numbers out. Total: a tank this file did not make is left untouched.
import { MODEL, ANATOMY, decayPerFrame } from './params.mjs';
import { uni } from './dice.mjs';
export const FIELDS = 7, NONE = 0x7fffffff;
export const FLOOR = 2 ** -20;                   // an odour this faint or fainter is none at all (a power of two: exact in f32)
export const DAMP = 2 ** -13;                    // and water this shallow or shallower has dried
export const SKY_ROWS = 0.12;                    // share of the tank above the ground line
export const DIFFUSE = Object.freeze([MODEL.TRAIL_D, MODEL.HOME_D, MODEL.FOOD_D, MODEL.NEST_D, MODEL.TRAIL_D, MODEL.HOME_D, MODEL.NEST_D]);
const DEP_OF = [0, 1, -1, -1, 2, 3, -1];         // which deposit plane feeds each field (-1: none)
const WORLDS = new WeakSet();
const num = (x) => typeof x === 'number' && Number.isFinite(x);
/** isWorld(w) → w is a tank this file made. */
export function isWorld(w) { return WORLDS.has(w); }

/** makeWorld(W, H) → an empty tank: every cell open, no odour. null when a side is not a whole number from 16 to 1024. */
export function makeWorld(W, H) {
  for (const v of [W, H]) {
    if (!Number.isInteger(v)) return null;
    if (v < 16) return null;
    if (v > 1024) return null;
  }
  const n = W * H;
  const world = {
    W, H, n, ground: Math.max(2, Math.round(H * SKY_ROWS)),
    soil: new Float32Array(n), hard: new Float32Array(n), rock: new Uint8Array(n), grain: new Float32Array(n), water: new Float32Array(n),
    f: new Float32Array(FIELDS * n), g: new Float32Array(FIELDS * n), px: new Float32Array(n), py: new Float32Array(n), open: new Float32Array(n), w2: new Float32Array(n),
    dep: new Float32Array(4 * n), wake: new Float32Array(n), dig: new Float32Array(n), drop: new Float32Array(n),
    claim: new Int32Array(n).fill(NONE), winner: new Int32Array(n).fill(NONE),
    pres: new Float32Array(2 * n), presPrev: new Float32Array(2 * n),
    nest: [null, null], rival: false, wet: 0, dug: 0, taken: 0,
  };
  WORLDS.add(world);
  return world;
}

/** carve(world, cx, cy, rx, ry) → empties an ellipse of soil (a chamber, or the player's dig). Returns the cells opened. */
export function carve(world, cx, cy, rx, ry) {
  if (!isWorld(world)) return 0;
  for (const v of [cx, cy, rx, ry]) if (!num(v)) return 0;
  let opened = 0;
  for (let y = Math.max(1, Math.floor(cy - ry)); y <= Math.min(world.H - 2, Math.ceil(cy + ry)); y++) for (let x = Math.max(1, Math.floor(cx - rx)); x <= Math.min(world.W - 2, Math.ceil(cx + rx)); x++) {
    const u = (x - cx) / rx, v = (y - cy) / ry, i = y * world.W + x;
    if (u * u + v * v <= 1) { if (world.soil[i] > 0) { world.soil[i] = 0; opened += 1; } }
  }
  return opened;
}

/** addGrain(world, cx, cy, r, each) → lays `each` whole grains on every cell within r of a point that is not rock. Returns grains laid. */
export function addGrain(world, cx, cy, r, each) {
  if (!isWorld(world)) return 0;
  for (const v of [cx, cy, r, each]) if (!num(v)) return 0;
  const grains = Math.max(0, Math.floor(each));
  let laid = 0;
  for (let y = Math.max(1, Math.floor(cy - r)); y <= Math.min(world.H - 2, Math.ceil(cy + r)); y++) for (let x = Math.max(1, Math.floor(cx - r)); x <= Math.min(world.W - 2, Math.ceil(cx + r)); x++) {
    const i = y * world.W + x;
    if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) { if (world.rock[i] === 0) { world.grain[i] += grains; laid += grains; } }
  }
  return laid;
}

/** addRock(world, cx, cy, r) → turns the cells within r of a point to rock, never inside or against a nest. Returns cells turned. */
export function addRock(world, cx, cy, r) {
  if (!isWorld(world)) return 0;
  for (const v of [cx, cy, r]) if (!num(v)) return 0;
  let turned = 0;
  for (let y = Math.max(1, Math.floor(cy - r)); y <= Math.min(world.H - 2, Math.ceil(cy + r)); y++) for (let x = Math.max(1, Math.floor(cx - r)); x <= Math.min(world.W - 2, Math.ceil(cx + r)); x++) {
    const i = y * world.W + x;
    if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue;
    if (world.rock[i] === 1) continue;
    let free = true;
    for (const nest of world.nest) if (nest) { if ((x - nest.x) * (x - nest.x) + (y - nest.y) * (y - nest.y) < (nest.r + 1) * (nest.r + 1)) free = false; }
    if (!free) continue;
    world.rock[i] = 1; world.soil[i] = 0; world.grain[i] = 0; world.water[i] = 0;
    for (let k = 0; k !== FIELDS; k++) world.f[k * world.n + i] = 0;
    turned += 1;
  }
  return turned;
}

/** setNest(world, side, x, y, r) → founds (or moves) a colony's nest: the place is kept inside the tank and under the
 *  ground line, any rock there is cleared, a round chamber of radius r (at least 2) is dug, and that is where the queen is.
 *  side 0 is the player's colony, side 1 the rival, whose arrival makes the tank a contested one. */
export function setNest(world, side, x, y, r) {
  if (!isWorld(world)) return false;
  if (side !== 0) { if (side !== 1) return false; }
  for (const v of [x, y, r]) if (!num(v)) return false;
  if (r < 2) return false;
  const cx = Math.min(world.W - 3 - r, Math.max(2 + r, x)), cy = Math.min(world.H - 3 - r, Math.max(world.ground + 1 + r, y));
  for (let yy = Math.max(1, Math.floor(cy - r - 1)); yy <= Math.min(world.H - 2, Math.ceil(cy + r + 1)); yy++) for (let xx = Math.max(1, Math.floor(cx - r - 1)); xx <= Math.min(world.W - 2, Math.ceil(cx + r + 1)); xx++) {
    if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= (r + 1) * (r + 1)) world.rock[yy * world.W + xx] = 0;
  }
  carve(world, cx, cy, r, r);
  world.nest[side] = { x: cx, y: cy, r };
  if (side === 1) world.rival = true;
  return true;
}

/** generate(world, seed, opt) → fills the tank from a seed: a rock frame, sky above the ground line, soil below in
 *  strata of different hardness, pebbles, and grain pockets round where the nest will be. opt: { pockets, grains, near,
 *  far, pebbles, nestX, nestY }: pockets of radius 2 holding `grains` a cell, between `near` and `far` cells from the
 *  nest. Returns the pockets laid as [{ x, y, grains }]. Nothing here is rejected and retried: every pocket and pebble
 *  is put where its dice say, pulled inside the tank if they say outside it. */
export function generate(world, seed, opt) {
  if (!isWorld(world)) return [];
  const o = opt || {}, { W, H, n } = world;
  const pick = (v, fallback) => (num(v) ? v : fallback);
  for (let i = 0; i !== n; i++) {
    const x = i % W, y = (i - x) / W, band = Math.floor((y + 3 * Math.sin(x / 17 + uni(seed, 0, 0, 31) * 6.28)) / 6);
    world.rock[i] = 0; world.soil[i] = 1;
    if (y < world.ground) world.soil[i] = 0;
    if (y < world.ground - 1) world.rock[i] = 1;
    world.hard[i] = 0.25 + 0.5 * uni(seed, band, 0, 32) + 0.25 * uni(seed, x >> 1, y >> 1, 33);
    world.grain[i] = 0; world.water[i] = 0;
  }
  for (let x = 0; x !== W; x++) for (const i of [x, (H - 1) * W + x]) { world.rock[i] = 1; world.soil[i] = 0; }
  for (let y = 0; y !== H; y++) for (const i of [y * W, y * W + W - 1]) { world.rock[i] = 1; world.soil[i] = 0; }
  world.f.fill(0); world.dep.fill(0); world.wake.fill(0); world.dig.fill(0); world.drop.fill(0); world.claim.fill(NONE); world.winner.fill(NONE); world.pres.fill(0); world.presPrev.fill(0);
  world.nest = [null, null]; world.rival = false; world.wet = 0; world.dug = 0; world.taken = 0;
  const nx = pick(o.nestX, W / 2), ny = pick(o.nestY, (H + world.ground) / 2);
  const pebbles = Math.max(0, Math.floor(pick(o.pebbles, 6))), pockets = Math.max(0, Math.floor(pick(o.pockets, 4)));
  const near = pick(o.near, 25), far = pick(o.far, near + 30), grains = pick(o.grains, 6);
  for (let p = 0; p !== pebbles; p++) {
    const ang = uni(seed, p, 1, 34) * 2 * Math.PI, d = 16 + uni(seed, p, 2, 34) * (W / 2);
    const px = Math.min(W - 5, Math.max(4, Math.round(nx + d * Math.cos(ang)))), py = Math.min(H - 5, Math.max(world.ground + 3, Math.round(ny + d * Math.sin(ang))));
    for (let yy = py - 2; yy <= py + 2; yy++) for (let xx = px - 2; xx <= px + 2; xx++) if ((xx - px) * (xx - px) + (yy - py) * (yy - py) <= 4) { world.rock[yy * W + xx] = 1; world.soil[yy * W + xx] = 0; }
  }
  const out = [];
  for (let p = 0; p !== pockets; p++) {
    const ang = uni(seed, p, 3, 35) * 2 * Math.PI, d = near + uni(seed, p, 4, 35) * (far - near);
    const gx = Math.min(W - 6, Math.max(5, Math.round(nx + d * Math.cos(ang)))), gy = Math.min(H - 6, Math.max(world.ground + 4, Math.round(ny + d * Math.sin(ang))));
    out.push({ x: gx, y: gy, grains: addGrain(world, gx, gy, 2, grains) });
  }
  return out;
}

/** fieldPass(world, env) → one frame of the tank. env: { trailDecay, rain }. trailDecay: the share of a marker lost per
 *  frame (from its half-life; the measured plastic figure when not given); rain: 0..1, water falling on the ground line.
 *  Returns true when it ran. */
export function fieldPass(world, env) {
  if (!isWorld(world)) return false;
  const e = env || {}, { W, H, n, soil, rock, grain, f, g, px, py, open, dep } = world;
  let decayT = decayPerFrame(ANATOMY.TRAIL_HALF_LIFE_S), rain = 0;
  if (num(e.trailDecay)) decayT = Math.min(0.999, Math.max(0, e.trailDecay));
  if (num(e.rain)) rain = Math.min(1, Math.max(0, e.rain));
  // the ants' work on the tank: soil dug (hard soil gives way slower), grains taken by the winning claim, grains dropped
  for (let i = 0; i !== n; i++) {
    const took = Math.min(soil[i], world.dig[i] * (1.4 - world.hard[i]));
    soil[i] -= took; world.dug += took; world.dig[i] = 0;
    world.winner[i] = world.claim[i];
    if (world.claim[i] !== NONE) { grain[i] -= 1; world.taken += 1; world.claim[i] = NONE; }
    grain[i] += world.drop[i]; world.drop[i] = 0;
    open[i] = (1 - rock[i]) * (1 - (1 - MODEL.SOIL_PERM) * soil[i]);       // how freely odour passes this cell: 1 open, SOIL_PERM packed, 0 rock
  }
  // how freely it passes each edge: the tighter of the two cells it joins
  for (let i = 0; i !== n - W; i++) { px[i] = Math.min(open[i], open[i + 1]); py[i] = Math.min(open[i], open[i + W]); }
  const keep = [1 - decayT, 1 - decayT, 1 - MODEL.FOOD_DECAY, 1 - MODEL.NEST_DECAY, 1 - decayT, 1 - decayT, 1 - MODEL.NEST_DECAY];
  for (let k = 0; k !== FIELDS; k++) {
    const o = k * n, d = DIFFUSE[k], kp = keep[k], depAt = DEP_OF[k] * n, food = k === 2 ? MODEL.FOOD_SRC : 0;
    for (let i = W; i !== n - W; i++) {                                    // every row but the top and bottom of the frame; a rock cell passes nothing and so stays empty
      const c = f[o + i];
      let v = (c + d * (px[i - 1] * (f[o + i - 1] - c) + px[i] * (f[o + i + 1] - c) + py[i - W] * (f[o + i - W] - c) + py[i] * (f[o + i + W] - c))) * kp;
      if (depAt >= 0) v += dep[depAt + i];
      v += food * (grain[i] + world.wake[i]);
      v *= 1 - 0.5 * Math.min(1, world.water[i]);
      g[o + i] = v * Math.sign(Math.max(0, v - FLOOR));                    // at or below the floor it is nothing
    }
  }
  for (let s = 0; s !== 2; s++) {
    const nest = world.nest[s], o = (3 + 3 * s) * n;
    if (!nest) continue;
    for (let y = Math.max(1, Math.floor(nest.y - nest.r)); y <= Math.min(H - 2, Math.ceil(nest.y + nest.r)); y++) for (let x = Math.max(1, Math.floor(nest.x - nest.r)); x <= Math.min(W - 2, Math.ceil(nest.x + nest.r)); x++) {
      if ((x - nest.x) * (x - nest.x) + (y - nest.y) * (y - nest.y) <= nest.r * nest.r) g[o + y * W + x] += MODEL.NEST_SRC * (1 - rock[y * W + x]);
    }
  }
  world.f = g; world.g = f;
  dep.fill(0); world.wake.fill(0);
  // water: only where a cell is neither rock nor more than half soil
  if (world.wet + rain !== 0) {
    const w = world.water, w2 = world.w2;
    for (let i = 0; i !== n; i++) { open[i] = 1 - rock[i]; if (soil[i] >= 0.5) open[i] = 0; }
    const top = (world.ground - 1) * W;                                    // the row of open air the rain lands on
    for (let x = 0; x !== W; x++) w[top + x] += 0.05 * rain * open[top + x];
    let total = 0;
    for (let i = W; i !== n - W; i++) {
      const down = open[i] * open[i + W] * 0.6 * Math.min(w[i], 1 - w[i + W]), from = open[i - W] * open[i] * 0.6 * Math.min(w[i - W], 1 - w[i]);
      const right = open[i] * open[i + 1] * 0.2 * (w[i] - w[i + 1]), left = open[i - 1] * open[i] * 0.2 * (w[i - 1] - w[i]);
      const v = Math.min(1, open[i] * (w[i] - down + from - right + left) * 0.998);   // a cell holds no more than a cellful: the rest runs off
      w2[i] = v * Math.sign(Math.max(0, v - DAMP));
      total += w2[i];
    }
    world.water = w2; world.w2 = w; world.wet = total;
  }
  world.presPrev.set(world.pres); world.pres.fill(0);
  return true;
}
