// sim-gpu.js — THE COLONY ON THE GPU. The gated kernels (kernel/colony.mjs, brain.mjs, body.mjs, world.mjs and what they
// call) restated in WGSL, statement for statement, so a frame is four compute passes:
//   ants (yours)  ants (the rival's)  tank (soil dug, grains taken and dropped, who stood where)  fields (odours and water)
// Everything an ant writes to the tank goes through an atomic add or an atomic min, so the answer does not depend on which
// thread ran first: the same frame gives the same tank, as it does in the kernel. Every model number is written into the
// shader text from MODEL, never retyped. On start the page runs this and the kernel side by side on the same ants and
// refuses this file if they disagree (parity(), below).
//
// Layout (all f32 unless said): eight storage buffers, the most a default WebGPU device allows one stage.
//   ants   80 per ant: the 20 of kernel B, then e[16], h[16], goal[16], co[4], val[2], spare
//   mem    5K per ant: el[K], w[2K], act[2K]
//   wire   ringW[256], then the claw table as numbers [K x 7]
//   cells  4 per cell: soil, hard, rock, grain
//   fields 8 planes of n: the seven odours, then water (two buffers, swapped each frame)
//   prev   u32, 3 per cell: last frame's winner of the grain, how many of side 0 stood here, how many of side 1
//   acc    atomic u32, 12 per cell: deposits x4 (in 1024ths), wake, diggers x2, drops, present x2, claim, spare
//   tally  atomic u32 x 64: what happened, counted (lengths in 256ths): a block of 32 for each side
const SIM = { ANT: 80, E: 20, H: 36, GOAL: 52, CO: 68, VAL: 72, CELL: 4, ACC: 12, PLANES: 8, TALLY: 64, SIDE: 32 };
const TAL = { delivered: 0, pickups: 1, straight: 2, walked: 3, kcFired: 4, kcCells: 5, routed: 6, steps: 7, knocked: 8, raids: 9, home: 10, away: 11, hvN: 12, hvErr: 13, hvDist: 14, dug: 15, taken: 16 };

