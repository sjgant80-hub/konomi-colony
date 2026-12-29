// game.js — THE GAME. The player is the colony's mind: where the queen digs, where grain falls, what the mushroom body is
// rewarded for, and, with one ant seized, where its legs go. This file is the I/O shell: canvas, pointer, keys, sound,
// files. It holds no rule of the simulation. Every frame is the gated kernels' frame, run on the GPU (page/sim-gpu.js,
// held to the kernels value by value) or, where there is no WebGPU, by the kernels themselves.
const { MODEL, ANATOMY, decayPerFrame } = KN.params;
const WEDGES = KN.ring.N, B = KN.colony.B, LEVELS = KN.expand.LEVELS, DAY = KN.sky.DAY;
const KERNELS = { MODEL, ANATOMY, decayPerFrame, WEDGES, B };
const $ = (id) => document.getElementById(id);
const RECORD = (() => { try { return JSON.parse($('record').textContent); } catch { return {}; } })();
const enc = new TextEncoder();
const fmt = (n) => Math.round(n).toLocaleString('en-GB');
const RIVAL_AT = 3000, FOOD_EVERY = KN.score.FOOD_EVERY, CURVE_EVERY = 250;

// ---------------------------------------------------------------------------------------------- the two ways to run it
async function gpuBackend(device, canvas) {
  const render = await makeGpuRender(device, canvas, KERNELS);
  if (!render.ok) return { ok: false, why: render.why };
  // the buffers that hold what changes from frame to frame, the running counts among them (the wiring is the genome's, and is
  // laid again when a colony is built)
  const held = (S) => [['cells', S.cells], ['field', S.fields[S.flip]], ['prev', S.prev], ['acc', S.acc], ['tally', S.tally], ...[['own', S.own], ['rival', S.rival]].flatMap(([k, s]) => (s ? [[k + '.ants', s.ants], [k + '.mem', s.mem]] : []))];
  let sim = null;
  return {
    ok: true, kind: 'gpu', render,
    // the new colony is made and looked at before the old one is let go, so no frame is ever drawn from buffers that are gone
    async build(world, own, rival, frame) { const old = sim, next = await makeGpuSim(device, KERNELS, { world, own, rival }); if (!next.ok) throw new Error(next.why); next.frame = frame || 0; sim = next; render.attach(sim); if (old) { await device.queue.onSubmittedWorkDone(); old.destroy(); } },
    step: (env) => sim.step(env), get frame() { return sim.frame; },
    tally: () => sim.readTally(), ant: (i) => sim.readAnt(i), bodies: () => sim.readBodies(), sync: () => sim.download(),
    edit(world, op) {
      if (op.kind !== 'nest') return sim.edit([op]);
      KN.world.setNest(world, op.side, op.x, op.y, op.rx); const n = world.nest[op.side];
      sim.edit([{ kind: 'unrock', x: n.x, y: n.y, rx: n.r + 1 }, { kind: 'carve', x: n.x, y: n.y, rx: n.r, ry: n.r }]);
    },
    draw: (v) => render.draw(v), quality: (q) => render.setQuality(q), idle: () => device.queue.onSubmittedWorkDone(),
    // snapshot(): every number the simulation holds, copied on the GPU at one instant (one submit) and read back while the game
    // goes on. restore(parts): those numbers written into a colony just built from the same tank and the same ants.
    snapshot() {
      const frame = sim.frame, list = held(sim.G), enc = device.createCommandEncoder();
      const stage = list.map(([, b]) => device.createBuffer({ size: b.size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }));
      list.forEach(([, b], i) => enc.copyBufferToBuffer(b, 0, stage[i], 0, b.size)); device.queue.submit([enc.finish()]);
      return Promise.all(stage.map((r) => r.mapAsync(GPUMapMode.READ))).then(() => ({ frame, parts: list.map(([k], i) => { const a = stage[i].getMappedRange().slice(0); stage[i].unmap(); stage[i].destroy(); return [k, a]; }) }));
    },
    restore(parts) { const at = new Map(held(sim.G)); for (const [k, a] of parts) { const b = at.get(k); if (!b || b.size !== a.byteLength) throw new Error('the copy is of another colony'); device.queue.writeBuffer(b, 0, a); } },
  };
}
function cpuBackend(canvas) {
  const render = makeGlRender(canvas, KERNELS);
  if (!render.ok) return { ok: false, why: render.why };
  let world = null, own = null, rival = null, frame = 0;
  const T = { own: {}, rival: {} }, hv = { n: 0, err: 0, dist: 0 }, log = [];
  return {
    ok: true, kind: 'cpu', render,
    async build(w, o, r, f) { world = w; own = o; rival = r; frame = f || 0; render.attach(w, o, r); },
    step(env) {
      log.length = 0;
      KN.colony.stepAnts(own, world, frame, env, T.own, log);
      for (const e of log) { hv.n += 1; hv.err += e.err; hv.dist += e.dist; }
      if (rival) KN.colony.stepAnts(rival, world, frame, { ...env, foeStore: env.ownStore, seized: null }, T.rival, null);
      KN.world.fieldPass(world, env); frame += 1;
    },
    get frame() { return frame; },
    tally: async () => ({ own: { ...T.own, hvN: hv.n, hvErr: hv.err, hvDist: hv.dist, dug: world.dug, taken: world.taken }, rival: { ...T.rival } }),
    ant: async (i) => { const a = new Float32Array(80), k = Math.max(0, Math.min(own.N - 1, i | 0)); a.set(own.body.subarray(k * B.SIZE, (k + 1) * B.SIZE)); a.set(own.v[k].e, 20); a.set(own.v[k].h, 36); a.set(own.v[k].goal, 52); a.set(own.v[k].co, 68); a[72] = own.val[k * 2]; a[73] = own.val[k * 2 + 1]; return a; },
    bodies: async () => { const a = new Float32Array(own.N * 80); for (let i = 0; i < own.N; i++) a.set(own.body.subarray(i * B.SIZE, (i + 1) * B.SIZE), i * 80); return a; },
    sync: async () => {},
    edit(w, op) {
      if (op.kind === 'carve') KN.world.carve(w, op.x, op.y, op.rx, op.ry === undefined ? op.rx : op.ry);
      else if (op.kind === 'grain') KN.world.addGrain(w, op.x, op.y, op.rx, op.amount);
      else if (op.kind === 'rock') KN.world.addRock(w, op.x, op.y, op.rx);
      else if (op.kind === 'nest') KN.world.setNest(w, op.side, op.x, op.y, op.rx);
    },
    draw: (v) => render.draw(v), quality: (q) => render.setQuality(q), idle: async () => {},
  };
}

// ---------------------------------------------------------------------------------------------------------- the game
const G = {
  ready: null, backend: null, rung: null, parity: null, device: null,
  seed: 1, bytes: enc.encode('konomi-colony'), name: 'konomi-colony', level: 2, K: 512,
  world: null, own: null, rival: null, game: null, hand: null, rivalStore: 0, following: false, picked: false, startLevel: 2,
  busy: false, paused: false, playing: false, pack: 1, touchSteer: 0, speed: 1, quality: 2, odours: true, substrate: 'plastic',
  doses: { rPickup: 1, rDeliver: 1, rPunish: 1 }, rainUntil: -1,
  cam: { x: 0, y: 0, z: 4, tx: 0, ty: 0, tz: 4 }, brain: 1, brainTo: 1, orbit: { yaw: 0.6, pitch: -0.42, dist: 19, to: 19 },
  follow: 0, rec: null, seized: false, steer: 0, tool: 'look', keys: new Set(),
  last: null, total: null, curve: [], log: [], replay: null, fps: 0, simFps: 0, sparse: 0, hv: 0, hvDist: 0, ended: false, safe: null, lost: false,
};
const audio = makeAudio();

