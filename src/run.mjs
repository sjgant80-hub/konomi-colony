// run.mjs — THE SEALED RUN. Eight arms, eight fresh seeds, the three assays, and the rulings of kernel/verdict.mjs.
//   node src/run.mjs --all [--jobs 4]      every run not yet on disk (data/runs/), in parallel, then the record
//   node src/run.mjs --one <arm> <seed>    one run → data/runs/<arm>-<seed>.json
//   node src/run.mjs --assemble            data/runs/*.json → data/run.json, ruled
// A sealed seed is refused unless SEAL.json verifies against the files on disk; the digest it ran under is recorded in
// every run file. This file decides nothing: the tank and the ants are kernel/, the numbers are kernel/measure.mjs, the
// rulings are kernel/verdict.mjs.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { forage, choice, TANK, GENOME, ARENA } from './assays.mjs';
import { judge, PLAN, BANDS, DISSOCIATIONS, CONTROLS, MARGIN, WINS } from '../kernel/verdict.mjs';
import { stats } from '../kernel/measure.mjs';
import { MODES } from '../kernel/colony.mjs';
import { sealDigest } from '../scripts/seal.mjs';

export const SEALED = Object.freeze({ seeds: [9001, 9002, 9003, 9004, 9005, 9006, 9007, 9008], N: 64, K: 512, frames: 12000, choiceDice: 8 });
export const DEV_SEEDS = Object.freeze([1, 2, 3, 4, 5, 7, 9, 12, 99]);
export const ARMS = Object.freeze([...MODES, 'night']);
export const STATS = Object.freeze(['hvRatio', 'hvErrBL', 'hvDistBL', 'ratePerK', 'earlyPerK', 'latePerK', 'firstTrail', 'choiceShare', 'sparsityPct', 'routedPct', 'efficiency', 'delivered', 'grasps']);

/** one(arm, seed, cfg) → the numbers of one run. arm 'night' is the circuit with no daylight. */
export function one(arm, seed, cfg) {
  const c = cfg || SEALED, mode = arm === 'night' ? 'circuit' : arm, t0 = Date.now();
  const r = forage({ mode, seed, N: c.N, K: c.K, frames: c.frames, daylight: arm === 'night' ? 0 : 1 }), n = r.numbers;
  let a = 0, b = 0, none = 0, ra = 0, rb = 0, na = 0, nb = 0;
  if (mode !== 'scripted') for (let s = 1; s <= c.choiceDice; s++) { const ch = choice(r.col, s * 131); a += ch.a; b += ch.b; none += ch.none; ra += ch.rewardedA; rb += ch.rewardedB; na += ch.byWins[0][0]; nb += ch.byWins[0][1]; }
  return {
    arm, seed, config: { N: c.N, K: c.K, frames: c.frames, choiceDice: c.choiceDice, tank: TANK, arena: ARENA, genome: GENOME },
    numbers: { ...n, firstTrail: n.firstTrail < 0 ? c.frames : n.firstTrail, firstTrailSeen: n.firstTrail >= 0, choiceA: a, choiceB: b, choiceNone: none, rewardedA: ra, rewardedB: rb, naiveA: na, naiveB: nb, choiceShare: ra + rb > 0 ? ra / (ra + rb) : NaN, naiveShare: na + nb > 0 ? na / (na + nb) : NaN },
    seconds: Math.round((Date.now() - t0) / 1000),
  };
}