function simWGSL(M, WEDGES) {
  const f = (x) => (Number.isInteger(x) ? x + '.0' : String(x));
  const common = `
const PI: f32 = 3.14159265358979;
const NONE: u32 = 0x7fffffffu;
struct Sim {
  t: u32, count: u32, K: u32, side: u32,
  key: u32, W: u32, H: u32, flags: u32,
  speed: f32, deposit: f32, wander: f32, dig: f32,
  nest: vec4<f32>, foe: vec4<f32>,
  day: f32, rPick: f32, rDel: f32, rPun: f32,
  slow: f32, foeStore: f32, held: i32, heldTurn: f32,
  harmonic: f32, ground: u32, digA: f32, digB: f32,
  decayT: f32, rain: f32, nestB: vec2<f32>,
  nestBr: f32, hasA: f32, hasB: f32, pad: f32,
};
fn pcg(v0: u32) -> u32 { let v = v0 * 747796405u + 2891336453u; let w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u; return (w >> 22u) ^ w; }
fn hashU(key: u32, it: u32, n: u32, h: u32) -> f32 { let a = pcg(h) + n; let b = pcg(a) + it; let c = pcg(b) ^ key; return f32(pcg(c) >> 8u) / 16777216.0; }
fn tri(key: u32, it: u32, n: u32, h: u32) -> f32 { return hashU(key, it, n, h) - hashU(key ^ 0x5bd1e995u, it, n, h); }
`;
  const ants = `${common}
@group(0) @binding(0) var<uniform> S: Sim;
@group(0) @binding(1) var<storage, read_write> ants: array<f32>;
@group(0) @binding(2) var<storage, read_write> mem: array<f32>;
@group(0) @binding(3) var<storage, read> wire: array<f32>;
@group(0) @binding(4) var<storage, read> cells: array<f32>;
@group(0) @binding(5) var<storage, read> fields: array<f32>;
@group(0) @binding(6) var<storage, read> prev: array<u32>;
@group(0) @binding(7) var<storage, read_write> acc: array<atomic<u32>>;
@group(0) @binding(8) var<storage, read_write> tally: array<atomic<u32>>;

const REST: f32 = 0.5;
fn wedge(i: u32) -> f32 { return (2.0 * PI * f32(i)) / ${WEDGES}.0; }
// ring.mjs ringStep: e is read from and written to the ant's own 16 wedges; returns the total it read
fn ringStep(base: u32, turn: f32, heading: f32, day: f32) -> f32 {
  var e: array<f32, ${WEDGES}>; var total = 0.0;
  for (var i = 0u; i < ${WEDGES}u; i++) { e[i] = ants[base + ${SIM.E}u + i]; total += e[i]; }
  let right = max(0.0, 1.0 + ${f(M.PEN_G)} * turn); let left = max(0.0, 1.0 - ${f(M.PEN_G)} * turn);
  let g = ${f(M.SKY_G)} * min(1.0, max(0.0, day));
  for (var i = 0u; i < ${WEDGES}u; i++) {
    var u = ${f(M.RING_B)} - ${f(M.RING_GI)} * total;
    for (var c = 0u; c < ${WEDGES}u; c++) { u += wire[i * ${WEDGES}u + c] * e[c]; }
    u += ${f(M.PEN_W)} * (right * e[(i + ${WEDGES - 1}u) % ${WEDGES}u] + left * e[(i + 1u) % ${WEDGES}u]);
    u += g * max(0.0, cos(heading - wedge(i)));
    ants[base + ${SIM.E}u + i] = e[i] + ${f(M.RING_TAU)} * (min(1.0, max(0.0, u)) - e[i]);
  }
  return total;
}
// homevec.mjs steer: goal true reads the feeder vector, false reads rest
fn steer(base: u32, goal: bool) -> f32 {
  var right = 0.0; var left = 0.0;
  for (var i = 0u; i < ${WEDGES}u; i++) {
    var g = REST; if (goal) { g = ants[base + ${SIM.GOAL}u + i]; }
    let m = ${f(M.PFL_GH)} * (ants[base + ${SIM.H}u + i] - g) - ${f(M.PFL_THR)};
    right += max(0.0, ants[base + ${SIM.E}u + (i + ${WEDGES - M.PFL_SHIFT}u) % ${WEDGES}u] + m);
    left += max(0.0, ants[base + ${SIM.E}u + (i + ${M.PFL_SHIFT}u) % ${WEDGES}u] + m);
  }
  return ${f(M.PFL_GS)} * (right - left);
}
// mushroom.mjs glomeruli: returns how many odours were smelled
fn glomeruli(o: array<f32, 5>, laden: bool, g: ptr<function, array<f32, ${M.LINES}>>) -> u32 {
  var smelled = 0u;
  for (var i = 0u; i < 5u; i++) {
    var c = 0.0; if (o[i] >= ${f(M.ODOUR_MIN)}) { c = o[i]; }
    if (c > 0.0) { smelled += 1u; }
    var half = ${f(M.ODOUR_K0)};
    for (var q = 0u; q < 6u; q++) { (*g)[i * 6u + q] = c / (c + half); half *= ${f(M.ODOUR_KSTEP)}; }
  }
  (*g)[30] = select(0.0, 1.0, laden); (*g)[31] = select(1.0, 0.0, laden);
  return smelled;
}
// mushroom.mjs kenyon: writes the K rates at mem[at ..], returns how many fire
fn kenyon(at: u32, g: ptr<function, array<f32, ${M.LINES}>>) -> u32 {
  let K = S.K;
  for (var k = 0u; k < K; k++) {
    var d = 0.0; var state = 0.0;
    for (var c = 0u; c < 7u; c++) { let line = u32(wire[${WEDGES * WEDGES}u + k * 7u + c]); if (line < 30u) { d += (*g)[line]; } else { state += (*g)[line]; } }
    mem[at + k] = d * (1.0 + ${f(M.STATE_GAIN)} * state);
  }
  for (var b = 0u; b < K; b += 8u) {
    var m = 0.0;
    for (var k = b; k < b + 8u; k++) { m += mem[at + k]; }
    m = (${f(M.APL_LOCAL)} * m) / 8.0;
    for (var k = b; k < b + 8u; k++) { mem[at + k] -= m; }
  }
  var T = 0.0;
  for (var it = 0u; it < ${M.APL_ITERS}u; it++) {
    var sum = 0.0; var n = 0.0;
    for (var k = 0u; k < K; k++) { let over = sign(max(0.0, mem[at + k] - T)); sum += over * mem[at + k]; n += over; }
    T = sum / (n + f32(K) / ${f(M.APL_G)});
  }
  var firing = 0u;
  for (var k = 0u; k < K; k++) { let a = mem[at + k] - T; if (a > 0.0) { mem[at + k] = a; firing += 1u; } else { mem[at + k] = 0.0; } }
  return firing;
}
fn readout(at: u32, wAt: u32) -> f32 {
  let K = S.K; var v = 0.0;
  for (var k = 0u; k < K; k++) { v += (mem[wAt + k] - mem[wAt + K + k]) * mem[at + k]; }
  return v / (${f(M.KC_EXPECT)} * f32(K));
}
fn silence(at: u32) { for (var k = 0u; k < S.K; k++) { mem[at + k] = 0.0; } }
// gate.mjs decide, on the ant's own three numbers (n, mean, variance)
fn decide(base: u32, left: f32, right: f32) -> f32 {
  let p = 1.0 / (1.0 + exp(-max(-30.0, min(30.0, (right - left) / ${f(M.CO_TEMP)}))));
  let q = 1.0 - p; var h = 0.0;
  if (p > 0.0) { h -= p * log(p); }
  if (q > 0.0) { h -= q * log(q); }
  h = h / log(2.0);
  let n0 = ants[base + ${SIM.CO}u]; let mean0 = ants[base + ${SIM.CO + 1}u]; let v0 = ants[base + ${SIM.CO + 2}u];
  let thr = mean0 + ${f(M.CO_K)} * sqrt(max(v0, 0.0));
  let n1 = min(n0 + 1.0, ${f(M.CO_W)}); let d = h - mean0; let mean1 = mean0 + d / n1;
  ants[base + ${SIM.CO}u] = n1; ants[base + ${SIM.CO + 1}u] = mean1; ants[base + ${SIM.CO + 2}u] = v0 + (d * (h - mean1) - v0) / n1;
  return select(1.0, 0.0, h <= thr);
}
// colony.mjs place: the ant starts again in its nest
fn place(a: u32, base: u32) {
  let th = (hashU(S.key, a, 0u, 41u) * 2.0 - 1.0) * PI; let r = hashU(S.key, a, 1u, 41u) * (S.nest.z - 1.0);
  for (var i = 0u; i < 20u; i++) { ants[base + i] = 0.0; }
  let x = S.nest.x + r * cos(th * 3.1); let y = S.nest.y + r * sin(th * 3.1);
  ants[base] = x; ants[base + 1u] = y; ants[base + 2u] = th; ants[base + 6u] = -1.0; ants[base + 13u] = x; ants[base + 14u] = y;
  for (var i = 0u; i < ${WEDGES}u; i++) { ants[base + ${SIM.E}u + i] = 0.2 + 0.2 * cos(th - wedge(i)); ants[base + ${SIM.H}u + i] = REST; }
  for (var t = 0u; t < 60u; t++) { ringStep(base, 0.0, 0.0, 0.0); }
}
fn cellOf(x: f32, y: f32) -> u32 { return u32(floor(y)) * S.W + u32(floor(x)); }
fn tipOf(x: f32, y: f32, th: f32, side: f32) -> u32 {
  let tx = min(f32(S.W) - 1.0, max(0.0, floor(x + ${f(M.ANT_A)} * cos(th + side * ${f(M.ANT_ALPHA)}))));
  let ty = min(f32(S.H) - 1.0, max(0.0, floor(y + ${f(M.ANT_A)} * sin(th + side * ${f(M.ANT_ALPHA)}))));
  return u32(ty) * S.W + u32(tx);
}
fn script(wantP: f32, wantM: f32, noise: f32) -> f32 {
  let sum = wantP + wantM; let wander = ${f(M.SCR_WANDER)} * noise;
  if (sum > ${f(M.SCR_EPS)}) { return (${f(M.SCR_G)} * (wantP - wantM)) / sum + wander; }
  return wander;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let a = gid.x; if (a >= S.count) { return; }
  let b = a * ${SIM.ANT}u; let id = S.side * 65536u + a; let n = S.W * S.H; let K = S.K;
  let TB = S.side * ${SIM.SIDE}u;
  let scripted = (S.flags & 1u) != 0u; let noCX = (S.flags & 2u) != 0u; let noMB = (S.flags & 4u) != 0u; let fixedNoise = (S.flags & 8u) != 0u; let plastic = (S.flags & 16u) != 0u;
  if (ants[b + 7u] > 0.0) {
    ants[b + 7u] -= 1.0;
    if (ants[b + 7u] == 0.0) { place(a, b); }
    return;
  }
  var x = ants[b]; var y = ants[b + 1u]; var th = ants[b + 2u]; var laden = ants[b + 3u] == 1.0; var age = ants[b + 4u];
  var reward = 0.0; var punish = 0.0; var knocked = false; var grasped = false;
  let pend = ants[b + 6u];
  if (pend != -1.0) {
    if (prev[u32(pend) * 3u] == id) {
      grasped = true; atomicAdd(&tally[TB + ${TAL.pickups}], 1u);
      if (!scripted) {
        var c = 0.0; var s = 0.0;
        for (var i = 0u; i < ${WEDGES}u; i++) { let d = ants[b + ${SIM.H}u + i] - REST; c += d * cos(wedge(i)); s += d * sin(wedge(i)); }
        let k = ${WEDGES / 2}.0 * ${f(M.KAPPA)} * S.harmonic; let tx = ants[b + 13u] - x; let ty = ants[b + 14u] - y;
        atomicAdd(&tally[TB + ${TAL.hvN}], 1u); atomicAdd(&tally[TB + ${TAL.hvErr}], u32(length(vec2<f32>(c / k - tx, s / k - ty)) * 256.0)); atomicAdd(&tally[TB + ${TAL.hvDist}], u32(length(vec2<f32>(tx, ty)) * 256.0));
      }
    }
    ants[b + 6u] = -1.0;
  }
  var ci = cellOf(x, y);
  let foeHere = prev[ci * 3u + 2u - S.side]; let ownHere = prev[ci * 3u + 1u + S.side];
  if (foeHere > ownHere) { knocked = true; punish += S.rPun; }
  let dn = vec2<f32>(x - S.nest.x, y - S.nest.y);
  if (dot(dn, dn) < S.nest.z * S.nest.z) {
    if (laden) {
      laden = false; reward += S.rDel; atomicAdd(&tally[TB + ${TAL.delivered}], 1u);
      atomicAdd(&tally[TB + ${TAL.straight}], u32(max(0.0, length(vec2<f32>(ants[b + 11u] - S.nest.x, ants[b + 12u] - S.nest.y)) - S.nest.z) * 256.0));
      atomicAdd(&tally[TB + ${TAL.walked}], u32(ants[b + 5u] * 256.0));
    }
    for (var i = 0u; i < ${WEDGES}u; i++) { ants[b + ${SIM.H}u + i] = REST; }
    age = 0.0; ants[b + 13u] = x; ants[b + 14u] = y;
    atomicAdd(&tally[TB + ${TAL.home}], 1u);
  } else if (S.foe.w > 0.0) {
    let df = vec2<f32>(x - S.foe.x, y - S.foe.y);
    if (dot(df, df) < S.foe.z * S.foe.z) {
      atomicAdd(&tally[TB + ${TAL.away}], 1u);
      if (!laden) { if (S.foeStore > 0.0) { grasped = true; atomicAdd(&tally[TB + ${TAL.raids}], 1u); } }
    }
  }
  if (grasped) {
    laden = true; reward += S.rPick; age = 0.0; ants[b + 5u] = 0.0; ants[b + 11u] = x; ants[b + 12u] = y;
    for (var i = 0u; i < ${WEDGES}u; i++) { ants[b + ${SIM.GOAL}u + i] = ants[b + ${SIM.H}u + i]; }
    ants[b + 17u] = 1.0; ants[b + 18u] = 0.0; ants[b + 19u] += 1.0;
  }
  // sense
  let ip = tipOf(x, y, th, 1.0); let im = tipOf(x, y, th, -1.0);
  let fT = select(4u, 0u, S.side == 0u) * n; let fH = select(5u, 1u, S.side == 0u) * n; let fN = select(6u, 3u, S.side == 0u) * n;
  let rT = select(0u, 4u, S.side == 0u) * n; let rH = select(1u, 5u, S.side == 0u) * n; let fF = 2u * n;
  var oP = array<f32, 5>(fields[fT + ip], fields[fH + ip], fields[fF + ip], fields[fN + ip], fields[rT + ip] + fields[rH + ip]);
  var oM = array<f32, 5>(fields[fT + im], fields[fH + im], fields[fF + im], fields[fN + im], fields[rT + im] + fields[rH + im]);
  let sP = max(cells[ip * 4u + 2u], cells[ip * 4u]); let sM = max(cells[im * 4u + 2u], cells[im * 4u]);
  // think
  let n3 = tri(S.key, S.t, id, 3u);
  var turn = 0.0;
  if (scripted) {
    if (laden) { turn = script(oP[1] + oP[3], oM[1] + oM[3], S.wander * n3); } else { turn = script(oP[0] + oP[2], oM[0] + oM[2], S.wander * n3); }
  } else {
    let mb = a * 5u * K; let el = mb; let wAt = mb + K; let ap = mb + 3u * K; let am = mb + 4u * K;
    var vP = 0.0; var vM = 0.0; var fired = 0u; var smelt = 0u;
    if (!noMB) {
      var g: array<f32, ${M.LINES}>;
      if (glomeruli(oP, laden, &g) > 0u) { fired += kenyon(ap, &g); smelt += K; vP = readout(ap, wAt); } else { silence(ap); }
      if (glomeruli(oM, laden, &g) > 0u) { fired += kenyon(am, &g); smelt += K; vM = readout(am, wAt); } else { silence(am); }
    }
    let route = decide(b, vM, vP);
    let n1 = tri(S.key, S.t, id, 1u); let n2 = tri(S.key, S.t, id, 2u); let n4 = tri(S.key, S.t, id, 4u);
    var total = ringStep(b, ants[b + 9u] * (1.0 + ${f(M.EFF_NOISE)} * n1) + ${f(M.EFF_ADD)} * n4, th + ${f(M.SKY_NOISE)} * n2, S.day);
    if (noCX) { for (var i = 0u; i < ${WEDGES}u; i++) { ants[b + ${SIM.E}u + i] = 0.0; } total = 0.0; }
    if (total >= ${f(2 ** -10)}) {
      let mean = total / ${WEDGES}.0; let walked = ants[b + 10u];
      for (var i = 0u; i < ${WEDGES}u; i++) { ants[b + ${SIM.H}u + i] = min(1.0, max(0.0, ants[b + ${SIM.H}u + i] + ${f(M.KAPPA)} * walked * (1.0 - ants[b + ${SIM.E}u + i] / mean))); }
    }
    var vector = 0.0; var atEnd = false;
    if (laden) { vector = steer(b, false); }
    else if (ants[b + 17u] == 1.0) {
      vector = steer(b, true);
      var gp = 0.0; for (var i = 0u; i < ${WEDGES}u; i++) { gp = max(gp, abs(ants[b + ${SIM.H}u + i] - ants[b + ${SIM.GOAL}u + i])); }
      if (gp < ${f(M.GAP_EPS)}) { atEnd = true; }
    } else if (age > ${f(M.BOUT)}) { vector = steer(b, false); }
    var search = ${f(M.NOISE_LO)};
    if (route == 1.0) { search = ${f(M.NOISE_HI)}; }
    if (fixedNoise) { search = ${f(0.5 * (M.NOISE_LO + M.NOISE_HI))}; }
    turn = vector + ${f(M.G_MB)} * (vP - vM) + search * S.wander * n3;
    if (plastic) {
      for (var k = 0u; k < K; k++) { mem[el + k] = ${f(M.EL_DECAY)} * mem[el + k] + 0.5 * (mem[ap + k] + mem[am + k]); }
      var broken = 0.0; if (reward == 0.0) { broken = ${f(M.OMIT)} * max(0.0, 0.5 * (vP + vM)); }
      let r = max(0.0, reward); let p = max(0.0, punish + broken);
      if (r > 0.0) { for (var k = 0u; k < K; k++) { if (mem[el + k] > 0.0) { mem[wAt + K + k] = max(${f(M.W_MIN)}, mem[wAt + K + k] * (1.0 - min(${f(M.DEPRESS_MAX)}, ${f(M.ETA)} * r * mem[el + k]))); } } }
      if (p > 0.0) { for (var k = 0u; k < K; k++) { if (mem[el + k] > 0.0) { mem[wAt + k] = max(${f(M.W_MIN)}, mem[wAt + k] * (1.0 - min(${f(M.DEPRESS_MAX)}, ${f(M.ETA)} * p * mem[el + k]))); } } }
      if ((S.t + a) % ${M.RECOVER_EVERY}u == 0u) { for (var k = 0u; k < 2u * K; k++) { mem[wAt + k] += ${f(M.RECOVER)} * (${f(M.W0)} - mem[wAt + k]); } }
    }
    ants[b + ${SIM.VAL}u] = vP; ants[b + ${SIM.VAL + 1}u] = vM; ants[b + 15u] = route;
    atomicAdd(&tally[TB + ${TAL.kcFired}], fired); atomicAdd(&tally[TB + ${TAL.kcCells}], smelt); atomicAdd(&tally[TB + ${TAL.routed}], u32(route));
    if (atEnd) { ants[b + 18u] += 1.0; if (ants[b + 18u] > ${f(M.GIVE_FRAMES)}) { ants[b + 17u] = 0.0; } }
  }
  turn -= ${f(M.G_TOUCH)} * (sP - sM);
  if (ants[b + 16u] == 1.0) { turn = select(-${f(M.OMEGA_MAX)}, ${f(M.OMEGA_MAX)}, tri(S.key, S.t >> 5u, id, 5u) > 0.0); }
  if (S.held == i32(a) && S.side == 0u) { turn = S.heldTurn; }
  turn = min(${f(M.OMEGA_MAX)}, max(-${f(M.OMEGA_MAX)}, turn));
  th += turn;
  if (th > PI) { th -= 2.0 * PI; } else if (th < -PI) { th += 2.0 * PI; }
  var stride = ${f(M.V0)} * S.speed * (1.0 - S.slow) * (1.0 - 0.7 * min(1.0, fields[7u * n + ci]));
  var moved = 0.0; var blocked = 1.0;
  let ni = cellOf(x + stride * cos(th), y + stride * sin(th));
  if (cells[ni * 4u + 2u] == 0.0) {
    atomicAdd(&acc[ni * ${SIM.ACC}u + 5u + S.side], 1u);
    stride = stride * (1.0 - ${f(M.DRAG)} * min(1.0, cells[ni * 4u]));
    x += stride * cos(th); y += stride * sin(th); moved = stride; blocked = 0.0;
  }
  ci = cellOf(x, y);
  if (!laden) { if (!knocked) { if (cells[ci * 4u + 3u] > 0.0) { atomicMin(&acc[ci * ${SIM.ACC}u + 10u], id); ants[b + 6u] = f32(ci); } } }
  let lay = u32(floor(${f(M.DEP_UNIT * M.DEP)} * S.deposit / (1.0 + age / ${f(M.DEP_TAU)}) + 0.5));
  if (laden) { atomicAdd(&acc[ci * ${SIM.ACC}u + S.side * 2u], lay); atomicAdd(&acc[ci * ${SIM.ACC}u + 4u], 1u); }
  else if (scripted) { atomicAdd(&acc[ci * ${SIM.ACC}u + S.side * 2u + 1u], lay); }
  atomicAdd(&acc[ci * ${SIM.ACC}u + 8u + S.side], 1u);
  if (knocked) {
    if (laden) { atomicAdd(&acc[ci * ${SIM.ACC}u + 7u], 1u); laden = false; }
    ants[b + 7u] = 300.0; atomicAdd(&tally[TB + ${TAL.knocked}], 1u);
  }
  ants[b] = x; ants[b + 1u] = y; ants[b + 2u] = th; ants[b + 3u] = select(0.0, 1.0, laden); ants[b + 4u] = age + 1.0;
  ants[b + 5u] += moved; ants[b + 8u] += moved; ants[b + 9u] = turn; ants[b + 10u] = moved; ants[b + 16u] = blocked;
  atomicAdd(&tally[TB + ${TAL.steps}], 1u);
}`;
  // the tank pass: world.mjs fieldPass, first loop — soil dug, grain taken by the winning claim, grain dropped, who stood where
  const tank = `${common}
@group(0) @binding(0) var<uniform> S: Sim;
@group(0) @binding(1) var<storage, read_write> cells: array<f32>;
@group(0) @binding(2) var<storage, read_write> prev: array<u32>;
@group(0) @binding(3) var<storage, read_write> acc: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> tally: array<atomic<u32>>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x; if (i >= S.W * S.H) { return; }
  let c = i * 4u; let a = i * ${SIM.ACC}u; let TB = 0u;
  let digging = (f32(atomicExchange(&acc[a + 5u], 0u)) * S.digA + f32(atomicExchange(&acc[a + 6u], 0u)) * S.digB) * ${f(M.DIG)};
  let took = min(cells[c], digging * (1.4 - cells[c + 1u]));
  cells[c] -= took; atomicAdd(&tally[TB + ${TAL.dug}], u32(took * 256.0));
  let claim = atomicExchange(&acc[a + 10u], NONE);
  prev[i * 3u] = claim;
  if (claim != NONE) { cells[c + 3u] -= 1.0; atomicAdd(&tally[TB + ${TAL.taken}], 1u); }
  cells[c + 3u] += f32(atomicExchange(&acc[a + 7u], 0u));
  prev[i * 3u + 1u] = atomicExchange(&acc[a + 8u], 0u); prev[i * 3u + 2u] = atomicExchange(&acc[a + 9u], 0u);
}`;
  // the field pass: world.mjs fieldPass, the rest — seven odours and the water, every cell from the tank as it stood
  const DIFF = [M.TRAIL_D, M.HOME_D, M.FOOD_D, M.NEST_D, M.TRAIL_D, M.HOME_D, M.NEST_D];
  const field = `${common}
@group(0) @binding(0) var<uniform> S: Sim;
@group(0) @binding(1) var<storage, read> cells: array<f32>;
@group(0) @binding(2) var<storage, read> src: array<f32>;
@group(0) @binding(3) var<storage, read_write> dst: array<f32>;
@group(0) @binding(4) var<storage, read_write> acc: array<atomic<u32>>;
fn open(i: u32) -> f32 { return (1.0 - cells[i * 4u + 2u]) * (1.0 - ${f(1 - M.SOIL_PERM)} * cells[i * 4u]); }
fn dry(i: u32) -> f32 { return (1.0 - cells[i * 4u + 2u]) * select(1.0, 0.0, cells[i * 4u] >= 0.5); }
// the water in a cell as the flow sees it: what was there, plus this frame's rain on the open ground line
fn wat(i: u32, n: u32) -> f32 { return src[7u * n + i] + select(0.0, 0.05 * S.rain * dry(i), i / S.W == S.ground - 1u); }
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x; let n = S.W * S.H; if (i >= n) { return; }
  let a = i * ${SIM.ACC}u;
  var deps = array<f32, 4>(f32(atomicExchange(&acc[a], 0u)), f32(atomicExchange(&acc[a + 1u], 0u)), f32(atomicExchange(&acc[a + 2u], 0u)), f32(atomicExchange(&acc[a + 3u], 0u)));
  let wake = f32(atomicExchange(&acc[a + 4u], 0u));
  if (i < S.W || i >= n - S.W) { for (var k = 0u; k < 8u; k++) { dst[k * n + i] = 0.0; } return; }
  let o = open(i);
  let pl = min(open(i - 1u), o); let pr = min(o, open(i + 1u)); let pu = min(open(i - S.W), o); let pd = min(o, open(i + S.W));
  var D = array<f32, 7>(${DIFF.map(f).join(', ')});
  var keep = array<f32, 7>(1.0 - S.decayT, 1.0 - S.decayT, ${f(1 - M.FOOD_DECAY)}, ${f(1 - M.NEST_DECAY)}, 1.0 - S.decayT, 1.0 - S.decayT, ${f(1 - M.NEST_DECAY)});
  var plane = array<i32, 7>(0, 1, -1, -1, 2, 3, -1);
  let x = f32(i % S.W); let y = f32(i / S.W); let rock = cells[i * 4u + 2u];
  let wash = 1.0 - 0.5 * min(1.0, src[7u * n + i]);
  for (var k = 0u; k < 7u; k++) {
    let p = k * n; let c = src[p + i];
    var v = (c + D[k] * (pl * (src[p + i - 1u] - c) + pr * (src[p + i + 1u] - c) + pu * (src[p + i - S.W] - c) + pd * (src[p + i + S.W] - c))) * keep[k];
    if (plane[k] >= 0) { v += deps[plane[k]] / ${f(M.DEP_UNIT)}; }
    if (k == 2u) { v += ${f(M.FOOD_SRC)} * (cells[i * 4u + 3u] + wake); }
    v *= wash;
    v = v * sign(max(0.0, v - ${f(2 ** -20)}));
    if (k == 3u && S.hasA > 0.0) { let d = vec2<f32>(x - S.nest.x, y - S.nest.y); if (dot(d, d) <= S.nest.z * S.nest.z) { v += ${f(M.NEST_SRC)} * (1.0 - rock); } }
    if (k == 6u && S.hasB > 0.0) { let d = vec2<f32>(x - S.nestB.x, y - S.nestB.y); if (dot(d, d) <= S.nestBr * S.nestBr) { v += ${f(M.NEST_SRC)} * (1.0 - rock); } }
    dst[p + i] = v;
  }
  let w = wat(i, n); let wd = wat(i + S.W, n); let wu = wat(i - S.W, n); let wr = wat(i + 1u, n); let wl = wat(i - 1u, n);
  let me = dry(i);
  let down = me * dry(i + S.W) * 0.6 * min(w, 1.0 - wd); let inflow = dry(i - S.W) * me * 0.6 * min(wu, 1.0 - w);
  let right = me * dry(i + 1u) * 0.2 * (w - wr); let left = dry(i - 1u) * me * 0.2 * (wl - w);
  let nw = min(1.0, me * (w - down + inflow - right + left) * 0.998);
  dst[7u * n + i] = nw * sign(max(0.0, nw - ${f(2 ** -13)}));
}`;
  const edit = `${common}
struct Op { kind: f32, cx: f32, cy: f32, rx: f32, ry: f32, amount: f32, p0: f32, p1: f32 };
struct Edits { count: u32, W: u32, H: u32, pad: u32, nestA: vec4<f32>, nestB: vec4<f32>, ops: array<Op, 8> };
@group(0) @binding(0) var<uniform> E: Edits;
@group(0) @binding(1) var<storage, read_write> cells: array<f32>;
@group(0) @binding(2) var<storage, read_write> fields: array<f32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x; let n = E.W * E.H; if (i >= n) { return; }
  let xi = i % E.W; let yi = i / E.W;
  if (xi == 0u || yi == 0u || xi == E.W - 1u || yi == E.H - 1u) { return; }           // the frame is never touched
  let x = f32(xi); let y = f32(yi); let c = i * 4u;
  for (var k = 0u; k < E.count; k++) {
    let op = E.ops[k]; let d = vec2<f32>(x - op.cx, y - op.cy);
    if (op.kind == 1.0) { let u = d.x / op.rx; let v = d.y / op.ry; if (u * u + v * v <= 1.0) { if (cells[c] > 0.0) { cells[c] = 0.0; } } }
    if (op.kind == 2.0) { if (dot(d, d) <= op.rx * op.rx) { if (cells[c + 2u] == 0.0) { cells[c + 3u] += max(0.0, floor(op.amount)); } } }
    if (op.kind == 3.0) {
      if (dot(d, d) <= op.rx * op.rx && cells[c + 2u] == 0.0) {
        var free = true;
        if (E.nestA.w > 0.0) { let q = vec2<f32>(x - E.nestA.x, y - E.nestA.y); if (dot(q, q) < (E.nestA.z + 1.0) * (E.nestA.z + 1.0)) { free = false; } }
        if (E.nestB.w > 0.0) { let q = vec2<f32>(x - E.nestB.x, y - E.nestB.y); if (dot(q, q) < (E.nestB.z + 1.0) * (E.nestB.z + 1.0)) { free = false; } }
        if (free) { cells[c + 2u] = 1.0; cells[c] = 0.0; cells[c + 3u] = 0.0; for (var p = 0u; p < 8u; p++) { fields[p * n + i] = 0.0; } }
      }
    }
    if (op.kind == 4.0) { if (dot(d, d) <= op.rx * op.rx) { cells[c + 2u] = 0.0; } }
  }
}`;
  return { ants, tank, field, edit };
}