function freshRun(o) {
  const r = G.rung, W = r.W, H = r.H;
  G.seed = o.seed; G.bytes = o.bytes; G.name = o.name; G.level = o.level; G.firstLevel = o.level;
  const world = KN.world.makeWorld(W, H), nx = Math.round(W * 0.32), ny = Math.round(H * 0.56);
  const N = LEVELS[G.level];
  const s0 = KN.score.supply(N);                                                // the tank starts with two falls' worth of grain already in it
  KN.world.generate(world, G.seed, { pockets: 2 * s0.pockets, grains: s0.radius === 2 ? s0.each : 1, near: 26, far: Math.round(Math.min(W * 0.42, H * 0.46)), pebbles: Math.round(W / 22), nestX: nx, nestY: ny });
  KN.world.setNest(world, 0, nx, ny, 5);
  G.pack = packFor(N); for (let i = 0; i < world.n; i++) world.hard[i] = 1.4 - (1.4 - world.hard[i]) * G.pack;
  const own = KN.colony.makeColony({ N, K: G.K, bytes: G.bytes, mode: 'circuit', side: 0, seed: G.seed });
  KN.colony.place(own, world);
  G.world = world; G.own = own; G.rival = null; G.game = KN.score.newGame(own.N); G.hand = KN.score.newHand(); G.rivalStore = 0; G.following = false; G.picked = false;
  G.last = null; G.total = null; G.curve = []; G.log = o.replay ? o.replay.slice() : []; G.replay = o.replay || null; G.ended = false; G.rainUntil = -1; G.seized = false; G.follow = 0; G.rec = null;
  G.cam.x = G.cam.tx = W / 2; G.cam.y = G.cam.ty = H / 2; G.cam.tz = fitZoom(); G.cam.z = G.cam.tz * 2.4;        // the whole farm, eased out from close in
}
// how hard the soil is packed, as a share of the kernel's own digging rate: the kernel digs (1.4 - hardness) of a cell per
// unit of digging, and packing moves every hardness toward 1.4 by this share. 1 is the soil exactly as the kernel lays it.
// Tried at 0.25 (2026-12-28): the galleries lasted, and the colony starved by frame 8,000, because an ant in soil walks at
// a fifth of its speed. So the soil is the kernel's, and a large colony does in time dig its tank out.
const packFor = () => 1;
const rivalSize = (N) => Math.max(4, Math.min(512, Math.ceil(N / 2)));           // the rival is half the colony's size, up to 512 ants
const fitZoom = () => Math.min(window.innerWidth / (G.rung.W + 6), window.innerHeight / (G.rung.H + 6));