/** assemble(runs) → the record: every arm's numbers per seed, their mean and spread, and every ruling of the plan. */
export function assemble(runs, seeds) {
  const table = {}, summary = {}, missing = [];
  for (const arm of ARMS) {
    table[arm] = {}; summary[arm] = {};
    const mine = seeds.map((s) => runs.find((r) => r.arm === arm && r.seed === s) || null);
    for (const [i, r] of mine.entries()) if (!r) missing.push(`${arm}-${seeds[i]}`);
    for (const st of STATS) { table[arm][st] = mine.map((r) => (r ? r.numbers[st] : NaN)); summary[arm][st] = stats(table[arm][st]); }
  }
  return { table, summary, missing, rulings: judge(table) };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('src/run.mjs')) {
  const a = process.argv.slice(2), file = (arm, seed) => `data/runs/${arm}-${seed}.json`;
  const guard = (seed) => { if (!SEALED.seeds.includes(seed)) return 'dev'; const d = sealDigest({ check: true }); if (!d.ok) { console.error('refusing a sealed seed: ' + d.why); process.exit(1); } return d.digest; };
  if (a[0] === '--one') {
    const arm = a[1], seed = +a[2];
    if (!ARMS.includes(arm) || !Number.isInteger(seed)) { console.error('usage: node src/run.mjs --one <arm> <seed>'); process.exit(2); }
    const seal = guard(seed), r = one(arm, seed);
    mkdirSync('data/runs', { recursive: true });
    writeFileSync(file(arm, seed), JSON.stringify({ v: 'konomi-colony-run/1', seal, ...r }, null, 1) + '\n');
    console.log(`${arm} ${seed}: food ${r.numbers.ratePerK.toFixed(2)}/k · home vector ${r.numbers.hvErrBL.toFixed(2)} BL at ${r.numbers.hvDistBL.toFixed(1)} · choice ${r.numbers.rewardedA}:${r.numbers.rewardedB} · KC ${r.numbers.sparsityPct.toFixed(2)} % · ${r.seconds} s`);
  } else if (a[0] === '--all') {
    const jobs = a.includes('--jobs') ? +a[a.indexOf('--jobs') + 1] : 4, seal = guard(SEALED.seeds[0]);
    const todo = []; for (const seed of SEALED.seeds) for (const arm of ARMS) if (!existsSync(file(arm, seed))) todo.push([arm, seed]);
    console.log(`${todo.length} runs to do under seal ${String(seal).slice(0, 16)}, ${jobs} at a time`);
    let next = 0, fail = 0;
    const worker = () => new Promise((done) => { const step = () => { if (next >= todo.length) return done(); const [arm, seed] = todo[next++]; const p = spawn(process.execPath, ['src/run.mjs', '--one', arm, String(seed)], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => process.stdout.write(d)); p.on('exit', (code) => { if (code !== 0) fail++; step(); }); }; step(); });
    await Promise.all(Array.from({ length: jobs }, worker));
    if (fail) { console.error(`${fail} run(s) failed`); process.exit(1); }
  }
  if (a[0] === '--assemble' || a[0] === '--all') {
    const runs = existsSync('data/runs') ? readdirSync('data/runs').filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync('data/runs/' + f, 'utf8'))) : [];
    const sealed = runs.filter((r) => SEALED.seeds.includes(r.seed)), seals = [...new Set(sealed.map((r) => r.seal))];
    const rec = assemble(sealed, SEALED.seeds);
    const out = { v: 'konomi-colony-record/1', seal: seals.length === 1 ? seals[0] : null, seals, runs: sealed.length, expected: ARMS.length * SEALED.seeds.length, seeds: SEALED.seeds, config: sealed[0] ? sealed[0].config : null, margin: MARGIN, wins: WINS, plan: PLAN, bands: BANDS, dissociations: DISSOCIATIONS, controls: CONTROLS, ...rec, seconds: sealed.reduce((s, r) => s + r.seconds, 0) };
    writeFileSync('data/run.json', JSON.stringify(out, null, 1) + '\n');
    console.log(`\n${sealed.length}/${out.expected} sealed runs · seal ${String(out.seal).slice(0, 16)}${rec.missing.length ? ' · MISSING ' + rec.missing.join(' ') : ''}`);
    for (const m of rec.rulings.measures) console.log(`  ${m.ruling.padEnd(9)} ${m.id.padEnd(28)} ` + m.comparisons.map((c) => `vs ${c.control}: x${Number.isFinite(c.ratio) ? c.ratio.toFixed(2) : c.ratio}, ${Math.round(c.wins * c.n)}/${c.n} seeds`).join(' · '));
    for (const b of rec.rulings.bands) console.log(`  ${b.ruling.padEnd(9)} ${b.id.padEnd(28)} ${Number(b.value).toFixed(3)} against ${b.lo}..${b.hi}`);
    for (const d of rec.rulings.dissociations) console.log(`  ${d.ruling.padEnd(9)} ${d.id.padEnd(28)} broke ${d.breaks}: ${d.broke.beats} · spared ${d.spares}: ${d.spared.every((s) => s.beats)}`);
  }
}
