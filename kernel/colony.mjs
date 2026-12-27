// colony.mjs — ONE FRAME OF EVERY ANT. Sense, think, move, act; in that order, for each ant, from the tank as it stood at
// the start of the frame, so the order the ants are taken in changes nothing. A brain decides one thing only: which way
// to turn. Everything else is a reflex of the body, the same for every colony and every control, and listed here in full:
//   touch    steer away from the antenna that feels more soil or rock      dig     take soil from the cell ahead
//   free     stopped by rock: turn on the spot, one way, until the way is clear (the compass is told of every such turn)
//   grasp    claim a grain underfoot (the lowest-numbered claimant gets it) drop    put the grain down inside the nest
//   lay      leave trail marker when carrying, less of it the longer since the grain was grasped. The SCRIPT also lays a
//            home marker when not carrying, because its rule finds the nest by smell; the CIRCUIT has a compass and lays none
//   reset    inside the nest the home vector is set to zero (the path integrator resets there and nowhere else)
//   bout     an ant with no grain and no remembered food turns for home after BOUT frames out, and starts again
//   raid     inside the other colony's nest an unladen ant takes a grain from its larder, if the larder is not empty
//   wake     a carried grain smells of food along the way home
// A brain is one of: the CIRCUIT (kernel/brain.mjs) or the SCRIPT (the ordinary rule of an ordinary ant simulation:
// turn toward the antenna that smells more of what you are looking for; kernel/body.mjs).
//   Facts in, numbers out. Total: a colony or a tank this file did not make is left untouched.
import { MODEL } from './params.mjs';
import { tri, uni } from './dice.mjs';
import { seedBump, N as WEDGES } from './ring.mjs';
import { reset, decode, harmonicOf } from './homevec.mjs';
import { okK, ODOURS } from './mushroom.mjs';
import { prior } from './gate.mjs';
import { genomeOf, wiring, scramble } from './genome.mjs';
import { isWorld } from './world.mjs';
import { wrap, limit, tip, cell, script, deposit, stride, drag, free } from './body.mjs';
import { think, O } from './brain.mjs';

export const B = Object.freeze({ X: 0, Y: 1, TH: 2, LADEN: 3, AGE: 4, ODO: 5, PEND: 6, KO: 7, WALK: 8, TURN: 9, MOVED: 10, PX: 11, PY: 12, HX: 13, HY: 14, ROUTE: 15, BLOCK: 16, GOAL: 17, GIVE: 18, WINS: 19, SIZE: 20 });
export const KO_FRAMES = 300, SIDE_ID = 65536;
export const MODES = Object.freeze(['circuit', 'random', 'scripted', 'ablate-cx', 'ablate-mb', 'frozen', 'coord-off']);
export const TALLY = Object.freeze(['delivered', 'pickups', 'straight', 'walked', 'kcFired', 'kcCells', 'routed', 'steps', 'knocked', 'raids', 'home', 'away']);
const COLONIES = new WeakSet();
const num = (x) => typeof x === 'number' && Number.isFinite(x);
/** isColony(c) → c is a colony this file made. */
export function isColony(c) { return COLONIES.has(c); }

// the per-ant windows onto a colony's buffers
function views(col) {
  const { N, K } = col;
  col.v = [];
  for (let a = 0; a !== N; a++) col.v.push({ e: col.e.subarray(a * WEDGES, (a + 1) * WEDGES), h: col.h.subarray(a * WEDGES, (a + 1) * WEDGES), goal: col.goal.subarray(a * WEDGES, (a + 1) * WEDGES), co: col.co.subarray(a * 3, a * 3 + 3), el: col.el.subarray(a * K, (a + 1) * K), w: col.w.subarray(a * 2 * K, (a + 1) * 2 * K), ap: col.act.subarray(a * 2 * K, a * 2 * K + K), am: col.act.subarray(a * 2 * K + K, (a + 1) * 2 * K) });
  COLONIES.add(col);
  return col;
}
const buffers = (N, K) => ({ body: new Float32Array(N * B.SIZE), e: new Float32Array(N * WEDGES), h: new Float32Array(N * WEDGES), goal: new Float32Array(N * WEDGES), co: new Float32Array(N * 3), el: new Float32Array(N * K), w: new Float32Array(N * 2 * K), act: new Float32Array(N * 2 * K), val: new Float32Array(N * 2) });

/** makeColony({ N, K, bytes, mode, side, seed }) → a colony of N ants, each with its own brain grown from the bytes.
 *  mode: one of MODES. side: 0 (the player's) or 1 (the rival). null when N is not 1..4096, K is not a cube of cubes,
 *  or the mode is unknown. The ants are placed by place(). */