// one action on the run: logged with its frame so the run can be replayed from its seed
function act(a, replaying) {
  if (!replaying) G.log.push({ t: G.backend.frame, ...a });
  if (a.kind === 'edit') G.backend.edit(G.world, a.op);
  else if (a.kind === 'rain') G.rainUntil = G.backend.frame + KN.sky.STORM;
  else if (a.kind === 'doses') G.doses = { ...a.doses };
  else if (a.kind === 'substrate') G.substrate = a.value;
  else if (a.kind === 'steer') { G.seized = a.on; G.steer = a.turn; G.follow = a.ant; }
  else if (a.kind === 'expand') return resize(a.level);
  return null;
}
// during(run): a change to the colony that ends in a build, one at a time → true when it was made. If the GPU goes while it
// runs, the failure it ends in is the device's and not the player's: recover() builds the colony that was asked for.
function during(run) {
  G.busy = true;
  const p = (async () => { try { await run(); return true; } catch (e) { await new Promise((r) => setTimeout(r, 80)); if (!G.lost) throw e; return false; } finally { G.busy = G.lost; } })();
  G.op = p.then(() => {}, () => {}); return p;
}
// mark(): the game's own state as it stands (the counts, the hand, the sky, how long the log is). put(m): back to it.
const mark = () => ({ game: structuredClone(G.game), hand: structuredClone(G.hand), rivalStore: G.rivalStore, rainUntil: G.rainUntil, doses: { ...G.doses }, substrate: G.substrate, nest: structuredClone(G.world.nest), curve: G.curve.length, log: G.log.length, replay: G.replay ? G.replay.slice() : null, ended: G.ended, last: structuredClone(G.last), total: structuredClone(G.total) });
const put = (m, counts) => {
  G.game = structuredClone(m.game); G.hand = structuredClone(m.hand); G.rivalStore = m.rivalStore; G.rainUntil = m.rainUntil; G.doses = { ...m.doses }; G.substrate = m.substrate; G.world.nest = structuredClone(m.nest);
  G.curve.length = Math.min(G.curve.length, m.curve); G.log.length = Math.min(G.log.length, m.log); G.replay = m.replay ? m.replay.slice() : null; G.ended = m.ended; if (!m.ended) $('end').classList.remove('show');
  G.last = counts ? structuredClone(m.last) : null; G.total = counts ? structuredClone(m.total) : null;
};
// want(frame): the colony about to be built, and the game's state as it goes in. Every build says so first, so the game
// always knows which colony it last asked for.
const want = (frame) => { G.want = { id: (G.want ? G.want.id : 0) + 1, frame, mark: mark() }; safeEvery = SAFE_MS; return frame; };
function rebuild(change) { return during(async () => { await G.backend.sync(); await change(); await G.backend.build(G.world, G.own, G.rival, want(G.backend.frame)); G.last = null; }); }
// ------------------------------------------------------------------------------------ a GPU can be taken away mid-game
// (a driver reset, another program hanging it, some laptops on waking). Every SAFE_MS the colony is copied on the GPU at one
// instant and read back while the game goes on, with the game's own counts as they stood at that instant; a large colony is
// copied less often, SAFE_MS more for each further SAFE_PER bytes a copy holds (47 MB at 4,096 brains: every 24 seconds). The
// wait goes by the size of the copy and by nothing else: it once went by how long the last copy took, and one slow copy (the
// first after a page loads waits behind start-up work) left the colony a minute without one. When the device is
// lost the game asks for a new one, holds it to the kernel like the first, builds the same colony on it and writes the copy
// back, running counts and all: the colony carries on from its last copy, bit for bit as it stood then, and the
// score goes on from the same counts, so nothing that happened before the copy is counted twice or lost. A copy is used only
// when it is of the colony last asked for: if the device goes while another is being built, that one is built on the new device.
const SAFE_MS = 8000, SAFE_PER = 16 * 1048576;
let lastSafe = 0, safing = false, safeEvery = SAFE_MS;
const safeNow = () => !!(G.safe && G.want && G.safe.want === G.want.id);
function checkpoint() {
  if (safing || G.busy || G.lost || !G.backend || G.backend.kind !== 'gpu') return Promise.resolve(false);
  safing = true; lastSafe = performance.now();
  const of = G.want.id, m = mark(), t0 = performance.now();
  return G.backend.snapshot().then((s) => {
    const ms = performance.now() - t0, bytes = s.parts.reduce((n, x) => n + x[1].byteLength, 0); safing = false;
    if (G.lost || of !== G.want.id) return false;
    safeEvery = SAFE_MS * Math.max(1, Math.ceil(bytes / SAFE_PER));
    G.safe = { ...s, want: of, mark: m, ms, bytes, every: safeEvery }; return true;
  }, () => { safing = false; return false; });
}
async function recover() {
  if (G.lost) return;
  G.lost = true; G.busy = true; pendingTally = false; pendingAnt = false;
  const say = (m) => { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); };
  say('the GPU was taken away · bringing the colony back');
  for (let tries = 0; ; tries++) {
    try {
      const ad = await navigator.gpu.requestAdapter(), device = ad ? await ad.requestDevice() : null;
      if (!device) throw new Error('no GPU yet');
      const parity = await holdToKernel(device); if (!parity.ok) throw new Error(parity.why);
      const backend = await gpuBackend(device, $('crystal')); if (!backend.ok) throw new Error(backend.why);
      let w, s, frame;
      do {
        if (G.op) await Promise.race([G.op, new Promise((r) => setTimeout(r, 3000))]);   // a change that was under way ends first
        w = G.want; s = G.safe && G.safe.want === w.id ? G.safe : null; frame = s ? s.frame : w.frame;
        put(s ? s.mark : w.mark, !!s);
        await backend.build(G.world, G.own, G.rival, frame); if (s) backend.restore(s.parts);
      } while (G.want !== w);                                                              // another colony was asked for meanwhile: that one
      backend.quality(G.quality); G.backend = backend; G.device = device; G.parity = parity; G.rec = null; lastSafe = 0;
      device.lost.then(recover);
      G.lost = false; G.busy = false; toast(`the GPU was taken away · the colony carries on from frame ${fmt(frame)}`);
      return;
    } catch (e) { if (tries === 5) say('the GPU has not come back · still trying'); await new Promise((r) => setTimeout(r, Math.min(4000, 400 + 400 * tries))); }
  }
}
function resize(level) {
  if (level < 0 || level > G.rung.maxLevel || level === G.level || G.busy) return null;
  return rebuild(async () => {
    let own = G.own, at = G.level;
    const before = own.N;
    while (at !== level) { at += level > at ? 1 : -1; own = KN.colony.resize(own, G.world, LEVELS[at]); }
    KN.score.rescale(G.game, before, own.N);                                    // the larder keeps the same number of meals
    const to = packFor(own.N); for (let i = 0; i < G.world.n; i++) G.world.hard[i] = 1.4 - ((1.4 - G.world.hard[i]) * to) / G.pack; G.pack = to;   // and the soil is packed for the new size
    G.own = own; G.level = level; G.follow = Math.min(G.follow, own.N - 1);
    if (G.rival) { const want = rivalSize(own.N); if (want !== G.rival.N) { G.rival = KN.colony.makeColony({ N: want, K: 8, bytes: enc.encode('the rival'), mode: 'scripted', side: 1, seed: G.seed + 1 }); KN.colony.place(G.rival, G.world); } }
    toast(`${fmt(own.N)} brains`);
  });
}
function rivalArrives() {
  return rebuild(async () => {
    const W = G.rung.W, H = G.rung.H;
    KN.world.setNest(G.world, 1, Math.round(W * 0.84), Math.round(H * 0.6), 4);
    G.rival = KN.colony.makeColony({ N: rivalSize(G.own.N), K: 8, bytes: enc.encode('the rival'), mode: 'scripted', side: 1, seed: G.seed + 1 });
    KN.colony.place(G.rival, G.world); G.rivalStore = 4;
    toast('a rival colony arrives'); audio.chime([196, 185, 147]);
  });
}
function envAt(t) {
  const rain = Math.max(KN.sky.rain(G.seed, t), t < G.rainUntil ? Math.min(1, (t - (G.rainUntil - KN.sky.STORM)) / 60, (G.rainUntil - t) / 60) : 0);
  return { daylight: KN.sky.daylight(t), rain, trailDecay: KN.sky.trailDecay(G.substrate), slow: KN.score.hunger(G.game), foeStore: G.rivalStore, ownStore: G.game.store, seized: G.seized ? { ant: G.follow, turn: G.steer } : null, ...G.doses };
}
// one frame of the run: what the world does on its own at this frame, what the replay says, then the step
function stepOnce() {
  const t = G.backend.frame;
  if (G.replay) while (G.replay.length && G.replay[0].t <= t) { const p = act(G.replay.shift(), true); if (p) return; }
  if (t >= RIVAL_AT && !G.rival && G.own.N > 1) { rivalArrives(); return; }
  KN.score.refill(G.hand, t);
  if (t > 0 && t % FOOD_EVERY === 0) {                                          // grain falls somewhere in the tank, as much as the kernel's supply rule says
    const k = t / FOOD_EVERY, n = G.world.nest[0], s = KN.score.supply(G.own.N);
    for (let j = 0; j < s.pockets; j++) {
      const ang = KN.dice.uni(G.seed, k, 7 + 2 * j, 36) * 2 * Math.PI, d = 26 + KN.dice.uni(G.seed, k, 8 + 2 * j, 36) * G.rung.H * 0.4;
      G.backend.edit(G.world, { kind: 'grain', x: Math.round(Math.min(G.rung.W - 6, Math.max(5, n.x + d * Math.cos(ang)))), y: Math.round(Math.min(G.rung.H - 6, Math.max(G.world.ground + 4, n.y + d * Math.sin(ang)))), rx: s.radius, amount: s.each });
    }
  }
  G.backend.step(envAt(t));
}
// the counts come back a frame or two late on the GPU: apply what happened since the last ones, frame by frame
function settle(now, frame) {
  if (!G.last) { G.last = { own: { ...now.own }, rival: { ...now.rival }, frame }; G.total = now; return; }
  const d = (who, k) => (now[who][k] || 0) - (G.last[who][k] || 0), frames = frame - G.last.frame;
  if (frames <= 0) return;
  const own = { delivered: d('own', 'delivered'), straight: d('own', 'straight'), walked: d('own', 'walked'), raided: d('rival', 'raids'), foesInNest: d('rival', 'away') / frames, ownInNest: d('own', 'home') / frames };
  for (let f = 0; f < frames; f++) KN.score.tick(G.game, G.own.N, f === 0 ? own : { foesInNest: own.foesInNest, ownInNest: own.ownInNest });
  G.rivalStore = Math.max(0, G.rivalStore + d('rival', 'delivered') - d('own', 'raids'));
  const cells = d('own', 'kcCells'), hvN = d('own', 'hvN');
  if (cells > 0) G.sparse = d('own', 'kcFired') / cells;
  if (hvN > 0) { G.hv = 0.7 * G.hv + 0.3 * (d('own', 'hvErr') / hvN / MODEL.BL); G.hvDist = 0.7 * G.hvDist + 0.3 * (d('own', 'hvDist') / hvN / MODEL.BL); }
  audio.update({ sparse: G.sparse, rain: envAt(frame).rain, delivered: own.delivered, pickups: d('own', 'pickups'), knocked: d('own', 'knocked'), straight: KN.score.efficiency(G.game) });
  const c = G.curve, lastT = c.length ? c[c.length - 1].t : 0;
  if (frame - lastT >= CURVE_EVERY) c.push({ t: frame, delivered: G.game.delivered, rate: (1000 * (G.game.delivered - (c.length ? c[c.length - 1].delivered : 0))) / (frame - lastT), straight: KN.score.efficiency(G.game), sparse: G.sparse, vector: G.hv, brood: G.game.brood, larder: G.game.store, brains: G.own.N, fps: G.fps });
  G.last = { own: { ...now.own }, rival: { ...now.rival }, frame }; G.total = now;
  if (G.game.status !== 'alive' && !G.ended) finish();
}
function finish() {
  G.ended = true;
  const won = G.game.status === 'won';
  $('endT').innerHTML = won ? 'The colony <em>thrives</em>' : G.game.status === 'starved' ? 'The colony <em>starved</em>' : 'The nest was <em>overrun</em>';
  $('endS').textContent = `score ${fmt(KN.score.score(G.game))} · ${fmt(G.game.delivered)} grain home · ${G.game.brood} brood · seed ${G.seed} · frame ${fmt(G.backend.frame)}`;
  $('end').classList.add('show');
  audio.chime(won ? [262, 330, 392, 523] : [220, 196, 165]);
}