// makeGpuSim(device, kernels, spec) → the colony on the GPU. spec: { world, own, rival } from the kernels (the world and
// the colonies as the kernel made them); the buffers are filled from them and can be read back into them.
const PIPES = new WeakMap();            // per device: the four compiled passes, by their text (compiling is the slow part of growing a colony)
async function makeGpuSim(device, KERNELS, spec) {
  const { MODEL, WEDGES, B } = KERNELS, src = simWGSL(MODEL, WEDGES), U = GPUBufferUsage, text = src.ants + src.tank + src.field + src.edit;
  let made = PIPES.get(device);
  if (!made) { made = new Map(); PIPES.set(device, made); }
  let pipe = made.get(text);
  if (!pipe) {
    const mods = {};
    for (const k of ['ants', 'tank', 'field', 'edit']) {
      mods[k] = device.createShaderModule({ code: src[k] });
      const info = await mods[k].getCompilationInfo();
      const bad = info.messages.filter((m) => m.type === 'error');
      if (bad.length) return { ok: false, why: `the ${k} shader did not compile: ${bad[0].message} (line ${bad[0].lineNum})` };
    }
    pipe = {};
    for (const k of ['ants', 'tank', 'field', 'edit']) pipe[k] = await device.createComputePipelineAsync({ layout: 'auto', compute: { module: mods[k], entryPoint: 'main' } });
    made.set(text, pipe);
  }
  const world = spec.world, n = world.n, K = spec.own.K;
  const buf = (floats, usage, kind = 4) => device.createBuffer({ size: Math.max(16, Math.ceil((floats * kind) / 16) * 16), usage });
  const rw = U.STORAGE | U.COPY_DST | U.COPY_SRC;
  const side = (col) => (col ? { col, ants: buf(col.N * SIM.ANT, rw), mem: buf(col.N * 5 * col.K, rw), wire: buf(WEDGES * WEDGES + col.K * 7, rw), uni: device.createBuffer({ size: 192, usage: U.UNIFORM | U.COPY_DST }) } : null);
  const G = {
    cells: buf(n * SIM.CELL, rw), fields: [buf(n * SIM.PLANES, rw), buf(n * SIM.PLANES, rw)], prev: buf(n * 3, rw), acc: buf(n * SIM.ACC, rw), tally: buf(SIM.TALLY, rw),
    tallyRead: device.createBuffer({ size: SIM.TALLY * 4, usage: U.MAP_READ | U.COPY_DST }), uniField: device.createBuffer({ size: 192, usage: U.UNIFORM | U.COPY_DST }), uniEdit: device.createBuffer({ size: 304, usage: U.UNIFORM | U.COPY_DST }),
    antRead: device.createBuffer({ size: SIM.ANT * 4, usage: U.MAP_READ | U.COPY_DST }),
    own: side(spec.own), rival: side(spec.rival), flip: 0, frame: 0,
  };
  const pack = {
    cells: () => { const a = new Float32Array(n * SIM.CELL); for (let i = 0; i < n; i++) { a[i * 4] = world.soil[i]; a[i * 4 + 1] = world.hard[i]; a[i * 4 + 2] = world.rock[i]; a[i * 4 + 3] = world.grain[i]; } return a; },
    fields: () => { const a = new Float32Array(n * SIM.PLANES); a.set(world.f.subarray(0, 7 * n)); a.set(world.water, 7 * n); return a; },
    prev: () => { const a = new Uint32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = world.winner[i] >>> 0; a[i * 3 + 1] = world.presPrev[i]; a[i * 3 + 2] = world.presPrev[n + i]; } return a; },
    acc: () => { const a = new Uint32Array(n * SIM.ACC); for (let i = 0; i < n; i++) { for (let p = 0; p < 4; p++) a[i * 12 + p] = Math.round(world.dep[p * n + i] * MODEL.DEP_UNIT); a[i * 12 + 4] = world.wake[i]; a[i * 12 + 7] = world.drop[i]; a[i * 12 + 8] = world.pres[i]; a[i * 12 + 9] = world.pres[n + i]; a[i * 12 + 10] = world.claim[i] >>> 0; } return a; },
    ants: (col) => { const a = new Float32Array(col.N * SIM.ANT); for (let i = 0; i < col.N; i++) { const o = i * SIM.ANT; a.set(col.body.subarray(i * B.SIZE, (i + 1) * B.SIZE), o); a.set(col.v[i].e, o + SIM.E); a.set(col.v[i].h, o + SIM.H); a.set(col.v[i].goal, o + SIM.GOAL); a.set(col.v[i].co, o + SIM.CO); a[o + SIM.VAL] = col.val[i * 2]; a[o + SIM.VAL + 1] = col.val[i * 2 + 1]; } return a; },
    mem: (col) => { const a = new Float32Array(col.N * 5 * col.K), k = col.K; for (let i = 0; i < col.N; i++) { a.set(col.v[i].el, i * 5 * k); a.set(col.v[i].w, i * 5 * k + k); a.set(col.v[i].ap, i * 5 * k + 3 * k); a.set(col.v[i].am, i * 5 * k + 4 * k); } return a; },
    wire: (col) => { const a = new Float32Array(WEDGES * WEDGES + col.K * 7); a.set(col.ringW); for (let i = 0; i < col.K * 7; i++) a[WEDGES * WEDGES + i] = col.claws[i]; return a; },
  };
  // upload(): the kernel's world and colonies → the GPU
  const upload = () => {
    device.queue.writeBuffer(G.cells, 0, pack.cells()); device.queue.writeBuffer(G.fields[G.flip], 0, pack.fields()); device.queue.writeBuffer(G.prev, 0, pack.prev()); device.queue.writeBuffer(G.acc, 0, pack.acc());
    for (const s of [G.own, G.rival]) if (s) { device.queue.writeBuffer(s.ants, 0, pack.ants(s.col)); device.queue.writeBuffer(s.mem, 0, pack.mem(s.col)); device.queue.writeBuffer(s.wire, 0, pack.wire(s.col)); }
  };
  upload();
  const groups = {};
  const bind = () => {
    for (const [name, s] of [['own', G.own], ['rival', G.rival]]) if (s) for (const flip of [0, 1]) groups[name + flip] = device.createBindGroup({ layout: pipe.ants.getBindGroupLayout(0), entries: [s.uni, s.ants, s.mem, s.wire, G.cells, G.fields[flip], G.prev, G.acc, G.tally].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
    groups.tank = device.createBindGroup({ layout: pipe.tank.getBindGroupLayout(0), entries: [G.uniField, G.cells, G.prev, G.acc, G.tally].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
    for (const flip of [0, 1]) groups['edit' + flip] = device.createBindGroup({ layout: pipe.edit.getBindGroupLayout(0), entries: [G.uniEdit, G.cells, G.fields[flip]].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
    for (const flip of [0, 1]) groups['field' + flip] = device.createBindGroup({ layout: pipe.field.getBindGroupLayout(0), entries: [G.uniField, G.cells, G.fields[flip], G.fields[1 - flip], G.acc].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
  };
  bind();
  const flagsOf = (c) => (c.scripted ? 1 : 0) | (c.noCX ? 2 : 0) | (c.noMB ? 4 : 0) | (c.fixedNoise ? 8 : 0) | (c.plastic ? 16 : 0);
  const uniform = (col, t, env) => {
    const ab = new ArrayBuffer(192), u = new Uint32Array(ab), fl = new Float32Array(ab), i32 = new Int32Array(ab), e = env || {}, tr = col ? col.genome.traits : { speed: 1, deposit: 1, wander: 1, dig: 1 };
    const sd = col ? col.side : 0, nest = world.nest[sd], foe = world.nest[1 - sd], A = world.nest[0], Bn = world.nest[1];
    u[0] = t; u[1] = col ? col.N : 0; u[2] = col ? col.K : K; u[3] = sd; u[4] = col ? col.key : 0; u[5] = world.W; u[6] = world.H; u[7] = col ? flagsOf(col) : 0;
    fl[8] = tr.speed; fl[9] = tr.deposit; fl[10] = tr.wander; fl[11] = tr.dig;
    if (nest) { fl[12] = nest.x; fl[13] = nest.y; fl[14] = nest.r; fl[15] = 1; }
    if (foe) { fl[16] = foe.x; fl[17] = foe.y; fl[18] = foe.r; fl[19] = 1; }
    const dose = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : d);
    fl[20] = Math.min(1, dose(e.daylight, 1)); fl[21] = dose(e.rPickup, MODEL.R_PICKUP); fl[22] = dose(e.rDeliver, MODEL.R_DELIVER); fl[23] = dose(e.rPunish, MODEL.R_PUNISH);
    fl[24] = Math.min(0.9, dose(e.slow, 0)); fl[25] = dose(sd === 0 ? e.foeStore : e.ownStore, 0);
    i32[26] = sd === 0 && e.seized && typeof e.seized.turn === 'number' && Number.isFinite(e.seized.turn) ? e.seized.ant : -1; fl[27] = e.seized ? +e.seized.turn || 0 : 0;
    fl[28] = col ? col.harmonic : 1; u[29] = world.ground; fl[30] = G.own ? G.own.col.genome.traits.dig : 1; fl[31] = G.rival ? G.rival.col.genome.traits.dig : 1;
    fl[32] = typeof e.trailDecay === 'number' && Number.isFinite(e.trailDecay) ? Math.min(0.999, Math.max(0, e.trailDecay)) : KERNELS.decayPerFrame(KERNELS.ANATOMY.TRAIL_HALF_LIFE_S);
    fl[33] = typeof e.rain === 'number' && Number.isFinite(e.rain) ? Math.min(1, Math.max(0, e.rain)) : 0;
    if (Bn) { fl[34] = Bn.x; fl[35] = Bn.y; fl[36] = Bn.r; fl[38] = 1; }
    if (A) fl[37] = 1;
    return ab;
  };
  // the field pass's uniform always describes nest A in .nest, whoever is being stepped
  const fieldUniform = (t, env) => uniform(null, t, env);       // with no colony named, .nest is nest A
  // step(env) → one frame, queued. env as kernel stepAnts takes it, plus trailDecay, rain, ownStore (the player's larder, for the rival's raids)
  const step = (env) => {
    const t = G.frame;
    if (G.own) device.queue.writeBuffer(G.own.uni, 0, uniform(G.own.col, t, env));
    if (G.rival) device.queue.writeBuffer(G.rival.uni, 0, uniform(G.rival.col, t, env));
    device.queue.writeBuffer(G.uniField, 0, fieldUniform(t, env));
    const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
    pass.setPipeline(pipe.ants);
    for (const name of ['own', 'rival']) { const s = G[name]; if (!s) continue; pass.setBindGroup(0, groups[name + G.flip]); pass.dispatchWorkgroups(Math.ceil(s.col.N / 64)); }
    pass.setPipeline(pipe.tank); pass.setBindGroup(0, groups.tank); pass.dispatchWorkgroups(Math.ceil(n / 64));
    pass.setPipeline(pipe.field); pass.setBindGroup(0, groups['field' + G.flip]); pass.dispatchWorkgroups(Math.ceil(n / 64));
    pass.end();
    device.queue.submit([enc.finish()]);
    G.flip = 1 - G.flip; G.frame += 1;
  };
  // readTally() → the running counts, as numbers (lengths back in cells). A promise: the GPU answers a frame or two late.
  let reading = null;
  const readTally = () => {
    if (reading) return reading;
    const enc = device.createCommandEncoder(); enc.copyBufferToBuffer(G.tally, 0, G.tallyRead, 0, SIM.TALLY * 4); device.queue.submit([enc.finish()]);
    reading = G.tallyRead.mapAsync(GPUMapMode.READ).then(() => {
      const u = new Uint32Array(G.tallyRead.getMappedRange().slice(0)); G.tallyRead.unmap(); reading = null;
      const side = (at) => { const out = {}; for (const [k, i] of Object.entries(TAL)) out[k] = u[at + i]; for (const k of ['straight', 'walked', 'hvErr', 'hvDist', 'dug']) out[k] /= 256; return out; };
      return { own: side(0), rival: side(SIM.SIDE) };
    });
    return reading;
  };
  const fetch = async (buffer, bytes, Kind) => {
    const r = device.createBuffer({ size: Math.ceil(bytes / 4) * 4, usage: U.MAP_READ | U.COPY_DST }), enc = device.createCommandEncoder();
    enc.copyBufferToBuffer(buffer, 0, r, 0, Math.ceil(bytes / 4) * 4); device.queue.submit([enc.finish()]);
    await r.mapAsync(GPUMapMode.READ); const a = new Kind(r.getMappedRange().slice(0)); r.unmap(); r.destroy(); return a;
  };
  // download() → the GPU's tank and colonies written back into the kernel's world and colonies (for saving, resizing, checking)
  const download = async () => {
    const cells = await fetch(G.cells, n * SIM.CELL * 4, Float32Array), fl = await fetch(G.fields[G.flip], n * SIM.PLANES * 4, Float32Array), pv = await fetch(G.prev, n * 12, Uint32Array), ac = await fetch(G.acc, n * SIM.ACC * 4, Uint32Array);
    for (let i = 0; i < n; i++) { world.soil[i] = cells[i * 4]; world.hard[i] = cells[i * 4 + 1]; world.rock[i] = cells[i * 4 + 2]; world.grain[i] = cells[i * 4 + 3]; world.winner[i] = pv[i * 3] | 0; world.presPrev[i] = pv[i * 3 + 1]; world.presPrev[n + i] = pv[i * 3 + 2]; }
    world.f.set(fl.subarray(0, 7 * n)); world.water.set(fl.subarray(7 * n, 8 * n)); let wet = 0; for (let i = 0; i < n; i++) wet += world.water[i]; world.wet = wet;
    for (let i = 0; i < n; i++) { for (let p = 0; p < 4; p++) world.dep[p * n + i] = ac[i * 12 + p] / MODEL.DEP_UNIT; world.wake[i] = ac[i * 12 + 4]; world.drop[i] = ac[i * 12 + 7]; world.pres[i] = ac[i * 12 + 8]; world.pres[n + i] = ac[i * 12 + 9]; world.claim[i] = ac[i * 12 + 10] | 0; world.dig[i] = 0; }
    for (const s of [G.own, G.rival]) {
      if (!s) continue;
      const col = s.col, a = await fetch(s.ants, col.N * SIM.ANT * 4, Float32Array), m = await fetch(s.mem, col.N * 5 * col.K * 4, Float32Array), k = col.K;
      for (let i = 0; i < col.N; i++) { const o = i * SIM.ANT; col.body.set(a.subarray(o, o + B.SIZE), i * B.SIZE); col.v[i].e.set(a.subarray(o + SIM.E, o + SIM.E + WEDGES)); col.v[i].h.set(a.subarray(o + SIM.H, o + SIM.H + WEDGES)); col.v[i].goal.set(a.subarray(o + SIM.GOAL, o + SIM.GOAL + WEDGES)); col.v[i].co.set(a.subarray(o + SIM.CO, o + SIM.CO + 3)); col.val[i * 2] = a[o + SIM.VAL]; col.val[i * 2 + 1] = a[o + SIM.VAL + 1];
        col.v[i].el.set(m.subarray(i * 5 * k, i * 5 * k + k)); col.v[i].w.set(m.subarray(i * 5 * k + k, i * 5 * k + 3 * k)); col.v[i].ap.set(m.subarray(i * 5 * k + 3 * k, i * 5 * k + 4 * k)); col.v[i].am.set(m.subarray(i * 5 * k + 4 * k, i * 5 * k + 5 * k)); }
    }
  };
  // edit(ops) → the player's hand on the tank, applied before the next frame. ops: up to 8 of { kind: 'carve' | 'grain' | 'rock' | 'unrock', x, y, rx, ry, amount }
  const KIND = { carve: 1, grain: 2, rock: 3, unrock: 4 };
  const edit = (ops) => {
    const list = (Array.isArray(ops) ? ops : []).slice(0, 8), ab = new ArrayBuffer(304), u = new Uint32Array(ab), fl = new Float32Array(ab), A = world.nest[0], Bn = world.nest[1];
    u[0] = list.length; u[1] = world.W; u[2] = world.H;
    if (A) fl.set([A.x, A.y, A.r, 1], 4); if (Bn) fl.set([Bn.x, Bn.y, Bn.r, 1], 8);
    list.forEach((o, k) => fl.set([KIND[o.kind] || 0, o.x, o.y, o.rx, o.ry === undefined ? o.rx : o.ry, o.amount || 0, 0, 0], 12 + k * 8));
    device.queue.writeBuffer(G.uniEdit, 0, ab);
    const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
    pass.setPipeline(pipe.edit); pass.setBindGroup(0, groups['edit' + G.flip]); pass.dispatchWorkgroups(Math.ceil(n / 64)); pass.end();
    device.queue.submit([enc.finish()]);
  };
  // readAnt(i) → one ant's 80 numbers, a frame or two late; readBodies() → every ant's record, for finding the one under the pointer
  let antBusy = null;
  const readAnt = (i) => {
    if (antBusy) return antBusy;
    const enc = device.createCommandEncoder(); enc.copyBufferToBuffer(G.own.ants, Math.max(0, Math.min(G.own.col.N - 1, i | 0)) * SIM.ANT * 4, G.antRead, 0, SIM.ANT * 4); device.queue.submit([enc.finish()]);
    antBusy = G.antRead.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(G.antRead.getMappedRange().slice(0)); G.antRead.unmap(); antBusy = null; return a; });
    return antBusy;
  };
  const readBodies = () => fetch(G.own.ants, G.own.col.N * SIM.ANT * 4, Float32Array);
  const destroy = () => { for (const b of [G.cells, ...G.fields, G.prev, G.acc, G.tally, G.tallyRead, G.uniField, G.uniEdit, G.antRead]) b.destroy(); for (const s of [G.own, G.rival]) if (s) for (const b of [s.ants, s.mem, s.wire, s.uni]) b.destroy(); };
  return { ok: true, G, step, readTally, readAnt, readBodies, edit, download, upload, destroy, source: src, get frame() { return G.frame; }, set frame(v) { G.frame = v; } };
}
