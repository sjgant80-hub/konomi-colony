// assays.mjs — THE THREE ASSAYS. Each is a harness around the gated kernels: it builds a tank, runs frames, and hands the
// numbers to kernel/measure.mjs. It decides nothing the kernels do not.
//   forage   a colony in a tank where food does not stay put: when a pocket is emptied another appears somewhere else
//   choice   the trained brains, one ant at a time, between two odours at equal distance: the one that was rewarded
//            (food) and one never met (the Y-maze of the ant literature, without the maze)
//   night    the forage assay with no daylight: the compass runs on the turns alone
import { makeWorld, generate, setNest, fieldPass, addGrain } from '../kernel/world.mjs';
import { makeColony, place, stepAnts, lone, B } from '../kernel/colony.mjs';
import { uni } from '../kernel/dice.mjs';
import { homeError, perThousand, percent, choiceIndex, trailLength, isTrail } from '../kernel/measure.mjs';
import { seedBump } from '../kernel/ring.mjs';
import { reset } from '../kernel/homevec.mjs';

export const TANK = Object.freeze({ W: 192, H: 108, nestX: 96, nestY: 60, nestR: 5, pockets: 4, grains: 3, near: 24, far: 48 });
export const GENOME = 'konomi-colony';
const text = (s) => new TextEncoder().encode(s);

/** forage({ mode, seed, N, K, frames, daylight, genome }) → the numbers of one colony's run, and the colony itself. */
export function forage(o) {
  const { mode, seed, N, K, frames } = o, day = o.daylight === undefined ? 1 : o.daylight, T = TANK;
  const w = makeWorld(T.W, T.H), pockets = generate(w, seed, { pockets: T.pockets, grains: T.grains, near: T.near, far: T.far, nestX: T.nestX, nestY: T.nestY });
  setNest(w, 0, T.nestX, T.nestY, T.nestR);
  const col = makeColony({ N, K, bytes: text(o.genome === undefined ? GENOME : o.genome), mode, side: 0, seed }); place(col, w);
  const tally = {}, events = [], third = Math.floor(frames / 3);
  let spawned = 0, early = 0, firstTrail = -1;
  const left = (p) => { let g = 0; for (let y = p.y - 2; y <= p.y + 2; y++) for (let x = p.x - 2; x <= p.x + 2; x++) g += w.grain[y * w.W + x]; return g; };
  for (let t = 0; t < frames; t++) {
    stepAnts(col, w, t, { daylight: day }, tally, events); fieldPass(w, {});
    if (t % 50 === 49) {
      for (let i = 0; i < pockets.length; i++) if (left(pockets[i]) === 0) {
        for (let tries = 0; tries < 50; tries++) {
          spawned++;
          const ang = uni(seed, spawned, 7, 36) * 2 * Math.PI, d = T.near + uni(seed, spawned, 8, 36) * (T.far - T.near), gx = Math.round(T.nestX + d * Math.cos(ang)), gy = Math.round(T.nestY + d * Math.sin(ang));
          if (gx < 5 || gx > w.W - 6 || gy < w.ground + 4 || gy > w.H - 6 || pockets.some((q) => Math.hypot(q.x - gx, q.y - gy) < 12)) continue;
          pockets[i] = { x: gx, y: gy, grains: addGrain(w, gx, gy, 2, T.grains) }; break;
        }
      }
      if (firstTrail < 0) for (const p of pockets) if (isTrail(trailLength(w, p, 0.5), Math.hypot(p.x - T.nestX, p.y - T.nestY) - T.nestR)) firstTrail = t + 1;
    }
    if (t === third - 1) early = tally.delivered || 0;
  }
  const hv = homeError(events), delivered = tally.delivered || 0;
  return {
    numbers: {
      delivered, ratePerK: perThousand(delivered, frames), earlyPerK: perThousand(early, third), latePerK: perThousand(delivered - early, frames - third),
      grasps: tally.pickups || 0, hvN: hv.n, hvErrBL: hv.errBL, hvDistBL: hv.distBL, hvRatio: hv.ratio,
      sparsityPct: percent(tally.kcFired || 0, tally.kcCells || 0), routedPct: percent(tally.routed || 0, tally.steps || 0),
      efficiency: (tally.walked || 0) > 0 ? (tally.straight || 0) / tally.walked : NaN, firstTrail, dug: w.dug, pocketsUsed: spawned,
    },
    col, world: w,
  };
}

export const ARENA = Object.freeze({ W: 96, H: 48, startX: 48, startY: 24, ax: 18, bx: 78, sy: 24, reach: 12, frames: 600, peak: 2, scale: 12 });

/** choice(col, seed) → { a, b, none, index, byWins, rewardedA, rewardedB }: every ant of a trained colony, alone, learning off, starts between
 *  two odour sources at equal distance, facing neither — food odour (A) and the other colony's odour, never met (B) — on
 *  alternating sides. a and b count which it came within reach of first. byWins splits the count by how many grains the
 *  ant had ever grasped; rewardedA and rewardedB count only the ants that had grasped at least one. */
export function choice(col, seed) {
  const A = ARENA, w = makeWorld(A.W, A.H), n = w.n;
  for (let i = 0; i < n; i++) { const x = i % A.W, y = (i - x) / A.W; w.rock[i] = x === 0 || y === 0 || x === A.W - 1 || y === A.H - 1 ? 1 : 0; }
  w.nest[0] = { x: 48, y: 44, r: 1.5 };
  const lay = (field, sx) => { for (let i = 0; i < n; i++) { const x = i % A.W, y = (i - x) / A.W; w.f[field * n + i] = w.rock[i] ? 0 : A.peak * Math.exp(-Math.hypot(x - sx, y - A.sy) / A.scale); } };
  let a = 0, b = 0, none = 0; const byWins = { 0: [0, 0], few: [0, 0], many: [0, 0] };
  for (let ant = 0; ant < col.N; ant++) {
    const flip = ant % 2 === 1;
    lay(2, flip ? A.bx : A.ax); lay(4, flip ? A.ax : A.bx);
    const test = lone(col, ant), wins = col.body[ant * B.SIZE + B.WINS];
    test.body[B.X] = A.startX; test.body[B.Y] = A.startY; test.body[B.TH] = -Math.PI / 2; test.body[B.HX] = A.startX; test.body[B.HY] = A.startY;
    seedBump(test.v[0].e, -Math.PI / 2, col.ringW); reset(test.v[0].h);
    test.key = (col.key ^ Math.imul(seed + 1, 40503) ^ Math.imul(ant + 1, 2246822519)) >>> 0;
    let got = 0;
    for (let t = 0; t < A.frames && got === 0; t++) {
      stepAnts(test, w, t, { daylight: 1 }, {}, null);
      const x = test.body[B.X], y = test.body[B.Y], dA = Math.hypot(x - (flip ? A.bx : A.ax), y - A.sy), dB = Math.hypot(x - (flip ? A.ax : A.bx), y - A.sy);
      if (dA <= A.reach) got = 1; else if (dB <= A.reach) got = 2;
    }
    const group = wins === 0 ? 0 : wins < 4 ? 'few' : 'many';
    if (got === 1) { a++; byWins[group][0]++; } else if (got === 2) { b++; byWins[group][1]++; } else none++;
  }
  return { a, b, none, index: choiceIndex(a, b), byWins, rewardedA: byWins.few[0] + byWins.many[0], rewardedB: byWins.few[1] + byWins.many[1] };
}