export function makeColony(spec) {
  const s = spec || {}, N = s.N, K = s.K, mode = s.mode;
  if (!Number.isInteger(N)) return null;
  if (N < 1) return null;
  if (N > 4096) return null;
  if (!okK(K)) return null;
  if (!MODES.includes(mode)) return null;
  const bytes = s.bytes instanceof Uint8Array ? s.bytes : new Uint8Array(0), genome = genomeOf(bytes), seed = num(s.seed) ? s.seed | 0 : 0;
  const wire = mode === 'random' ? scramble(K, genome.key ^ seed, uni) : wiring(bytes, K);
  const col = {
    N, K, mode, side: s.side === 1 ? 1 : 0, key: (genome.key ^ Math.imul(seed, 2654435761)) >>> 0, genome, claws: wire.claws, ringW: wire.ringW, w0: wire.w,
    scripted: mode === 'scripted', noCX: mode === 'ablate-cx', noMB: mode === 'ablate-mb', fixedNoise: mode === 'coord-off',
    plastic: ['circuit', 'ablate-cx', 'coord-off'].includes(mode), harmonic: 0, ...buffers(N, K),
  };
  const rest = new Float32Array(WEDGES);
  seedBump(rest, 0, col.ringW); col.harmonic = harmonicOf(rest);
  views(col);
  for (let a = 0; a !== N; a++) { col.w.set(col.w0, a * 2 * K); prior(col.v[a].co); }
  return col;
}

/** place(colony, world, from, to) → puts ants from..to-1 in their nest, each facing its own way with a settled compass,
 *  an empty home vector and nothing remembered. Returns how many were placed. */
export function place(col, world, from, to) {
  if (!isColony(col)) return 0;
  if (!isWorld(world)) return 0;
  const nest = world.nest[col.side];
  if (!nest) return 0;
  const a0 = Number.isInteger(from) ? Math.max(0, from) : 0, a1 = Number.isInteger(to) ? Math.min(col.N, to) : col.N;
  for (let a = a0; a < a1; a++) {
    const b = a * B.SIZE, th = (uni(col.key, a, 0, 41) * 2 - 1) * Math.PI, r = uni(col.key, a, 1, 41) * (nest.r - 1);
    col.body.fill(0, b, b + B.SIZE);
    col.body[b + B.X] = nest.x + r * Math.cos(th * 3.1); col.body[b + B.Y] = nest.y + r * Math.sin(th * 3.1); col.body[b + B.TH] = th;
    col.body[b + B.PEND] = -1; col.body[b + B.HX] = col.body[b + B.X]; col.body[b + B.HY] = col.body[b + B.Y];
    seedBump(col.v[a].e, th, col.ringW); reset(col.v[a].h);
  }
  return Math.max(0, a1 - a0);
}

const oP = new Float32Array(ODOURS), oM = new Float32Array(ODOURS), OUT = new Float32Array(O.SIZE);
const S = { oP, oM, laden: false, day: 1, heading: 0, turned: 0, walked: 0, reward: 0, punish: 0, hasGoal: false, age: 0, wander: 1, n1: 0, n2: 0, n3: 0, n4: 0, rest: false };
const dose = (x, fallback) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : fallback);

/** stepAnts(colony, world, t, env, tally, events) → every ant of the colony one frame on. env: { daylight (0..1),
 *  rPickup, rDeliver, rPunish (dopamine doses, never negative), slow (0..0.9 share of speed lost to hunger),
 *  seized: { ant, turn } (the ant the player is steering), foeStore (grains in the other colony's larder) }.
 *  tally gains what happened (see TALLY; home and away count ants inside their own nest and inside the other one);
 *  events, when an array, gains one record per grasp by a circuit ant: the home vector it held against the true one.
 *  Returns ants stepped. */