// ---------------------------------------------------------------------------------------------------------- the view
function view(now) {
  const c = G.cam, o = G.orbit, n = Math.round(Math.cbrt(G.K)), t = G.backend.frame;
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
  const nest = (k) => (G.world.nest[k] ? [G.world.nest[k].x, G.world.nest[k].y, G.world.nest[k].r, 1] : [0, 0, 0, 0]);
  return {
    cx: c.x, cy: c.y, zoom: c.z, time: now / 1000, day: KN.sky.daylight(t), rain: envAt(t).rain, W: G.rung.W, H: G.rung.H, ground: G.world.ground,
    nestA: nest(0), nestB: nest(1), larder: G.game.store, brood: G.game.brood, rivalLarder: G.rivalStore, phase: (t % DAY) / DAY,
    hueA: G.own.genome.traits.hue / 360, hueB: G.rival ? G.rival.genome.traits.hue / 360 : 0, follow: G.follow, brain: G.brain,
    camX: -sy * cp * o.dist, camY: -sp * o.dist - 1.2, camZ: cy * cp * o.dist, K: G.K, yaw: o.yaw, pitch: o.pitch, N: G.own.N, edge: n, scripted: false, odours: G.odours, pack: G.pack,
  };
}
// the picture gives way before the frame rate does: three seconds under 48 frames a second and the picture steps down one
// setting, once, unless the player has chosen a setting themselves. A colony of thousands is bound by its brains, not its
// picture, so it is left alone.
let slowFor = 0;
function govern() {
  if (!G.playing || G.paused || G.busy || G.chosePicture || G.quality === 0 || G.speed !== 1 || !G.own || G.own.N > 512 || document.hidden) { slowFor = 0; return; }
  slowFor = G.fps < 48 ? slowFor + 1 : 0;
  if (slowFor < 6) return;
  slowFor = 0; G.quality -= 1; G.backend.quality(G.quality);
  for (const o of document.querySelectorAll('[data-q]')) o.classList.toggle('on', +o.dataset.q === G.quality);
  toast(`picture: ${['FAST', 'FINE', 'FULL'][G.quality]}, to hold the frame rate`);
}
// the names of the parts of the brain, each pinned to the part itself: the same camera the shader uses, worked in the open
function labels() {
  const box = $('labels'), show = G.brain > 0.6 && G.playing;
  box.classList.toggle('show', show);
  if (!show) return;
  const o = G.orbit, n = Math.round(Math.cbrt(G.K)), cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
  const fwd = [sy * cp, sp, -cy * cp], rgt = [cy, 0, sy], up = [rgt[1] * fwd[2] - rgt[2] * fwd[1], rgt[2] * fwd[0] - rgt[0] * fwd[2], rgt[0] * fwd[1] - rgt[1] * fwd[0]];
  const ro = [-fwd[0] * o.dist, -fwd[1] * o.dist - 1.2, -fwd[2] * o.dist], w = window.innerWidth, h = window.innerHeight, g = n * 0.5 + 2.0, yc = -(n * 0.5 + 2.2);
  const at = [[-g, n * 0.5 + 2.3, 0], [g, n * 0.5 + 2.3, 0], [0, yc - 2.1, 0], [0, yc + 0.9, 0]];
  [...box.children].forEach((el, i) => {
    const d = [at[i][0] - ro[0], at[i][1] - ro[1], at[i][2] - ro[2]], z = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2];
    const x = (1.6 * (d[0] * rgt[0] + d[1] * rgt[1] + d[2] * rgt[2])) / z, y = (1.6 * (d[0] * up[0] + d[1] * up[1] + d[2] * up[2])) / z;
    el.style.opacity = z > 1 ? '' : '0'; el.style.left = ((x / (w / h) + 1) / 2) * w + 'px'; el.style.top = ((1 - y) / 2) * h + 'px';
  });
  const k = fmt(G.K); if (box.dataset.k !== k) { box.dataset.k = k; box.children[0].textContent = `RIGHT ANTENNA · ${k} KENYON CELLS`; box.children[1].textContent = `LEFT ANTENNA · ${k} KENYON CELLS`; }
}
const toWorld = (px, py) => ({ x: G.cam.x + (px - window.innerWidth / 2) / G.cam.z, y: G.cam.y + (py - window.innerHeight / 2) / G.cam.z });
let lastNow = 0, lastHud = 0, lastLook = 0, ticks = 0, frames = 0, simSteps = 0, fpsAt = 0, pendingTally = false, pendingAnt = false;
function tick(now) {
  const dt = Math.min(0.1, (now - lastNow) / 1000 || 0.016); lastNow = now;
  if (!G.busy && !G.paused && !G.lost && G.backend) {
    for (let s = 0; s < G.speed && !G.busy; s++) { stepOnce(); simSteps++; }
    if (!pendingTally && !G.busy && ticks % 6 === 0) { pendingTally = true; const f = G.backend.frame; G.backend.tally().then((v) => { pendingTally = false; if (!G.busy) settle(v, f); }, () => { pendingTally = false; }); }   // the counts are read back ten times a second, not sixty
  }
  if (G.backend && G.backend.kind === 'gpu' && now - lastSafe > (safeNow() ? safeEvery : 250)) checkpoint();
  ticks++;
  if (G.backend && !pendingAnt && !G.busy && ticks % (G.following || G.seized || G.brain > 0.01 ? 2 : 12) === 0) { pendingAnt = true; G.backend.ant(G.follow).then((r) => { pendingAnt = false; G.rec = r; }, () => { pendingAnt = false; }); }
  // until the player picks an ant, the glass looks at one with something going on: carrying grain, or the most grains found
  if (G.backend && !G.busy && !G.picked && !G.seized && now - lastLook > 2500 && !(G.rec && (G.rec[3] === 1 || G.rec[17] === 1) && !(G.rec[7] > 0))) {
    lastLook = now;
    G.backend.bodies().then((a) => { if (G.picked || G.busy) return; let best = G.follow, top = 0; for (let i = 0; i < G.own.N; i++) { if (a[i * 80 + 7] > 0) continue; const s = a[i * 80 + 3] * 1000 + a[i * 80 + 17] * 100 + a[i * 80 + 19]; if (s > top) { top = s; best = i; } } G.follow = best; }, () => {});
  }
  // the camera eases to where it is going; the followed ant carries it
  const c = G.cam, k = 1 - Math.exp(-dt * 6);
  if (G.playing) {
    const pan = 520 * dt / c.z, K = G.keys;
    if (G.brain < 0.5 && !G.seized) { if (K.has('KeyA') || K.has('ArrowLeft')) { c.tx -= pan; G.following = false; } if (K.has('KeyD') || K.has('ArrowRight')) { c.tx += pan; G.following = false; } }
    if (G.brain < 0.5) { if (K.has('KeyW') || K.has('ArrowUp')) { c.ty -= pan; G.following = false; } if (K.has('KeyS') || K.has('ArrowDown')) { c.ty += pan; G.following = false; } }
    if (G.following && G.rec) { c.tx = G.rec[0]; c.ty = G.rec[1]; }
    c.tx = Math.min(G.rung.W + 20, Math.max(-20, c.tx)); c.ty = Math.min(G.rung.H + 20, Math.max(-20, c.ty));
  }
  c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k; c.z *= Math.exp(Math.log(c.tz / c.z) * k);
  G.brain += (G.brainTo - G.brain) * (1 - Math.exp(-dt * 3.2));
  const o = G.orbit, K = G.keys;
  if (!G.playing || G.brainTo > 0.5) { if (!document.pointerLockElement) o.yaw += dt * 0.22; if (K.has('KeyA')) o.yaw -= dt * 1.4; if (K.has('KeyD')) o.yaw += dt * 1.4; if (K.has('KeyW')) o.to = Math.max(4, o.to - dt * 14); if (K.has('KeyS')) o.to = Math.min(80, o.to + dt * 14); }
  o.dist += (o.to - o.dist) * (1 - Math.exp(-dt * 2.4));
  labels();
  if (G.seized) { const turn = Math.max(-1, Math.min(1, (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) + G.touchSteer)) * MODEL.OMEGA_MAX; if (turn !== G.steer) act({ kind: 'steer', on: true, turn, ant: G.follow }); }
  if (G.backend && G.world && !G.lost) G.backend.draw(view(now));
  frames++;
  if (now - fpsAt > 500) { G.fps = (frames * 1000) / (now - fpsAt); G.simFps = (simSteps * 1000) / (now - fpsAt); frames = 0; simSteps = 0; fpsAt = now; govern(); }
  if (now - lastHud > 200) { lastHud = now; hud(); }
  requestAnimationFrame(tick);
}

// ----------------------------------------------------------------------------------------------------------- the HUD
function hud() {
  if (!G.game || !G.own) return;
  const tot = KN.expand.totals(G.level, G.K), t = G.backend.frame, g = G.game, day = KN.sky.daylight(t), ph = (t % DAY) / DAY, e = envAt(t);
  $('nBrains').textContent = fmt(tot.brains); $('nNeurons').textContent = fmt(tot.neurons); $('nSynapses').textContent = fmt(tot.synapses);
  $('nSparse').textContent = (100 * G.sparse).toFixed(1); $('nFps').textContent = Math.round(G.fps); $('nBackend').textContent = G.backend.kind === 'gpu' ? 'WebGPU' : 'CPU kernel';
  $('sGrain').textContent = fmt(g.delivered); $('sStraight').textContent = Math.round(100 * KN.score.efficiency(g)); $('sVector').textContent = G.hv.toFixed(1);
  $('sBrood').textContent = `${g.brood} / ${KN.score.TARGET}`; $('sLarder').textContent = fmt(g.store); $('sScore').textContent = fmt(KN.score.score(g)); $('sSeed').textContent = G.seed;
  $('dayNo').textContent = Math.floor(t / DAY) + 1; $('skyNow').textContent = e.rain > 0 ? 'rain' : day >= 1 ? 'day' : day > 0 ? (ph < 0.3 ? 'dawn' : 'dusk') : 'night';
  $('grown').textContent = G.name.length > 22 ? G.name.slice(0, 21) + '…' : G.name;
  $('speedV').textContent = G.speed + '×'; $('rungV').textContent = G.rung.rung;
  const pips = $('pips');
  if (pips.childElementCount !== G.rung.maxLevel + 1) pips.innerHTML = LEVELS.slice(0, G.rung.maxLevel + 1).map((_, i) => `<i style="height:${6 + i * 4}px"></i>`).join('');
  [...pips.children].forEach((p, i) => p.classList.toggle('on', i <= G.level));
  $('shrink').disabled = G.level === 0 || G.busy; $('expand').disabled = G.level >= G.rung.maxLevel || G.busy;
  for (const [tool, what] of [['food', 'grain'], ['rock', 'rock'], ['queen', 'queen']]) { const b = document.querySelector(`[data-tool=${tool}]`), text = `${b.dataset.label} ${G.hand[what]}`; if (b.textContent !== text) b.textContent = text; b.classList.toggle('dry', G.hand[what] < 1); }
  $('seizeBtn').classList.toggle('hot', G.seized); $('pauseBtn').classList.toggle('hot', G.paused); $('rainBtn').classList.toggle('hot', e.rain > 0); $('brainBtn').classList.toggle('hot', G.brainTo > 0.5);
  document.body.classList.toggle('brain', G.brainTo > 0.5);
  const r = G.rec, card = $('antCard');
  card.classList.toggle('show', G.playing && !!r && (G.following || G.brainTo > 0.5 || G.seized));
  if (r) {
    let c = 0, s = 0, hx = 0, hy = 0;
    for (let i = 0; i < WEDGES; i++) { const a = (2 * Math.PI * i) / WEDGES; c += r[20 + i] * Math.cos(a); s += r[20 + i] * Math.sin(a); hx += (r[36 + i] - 0.5) * Math.cos(a); hy += (r[36 + i] - 0.5) * Math.sin(a); }
    const k = (WEDGES / 2) * MODEL.KAPPA * G.own.harmonic;
    $('aId').textContent = '#' + G.follow; $('aState').textContent = r[7] > 0 ? 'knocked out' : G.seized ? 'in your hands' : r[3] === 1 ? 'carrying grain home' : r[17] === 1 ? 'going back for more' : r[15] === 1 ? 'searching' : 'walking';
    $('aWins').textContent = r[19]; $('aBump').innerHTML = Math.round(((Math.atan2(s, c) * 180) / Math.PI + 360) % 360) + '&deg;';
    $('aHome').textContent = (Math.hypot(hx, hy) / k / MODEL.BL).toFixed(1) + ' BL'; $('aVal').textContent = (0.5 * (r[72] + r[73])).toFixed(2);
  }
  curve();
}
function curve() {
  const cv = $('curve'), x = cv.getContext('2d'), w = cv.width, h = cv.height, c = G.curve;
  x.clearRect(0, 0, w, h);
  if (c.length < 2) return;
  const top = Math.max(10, ...c.map((p) => p.rate));
  x.strokeStyle = '#49e8c8'; x.lineWidth = 1.5; x.beginPath();
  c.forEach((p, i) => { const px = (i / (c.length - 1)) * (w - 2) + 1, py = h - 3 - (p.rate / top) * (h - 14); if (i) x.lineTo(px, py); else x.moveTo(px, py); });
  x.stroke();
  x.fillStyle = '#6f8698'; x.font = '500 9px JetBrains Mono, monospace'; x.fillText(`GRAIN HOME PER 1,000 FRAMES · NOW ${c[c.length - 1].rate.toFixed(1)}`, 2, 9);
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function signature() {
  const sig = G.own.genome.signature;
  $('sig').innerHTML = sig.map((v) => '<i>' + KN.dotcell.dotRows(v).flat().map((on) => `<s class="${on ? 'on' : ''}"></s>`).join('') + '</i>').join('');
  $('sigText').textContent = sig.map((v) => v.toString(36).padStart(2, '0')).join('');
  $('bytesText').textContent = `${fmt(G.bytes.length)} bytes`;
}
function panel(id) { for (const p of document.querySelectorAll('.panel')) p.classList.toggle('show', p.id === 'p-' + id && !p.classList.contains('show')); for (const b of document.querySelectorAll('[data-panel]')) b.classList.toggle('on', !!$('p-' + b.dataset.panel) && $('p-' + b.dataset.panel).classList.contains('show')); }

// ------------------------------------------------------------------------------------------------- the player's hand
function setTool(t) { G.tool = t; for (const b of document.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === t); }
async function pick(p) {
  let a; try { a = await G.backend.bodies(); } catch { return; }                // the colony was being rebuilt: nothing to pick this instant
  let best = -1, bd = 16;
  for (let i = 0; i < G.own.N; i++) { if (a[i * 80 + 7] > 0) continue; const d = (a[i * 80] - p.x) ** 2 + (a[i * 80 + 1] - p.y) ** 2; if (d < bd) { bd = d; best = i; } }
  if (best >= 0) { if (G.seized) act({ kind: 'steer', on: false, turn: 0, ant: G.follow }); G.follow = best; G.following = true; G.picked = true; G.rec = null; toast('following ant #' + best); } else G.following = false;
}
function use(p, dragging) {
  const snap = (v) => Math.round(v * 2) / 2, x = snap(p.x), y = snap(p.y);
  const hold = (what, back) => KN.score.spend(G.hand, what) || (toast(`none in hand: one more every ${KN.score.HAND[what].every} frames`), false);
  if (G.tool === 'food' && !dragging) { if (hold('grain')) { const s = KN.score.supply(G.own.N); act({ kind: 'edit', op: { kind: 'grain', x, y, rx: s.radius, amount: s.each } }); } }
  else if (G.tool === 'rock' && !dragging) { if (hold('rock')) act({ kind: 'edit', op: { kind: 'rock', x, y, rx: 2 } }); }
  else if (G.tool === 'dig') act({ kind: 'edit', op: { kind: 'carve', x, y, rx: 1.5, ry: 1.5 } });
  else if (G.tool === 'queen' && !dragging) { if (hold('queen')) { act({ kind: 'edit', op: { kind: 'nest', side: 0, x: Math.round(p.x), y: Math.round(p.y), rx: 5 } }); toast('the queen digs here'); } }
  else if (G.tool === 'look' && !dragging) pick(p);
}
function begin() {
  if (G.playing) return;
  G.playing = true; document.body.classList.add('playing'); G.brainTo = 0; G.following = false; audio.start();
  const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
  toast('you are the colony');
  setTimeout(() => { if (G.playing && G.game.status === 'alive') toast(`raise ${KN.score.TARGET} brood · K shows the keys`); }, 3600);
}
function restart(o) { $('end').classList.remove('show'); return during(async () => { freshRun(o); signature(); await G.backend.build(G.world, G.own, G.rival, want(0)); }); }
async function grow(bytes, name) { await restart({ seed: G.seed, bytes, name, level: G.level }); toast('the colony is grown from ' + name); panel('none'); }
function download(name, parts, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function saveColony() {
  if (!(await rebuild(async () => {}))) return;                                  // the GPU went while the colony was being read: nothing half-read is exported
  const w = G.world, o = G.own, header = { what: 'konomi-colony', seed: G.seed, name: G.name, level: G.level, K: G.K, W: w.W, H: w.H, frame: G.backend.frame, nest: w.nest, rival: !!G.rival, game: G.game, rivalStore: G.rivalStore, pack: G.pack, hand: G.hand, doses: G.doses, substrate: G.substrate, digest: o.genome.digest };
  const blocks = { bytes: G.bytes, soil: w.soil, hard: w.hard, rock: w.rock, grain: w.grain, water: w.water, f: w.f, winner: w.winner, presPrev: w.presPrev, body: o.body, e: o.e, h: o.h, goal: o.goal, co: o.co, el: o.el, w: o.w, act: o.act };
  if (G.rival) blocks.rivalBody = G.rival.body;
  let out = KN.save.pack(header, blocks);
  if (window.CompressionStream) out = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  download(`${G.name.replace(/[^\w.-]+/g, '-').slice(0, 40)}-${fmt(o.N).replace(/,/g, '')}-brains.colony`, [out], 'application/octet-stream');
  toast(`colony exported · ${(out.length / 1048576).toFixed(2)} MB`);
}
async function loadColony(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b && window.DecompressionStream) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const s = KN.save.unpack(bytes);
  if (!s || !s.header || s.header.what !== 'konomi-colony' || s.header.W !== G.rung.W || s.header.H !== G.rung.H || s.header.K !== G.K || s.header.level > G.rung.maxLevel) { toast('that file is not a colony this machine can run'); return; }
  const h = s.header, b = s.blocks;
  await restart({ seed: h.seed, bytes: b.bytes, name: h.name, level: h.level });
  await during(async () => {
  const w = G.world, o = G.own;
  for (const k of ['soil', 'hard', 'rock', 'grain', 'water', 'f', 'winner', 'presPrev']) w[k].set(b[k]);
  w.nest = h.nest; w.rival = h.rival; let wet = 0; for (const x of w.water) wet += x; w.wet = wet;
  for (const k of ['body', 'e', 'h', 'goal', 'co', 'el', 'w', 'act']) o[k].set(b[k]);
  if (h.rival) { G.rival = KN.colony.makeColony({ N: b.rivalBody.length / B.SIZE, K: 8, bytes: enc.encode('the rival'), mode: 'scripted', side: 1, seed: h.seed + 1 }); G.rival.body.set(b.rivalBody); }
  G.game = h.game; G.rivalStore = h.rivalStore; G.doses = h.doses; G.substrate = h.substrate; G.pack = h.pack || 1; if (h.hand) G.hand = h.hand;
  await G.backend.build(w, o, G.rival, want(h.frame)); G.last = null;
  });
  toast(`colony loaded at frame ${fmt(h.frame)}`); panel('none');
}
function saveCsv() {
  const head = 'frame,grain_home,grain_per_1000_frames,straightness,kenyon_cells_firing,home_vector_error_BL,brood,larder,brains,frames_per_second';
  download(`konomi-colony-run-seed-${G.seed}.csv`, [head + '\n' + G.curve.map((p) => [p.t, p.delivered, p.rate.toFixed(3), p.straight.toFixed(4), p.sparse.toFixed(4), p.vector.toFixed(3), p.brood, p.larder, p.brains, p.fps.toFixed(1)].join(',')).join('\n') + '\n'], 'text/csv');
}
function saveReceipt() {
  const g = G.game, r = { what: 'konomi-colony receipt', made: new Date().toISOString(), page: location.href,
    sealed: RECORD.seal || null, gate: RECORD.gates || null, science: RECORD.science || null, gpuHeldToKernel: G.parity, sealedRulings: RECORD.rulings || null,
    thisRun: { seed: G.seed, grownFrom: G.name, bytes: G.bytes.length, sha256: G.own.genome.digest, signature: G.own.genome.signature, brains: G.own.N, kenyonCellsPerCalyx: G.K, ...KN.expand.totals(G.level, G.K), frame: G.backend.frame, backend: G.backend.kind, rung: G.rung.rung, grainHome: g.delivered, brood: g.brood, larder: g.store, straightness: KN.score.efficiency(g), score: KN.score.score(g), status: g.status, kenyonCellsFiring: G.sparse, homeVectorErrorBL: G.hv, framesPerSecond: G.fps, actions: G.log.length },
    replay: { seed: G.seed, level: G.level, actions: G.log }, credits: ['Powered by the Konomi architecture, created by Thomas Frumkin.', 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.'] };
  download(`konomi-colony-receipt-seed-${G.seed}.json`, [JSON.stringify(r, null, 1)], 'application/json');
}

// ------------------------------------------------------------------------------------------------------------ wiring
function wire(canvas) {
  const ptr = new Map(); let moved = 0, pinch = 0;
  // (a seized ant is steered by touch too: hold the left or the right half of the glass)
  canvas.addEventListener('pointerdown', (e) => { if (!G.playing) return begin(); canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (G.seized && e.pointerType !== 'mouse') G.touchSteer = e.clientX < window.innerWidth / 2 ? -1 : 1; if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } if (G.brainTo > 0.5 && canvas.requestPointerLock) canvas.requestPointerLock(); });
  canvas.addEventListener('pointermove', (e) => {
    if (G.brainTo > 0.5 && (document.pointerLockElement === canvas || ptr.has(e.pointerId))) { G.orbit.yaw += e.movementX * 0.004; G.orbit.pitch = Math.max(-1.3, Math.min(1.3, G.orbit.pitch + e.movementY * 0.004)); return; }
    const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch > 0) G.cam.tz = Math.min(90, Math.max(fitZoom() * 0.7, G.cam.tz * (d / pinch))); pinch = d; return; }
    if (G.tool === 'dig') { if (moved > 3) use(toWorld(e.clientX, e.clientY), true); return; }
    G.cam.tx -= dx / G.cam.z; G.cam.ty -= dy / G.cam.z; G.cam.x = G.cam.tx; G.cam.y = G.cam.ty; if (moved > 6) G.following = false;
  });
  const up = (e) => { G.touchSteer = 0; if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId); if (G.seized && e.pointerType !== 'mouse') return; if (moved < 6 && G.brainTo < 0.5) use(toWorld(e.clientX, e.clientY), false); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { G.touchSteer = 0; ptr.delete(e.pointerId); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); if (!G.playing) return;
    if (G.brainTo > 0.5) { G.orbit.to = Math.max(4, Math.min(80, G.orbit.to * Math.exp(e.deltaY * 0.0012))); if (G.orbit.to >= 79 && e.deltaY > 0) dive(false); return; }
    const before = toWorld(e.clientX, e.clientY), z = Math.min(90, Math.max(fitZoom() * 0.7, G.cam.tz * Math.exp(-e.deltaY * 0.0014)));
    G.cam.tz = z; G.cam.tx += (before.x - G.cam.tx) * (1 - G.cam.z / z) * 0.5; G.cam.ty += (before.y - G.cam.ty) * (1 - G.cam.z / z) * 0.5;
    if (z >= 89 && e.deltaY < 0 && G.following) dive(true);                          // all the way in on a followed ant: through its head
  }, { passive: false });
  // through the head: the tank camera flies into the followed ant while its brain comes up out of the dark, and back out the same way
  const dive = (on) => {
    G.brainTo = on ? 1 : 0;
    if (on) { G.following = true; G.zoomBack = G.cam.tz; G.cam.tz = 90; G.orbit.dist = 64; G.orbit.to = 19; toast(`inside ant #${G.follow}: ${fmt(2 * G.K)} Kenyon cells`); }
    else { G.cam.tz = G.zoomBack || fitZoom() * 3; if (document.exitPointerLock) document.exitPointerLock(); }
  };
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.brainTo > 0.5 && G.playing) G.brainTo = 0; });
  const rain = () => { act({ kind: 'rain' }); toast('rain'); };
  const seize = () => { const on = !G.seized; act({ kind: 'steer', on, turn: 0, ant: G.follow }); G.following = true; toast(on ? `ant #${G.follow} is in your hands: A and D steer` : 'released'); };
  const key = {
    Digit1: () => setTool('look'), Digit2: () => setTool('food'), Digit3: () => setTool('rock'), Digit4: () => setTool('dig'), Digit5: () => setTool('queen'),
    KeyR: rain, KeyE: seize, KeyB: () => dive(G.brainTo < 0.5), KeyP: () => { G.paused = !G.paused; toast(G.paused ? 'paused' : 'running'); },
    KeyF: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})),
    BracketRight: () => act({ kind: 'expand', level: G.level + 1 }), BracketLeft: () => act({ kind: 'expand', level: G.level - 1 }),
    Period: () => { G.speed = Math.min(8, G.speed * 2); }, Comma: () => { G.speed = Math.max(1, G.speed / 2); },
    Escape: () => { if (document.querySelector('.panel.show')) panel('none'); else if (G.brainTo > 0.5) dive(false); else if (G.seized) seize(); else G.following = false; },
    KeyK: () => panel('keys'), KeyH: () => panel('keys'),
  };
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT')) return;
    if (!G.playing) { begin(); return; }
    G.keys.add(e.code); if (!e.repeat && key[e.code]) { e.preventDefault(); key[e.code](); }
  });
  window.addEventListener('keyup', (e) => G.keys.delete(e.code));
  window.addEventListener('blur', () => G.keys.clear());
  $('go').onclick = begin;
  for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => setTool(b.dataset.tool);
  for (const b of document.querySelectorAll('[data-panel]')) b.onclick = () => panel(b.dataset.panel);
  $('expand').onclick = key.BracketRight; $('shrink').onclick = key.BracketLeft; $('rainBtn').onclick = rain; $('seizeBtn').onclick = seize; $('brainBtn').onclick = key.KeyB; $('pauseBtn').onclick = key.KeyP; $('fullBtn').onclick = key.KeyF;
  $('replayBtn').onclick = () => restart({ seed: G.seed, bytes: G.bytes, name: G.name, level: G.firstLevel, replay: G.log.slice() }).then(() => toast('replaying seed ' + G.seed));
  $('watchBtn').onclick = () => $('end').classList.remove('show');
  $('newBtn').onclick = () => restart({ seed: G.seed + 1, bytes: G.bytes, name: G.name, level: G.level }).then(() => toast('seed ' + G.seed));
  for (const b of document.querySelectorAll('[data-q]')) b.onclick = () => { G.chosePicture = true; G.quality = +b.dataset.q; G.backend.quality(G.quality); for (const o of document.querySelectorAll('[data-q]')) o.classList.toggle('on', o === b); };
  for (const b of document.querySelectorAll('[data-sub]')) b.onclick = () => { act({ kind: 'substrate', value: b.dataset.sub }); for (const o of document.querySelectorAll('[data-sub]')) o.classList.toggle('on', o === b); };
  $('soundBtn').onclick = () => { $('soundBtn').textContent = audio.toggle() ? 'ON' : 'OFF'; };
  $('odourBtn').onclick = () => { G.odours = !G.odours; $('odourBtn').textContent = G.odours ? 'SHOWN' : 'HIDDEN'; };
  for (const [id, k] of [['rPick', 'rPickup'], ['rDel', 'rDeliver'], ['rPun', 'rPunish']]) $(id).oninput = () => { $(id + 'V').textContent = (+$(id).value).toFixed(1); act({ kind: 'doses', doses: { ...G.doses, [k]: +$(id).value } }); };
  $('pick').onclick = () => $('file').click(); $('loadBtn').onclick = () => $('load').click();
  $('file').onchange = async () => { const f = $('file').files[0]; if (f) grow(new Uint8Array(await f.arrayBuffer()), f.name); };
  $('load').onchange = () => { const f = $('load').files[0]; if (f) loadColony(f); };
  $('word').addEventListener('keydown', (e) => { if (e.key === 'Enter' && $('word').value) { grow(enc.encode($('word').value), $('word').value); $('word').blur(); } e.stopPropagation(); });
  $('saveBtn').onclick = saveColony; $('csvBtn').onclick = saveCsv; $('receiptBtn').onclick = saveReceipt;
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return; if (f.name.endsWith('.colony')) loadColony(f); else grow(new Uint8Array(await f.arrayBuffer()), f.name); });
  window.addEventListener('resize', () => { G.cam.tz = Math.max(G.cam.tz, fitZoom() * 0.7); });
}