export function stepAnts(col, world, t, env, tally, events) {
  if (!isColony(col)) return 0;
  if (!isWorld(world)) return 0;
  if (!Number.isInteger(t)) return 0;
  const nest = world.nest[col.side];
  if (!nest) return 0;
  const E = env || {}, T = tally && typeof tally === 'object' ? tally : {};
  for (const k of TALLY) if (!num(T[k])) T[k] = 0;
  const { N, side, key, body } = col, { W, H, n, f } = world, tr = col.genome.traits, log = Array.isArray(events) ? events : null;
  const fT = side === 0 ? 0 : 4 * n, fH = side === 0 ? n : 5 * n, fN = side === 0 ? 3 * n : 6 * n, rT = side === 0 ? 4 * n : 0, rH = side === 0 ? 5 * n : n, fF = 2 * n;
  const depT = side === 0 ? 0 : 2 * n, depH = side === 0 ? n : 3 * n, pOwn = side * n, pFoe = (1 - side) * n;
  const day = Math.min(1, dose(E.daylight, 1)), rPick = dose(E.rPickup, MODEL.R_PICKUP), rDel = dose(E.rDeliver, MODEL.R_DELIVER), rPun = dose(E.rPunish, MODEL.R_PUNISH);
  const slow = Math.min(0.9, dose(E.slow, 0)), foe = world.nest[1 - side], foeStore = dose(E.foeStore, 0);
  let held = -1, heldTurn = 0;                          // the ant the player is steering, and the turn asked of it
  if (E.seized) { held = E.seized.ant; heldTurn = E.seized.turn; }
  if (side === 1) held = -1;
  if (!num(heldTurn)) held = -1;
  let stepped = 0;
  for (let a = 0; a !== N; a++) {
    const b = a * B.SIZE, id = side * SIDE_ID + a, v = col.v[a];
    if (body[b + B.KO] > 0) {
      body[b + B.KO] -= 1;
      if (body[b + B.KO] === 0) place(col, world, a, a + 1);
      continue;
    }
    let x = body[b + B.X], y = body[b + B.Y], th = body[b + B.TH], laden = body[b + B.LADEN] === 1, age = body[b + B.AGE];
    let reward = 0, punish = 0, knocked = false, grasped = false;
    // grasp: did this ant win the grain it claimed last frame?
    const pend = body[b + B.PEND];
    if (pend !== -1) {
      if (world.winner[pend] === id) {
        grasped = true; T.pickups += 1;
        if (log) {
          if (!col.scripted) { const hv = decode(v.h, col.harmonic), tx = body[b + B.HX] - x, ty = body[b + B.HY] - y; log.push({ t, ant: id, err: Math.hypot(hv[0] - tx, hv[1] - ty), dist: Math.hypot(tx, ty) }); }
        }
      }
      body[b + B.PEND] = -1;
    }
    let ci = cell(x, y, W);
    if (world.presPrev[pFoe + ci] > world.presPrev[pOwn + ci]) { knocked = true; punish += rPun; }
    // drop and reset inside the nest; raid inside the other one
    if ((x - nest.x) * (x - nest.x) + (y - nest.y) * (y - nest.y) < nest.r * nest.r) {
      if (laden) {
        laden = false; reward += rDel; T.delivered += 1;
        T.straight += Math.max(0, Math.hypot(body[b + B.PX] - nest.x, body[b + B.PY] - nest.y) - nest.r);
        T.walked += body[b + B.ODO];
      }
      reset(v.h); age = 0; body[b + B.HX] = x; body[b + B.HY] = y;
      T.home += 1;
    } else if (foe) {
      if ((x - foe.x) * (x - foe.x) + (y - foe.y) * (y - foe.y) < foe.r * foe.r) {
        T.away += 1;
        if (!laden) { if (foeStore > 0) { grasped = true; T.raids += 1; } }
      }
    }
    if (grasped) {
      laden = true; reward += rPick; age = 0; body[b + B.ODO] = 0; body[b + B.PX] = x; body[b + B.PY] = y;
      v.goal.set(v.h); body[b + B.GOAL] = 1; body[b + B.GIVE] = 0; body[b + B.WINS] += 1;
    }
    // sense: two antennae, five odours each, and what each tip touches
    const ip = tip(x, y, th, 1, W, H), im = tip(x, y, th, -1, W, H);
    oP[0] = f[fT + ip]; oP[1] = f[fH + ip]; oP[2] = f[fF + ip]; oP[3] = f[fN + ip]; oP[4] = f[rT + ip] + f[rH + ip];
    oM[0] = f[fT + im]; oM[1] = f[fH + im]; oM[2] = f[fF + im]; oM[3] = f[fN + im]; oM[4] = f[rT + im] + f[rH + im];
    const sP = Math.max(world.rock[ip], world.soil[ip]), sM = Math.max(world.rock[im], world.soil[im]);
    // think
    const n3 = tri(key, t, id, 3);
    let turn = 0;
    if (col.scripted) {
      if (laden) turn = script(oP[1] + oP[3], oM[1] + oM[3], tr.wander * n3);
      else turn = script(oP[0] + oP[2], oM[0] + oM[2], tr.wander * n3);
    } else {
      S.laden = laden; S.day = day; S.heading = th; S.turned = body[b + B.TURN]; S.walked = body[b + B.MOVED]; S.reward = reward; S.punish = punish;
      S.hasGoal = body[b + B.GOAL] === 1; S.age = age; S.wander = tr.wander; S.n1 = tri(key, t, id, 1); S.n2 = tri(key, t, id, 2); S.n3 = n3; S.n4 = tri(key, t, id, 4);
      S.rest = (t + a) % MODEL.RECOVER_EVERY === 0;
      turn = think(OUT, v, col, col, S);
      col.val[a * 2] = OUT[O.VP]; col.val[a * 2 + 1] = OUT[O.VM]; body[b + B.ROUTE] = OUT[O.ROUTE];
      T.kcFired += OUT[O.FIRED]; T.kcCells += OUT[O.CELLS]; T.routed += OUT[O.ROUTE];
      if (OUT[O.AT_END] === 1) { body[b + B.GIVE] += 1; if (body[b + B.GIVE] > MODEL.GIVE_FRAMES) body[b + B.GOAL] = 0; }
    }
    // reflexes, then the body's limit
    turn -= MODEL.G_TOUCH * (sP - sM);
    if (body[b + B.BLOCK] === 1) turn = free(tri(key, t >> 5, id, 5));
    if (a === held) turn = heldTurn;
    turn = limit(turn);
    // move: never into rock; into soil slowly, digging
    th = wrap(th + turn);
    let step = stride(tr.speed, slow, world.water[ci]), moved = 0, blocked = 1;
    const ni = cell(x + step * Math.cos(th), y + step * Math.sin(th), W);
    if (world.rock[ni] === 0) {
      world.dig[ni] += MODEL.DIG * tr.dig;
      step = drag(step, world.soil[ni]);
      x += step * Math.cos(th); y += step * Math.sin(th); moved = step; blocked = 0;
    }
    ci = cell(x, y, W);
    // claim a grain, lay marker, be counted
    if (!laden) { if (!knocked) { if (world.grain[ci] > 0) { world.claim[ci] = Math.min(world.claim[ci], id); body[b + B.PEND] = ci; } } }
    if (laden) { world.dep[depT + ci] += deposit(age, tr.deposit); world.wake[ci] += 1; }
    else if (col.scripted) world.dep[depH + ci] += deposit(age, tr.deposit);
    world.pres[pOwn + ci] += 1;
    if (knocked) {
      if (laden) { world.drop[ci] += 1; laden = false; }
      body[b + B.KO] = KO_FRAMES; T.knocked += 1;
    }
    body[b + B.X] = x; body[b + B.Y] = y; body[b + B.TH] = th; body[b + B.LADEN] = laden ? 1 : 0; body[b + B.AGE] = age + 1;
    body[b + B.ODO] += moved; body[b + B.WALK] += moved; body[b + B.TURN] = turn; body[b + B.MOVED] = moved; body[b + B.BLOCK] = blocked;
    stepped += 1;
  }
  T.steps += stepped;
  return stepped;
}

/** resize(colony, world, N2) → the colony at another EXPAND level, N2 = 8 x or 1/8 of its size. Growing: brain a becomes
 *  the cube 8a..8a+7; the first of the eight IS the old ant (body and brain untouched), the other seven are born in the nest
 *  with its learned weights. Shrinking keeps the first ant of every cube. null when N2 is not one level away. */
export function resize(col, world, N2) {
  if (!isColony(col)) return null;
  if (!isWorld(world)) return null;
  if (!world.nest[col.side]) return null;
  if (!Number.isInteger(N2)) return null;
  const { N, K } = col, grow = N2 === N * 8;
  if (!grow) { if (N2 * 8 !== N) return null; }
  if (N2 > 4096) return null;
  const next = views({ ...col, N: N2, ...buffers(N2, K) });
  const copy = (from, to) => {
    next.body.set(col.body.subarray(from * B.SIZE, (from + 1) * B.SIZE), to * B.SIZE); next.e.set(col.v[from].e, to * WEDGES); next.h.set(col.v[from].h, to * WEDGES); next.goal.set(col.v[from].goal, to * WEDGES);
    next.co.set(col.v[from].co, to * 3); next.el.set(col.v[from].el, to * K); next.w.set(col.v[from].w, to * 2 * K);
  };
  if (grow) {
    for (let a = 0; a !== N; a++) {
      copy(a, a * 8);
      for (let j = 1; j !== 8; j++) { next.w.set(col.v[a].w, (a * 8 + j) * 2 * K); prior(next.v[a * 8 + j].co); place(next, world, a * 8 + j, a * 8 + j + 1); }
    }
  } else for (let a = 0; a !== N2; a++) copy(a * 8, a);
  return next;
}

/** lone(colony, ant) → a colony of one: that ant's brain as it now is (its weights, the colony's wiring), with learning
 *  switched off, for testing what it has learned without teaching it anything. null for an ant that is not in the colony. */
export function lone(col, ant) {
  if (!isColony(col)) return null;
  if (!Number.isInteger(ant)) return null;
  if (ant < 0) return null;
  if (ant >= col.N) return null;
  const one = views({ ...col, N: 1, plastic: false, ...buffers(1, col.K) });
  one.w.set(col.v[ant].w); prior(one.v[0].co); one.body[B.PEND] = -1;
  return one;
}