// the GPU step and the gated kernel, side by side on the same small colony, before the GPU is trusted with the real one
async function holdToKernel(device) {
  const mk = () => { const w = KN.world.makeWorld(48, 32); KN.world.generate(w, 5, { pockets: 3, grains: 2, near: 5, far: 12, pebbles: 2, nestX: 20, nestY: 20 }); KN.world.setNest(w, 0, 20, 20, 3); KN.world.carve(w, 20, 20, 10, 5); const c = KN.colony.makeColony({ N: 16, K: 64, bytes: enc.encode('parity'), mode: 'circuit', side: 0, seed: 5 }); KN.colony.place(c, w); for (let t = 0; t < 120; t++) { KN.colony.stepAnts(c, w, t, {}, {}, null); KN.world.fieldPass(w, {}); } return { w, c }; };
  const k = mk(), g = mk(), sim = await makeGpuSim(device, KERNELS, { world: g.w, own: g.c, rival: null });
  if (!sim.ok) return { ok: false, why: sim.why, checks: 0, worst: 0 };
  sim.frame = 120;
  for (let f = 0; f < 3; f++) { KN.colony.stepAnts(k.c, k.w, 120 + f, {}, {}, null); KN.world.fieldPass(k.w, {}); sim.step({}); }
  await sim.download(); sim.destroy();
  let worst = 0, checks = 0, bad = 0;
  for (const [a, b] of [[k.c.body, g.c.body], [k.c.e, g.c.e], [k.c.h, g.c.h], [k.c.w, g.c.w], [k.c.el, g.c.el], [k.w.soil, g.w.soil], [k.w.f, g.w.f], [k.w.grain, g.w.grain]]) for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]) / Math.max(1, Math.abs(a[i]), Math.abs(b[i])); checks++; if (!(d <= 5e-4)) bad++; else if (d > worst) worst = d; }
  return { ok: bad === 0, checks, worst, bad, why: bad ? `${bad} of ${checks} values differ from the gated kernel` : '' };
}

async function boot() {
  const canvas = $('crystal');
  let device = null, storageMB = 0;
  try { if (navigator.gpu) { const ad = await navigator.gpu.requestAdapter(); if (ad) { device = await ad.requestDevice(); storageMB = device.limits.maxStorageBufferBindingSize / 1048576; } } } catch { device = null; }
  let parity = { ok: false, why: 'this browser has no WebGPU', checks: 0, worst: 0 };
  if (device) { try { parity = await holdToKernel(device); } catch (e) { parity = { ok: false, why: String(e && e.message), checks: 0, worst: 0 }; } }
  const force = new URLSearchParams(location.search).get('run');
  G.rung = KN.ladder.rungOf({ webgpu: !!device && parity.ok && force !== 'cpu', touch: matchMedia('(pointer: coarse)').matches, cores: navigator.hardwareConcurrency || 1, storageMB });
  G.parity = parity; G.device = device; G.K = G.rung.K;
  let backend = G.rung.backend === 'gpu' ? await gpuBackend(device, canvas) : cpuBackend(canvas);
  if (!backend.ok && G.rung.backend === 'gpu') { G.rung = KN.ladder.rungOf({ webgpu: false, cores: navigator.hardwareConcurrency || 1 }); G.K = G.rung.K; backend = cpuBackend(document.body.querySelector('#crystal')); }
  if (!backend.ok) { toast(backend.why); return; }
  G.backend = backend; if (backend.kind === 'gpu') device.lost.then(recover);
  G.startLevel = Math.min(G.rung.maxLevel, 2);                                  // 64 brains on every machine: EXPAND is the player's to turn
  const q = new URLSearchParams(location.search);
  freshRun({ seed: +q.get('seed') || 1, bytes: G.bytes, name: G.name, level: q.get('level') !== null ? Math.max(0, Math.min(G.rung.maxLevel, +q.get('level'))) : G.startLevel });
  await backend.build(G.world, G.own, G.rival, want(0));
  signature(); wire(canvas);
  $('parityV').textContent = backend.kind === 'gpu' ? `GPU = kernel on ${fmt(parity.checks)} values, worst gap ${parity.worst.toExponential(1)}` : `the gated kernel itself, on the CPU${device ? ' (' + parity.why + ')' : ''}`;
  for (const b of document.querySelectorAll('[data-q]')) b.classList.toggle('on', +b.dataset.q === G.quality);
  for (const b of document.querySelectorAll('[data-sub]')) b.classList.toggle('on', b.dataset.sub === G.substrate);
  requestAnimationFrame(tick);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
G.ready = boot();
// for the tests and the frame-rate measurement: the game's own handles, nothing a player needs
window.__colony = {
  G, KN, ready: G.ready,
  setLevel: (l) => resize(l), begin, restart: (o) => restart(o),
  // lose(): the GPU device is destroyed, as a driver reset leaves it → the frame the colony came back at. checkpoint(): one copy now
  async lose() { const d = G.device; d.destroy(); await d.lost; while (G.lost || G.device === d) await new Promise((r) => setTimeout(r, 20)); return G.backend.frame; },
  async checkpoint() { while (safing) await new Promise((r) => setTimeout(r, 5)); return checkpoint(); },
  // tally(): the running counts read now and scored, as the loop does ten times a second → the game's own state
  async tally() { const f = G.backend.frame; settle(await G.backend.tally(), f); return JSON.parse(JSON.stringify(G.game)); },
  // step(n): n frames with the loop paused, each one whole, waited for
  async step(n) { const to = G.backend.frame + n; while (G.backend.frame < to) { while (G.busy) await new Promise((r) => setTimeout(r, 10)); stepOnce(); } while (G.busy) await new Promise((r) => setTimeout(r, 10)); await G.backend.idle(); return G.backend.frame; },
  // burst(frames): `frames` whole frames, each one step and one picture, handed to the GPU back to back and then waited for
  // until the last is finished → frames per second, with no display refresh in the way
  async burst(frames) { await G.ready; await G.backend.idle(); const t0 = performance.now(); for (let f = 0; f < frames; f++) { while (G.busy) await new Promise((r) => setTimeout(r, 10)); stepOnce(); G.backend.draw(view(performance.now())); } await G.backend.idle(); return (frames * 1000) / (performance.now() - t0); },
  // probe(frames): step and draw `frames` frames, each one waited for until the GPU has finished it → frames per second
  async probe(frames) { await G.ready; while (G.busy) await new Promise((r) => setTimeout(r, 20)); const t0 = performance.now(); for (let f = 0; f < frames; f++) { stepOnce(); G.backend.draw(view(performance.now())); await G.backend.idle(); } return (frames * 1000) / (performance.now() - t0); },
  async hash() { await G.backend.sync(); let h = 2166136261; for (const a of [G.own.body, G.own.e, G.own.h, G.own.w, G.world.soil, G.world.grain, G.world.f]) { const u = new Uint32Array(a.buffer, a.byteOffset, a.length); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0; } return h; },
};
