// gates.mjs — run the witness mutation gate on every kernel and record the result in data/gates.json.
//   node scripts/gates.mjs [--only <file>]     run the gate (witness v0.6 is vendored: vendor/witness/witness.mjs)
//   node scripts/gates.mjs --record            (CI) the committed record lists exactly the gated files, each CLEAN,
//                                              made on those files' current bytes
// Nothing is baselined and nothing is exempted by default: there is no witness.baseline.json in this repository. Where a
// mutant could not be killed because it changed nothing, the kernel was rewritten until no such mutant exists.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const GATED = readdirSync('kernel').filter((f) => f.endsWith('.mjs')).sort().map((f) => [`kernel/${f}`, [f === 'params.mjs' ? 'test/sky.test.mjs' : `test/${f.replace('.mjs', '.test.mjs')}`]]);
export const NOT_GATED = {
  'src/assays.mjs, src/run.mjs': 'the harness that builds a tank, calls the gated kernels frame by frame and hands their counts to kernel/measure.mjs. It decides nothing a kernel does not. Gated by reproduction: test/identity.test.mjs re-runs it from a seed and the numbers come back exactly.',
  'page/**, index.html': 'the I/O shell: canvas, WebGPU, WebGL, pointer, keyboard, sound, files. It holds no rule of the simulation. On start it runs the GPU step and the gated kernel side by side on the same ants and refuses the GPU if they disagree; test/page.test.mjs and scripts/walk.mjs drive the built page in Chrome.',
  'page/sim-gpu.js': 'the kernels restated in WGSL for the GPU. Held to the gated kernels value by value by scripts/gpu-parity.mjs (data/gpu-parity.json), and put through its own mutation gate by scripts/wgsl-gate.mjs (live-weights\' method; data/wgsl-gate.json), on this machine\'s GPU and on Chrome\'s software adapter.',
  'scripts/**': 'build, seal, gate and science scripts: they produce files, they are not shipped, and each has a --check that CI runs.',
  'vendor/**': 'other estate organs, byte for byte, each pinned by SHA-256 in its SOURCE.json and gated in its own repository; test/vendor.test.mjs fails on any drift.',
};
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/gates.mjs')) {
  const committed = existsSync('data/gates.json') ? JSON.parse(readFileSync('data/gates.json', 'utf8')) : { files: {} };
  if (args.includes('--record')) {
    const rows = Object.entries(committed.files || {});
    const same = JSON.stringify(rows.map(([f]) => f).sort()) === JSON.stringify(GATED.map(([f]) => f).sort());
    const stale = rows.filter(([f, r]) => !existsSync(f) || r.sha256 !== sha(f)).map(([f]) => f);
    const ok = same && stale.length === 0 && committed.clean === true && rows.every(([, r]) => r.clean === true && r.total > 0 && r.killed === r.total && r.ignored === 0) && committed.total === rows.reduce((a, [, r]) => a + r.total, 0);
    console.log(ok ? `the gate record lists all ${rows.length} kernels, each CLEAN on its current bytes: ${committed.killed}/${committed.total} mutants killed, none baselined` : `the gate record is incomplete, not clean, or was made on other bytes${stale.length ? ' of ' + stale.join(', ') : ''}`);
    process.exit(ok ? 0 : 1);
  }
  const files = Object.fromEntries(Object.entries(committed.files || {}).filter(([f]) => GATED.some(([g]) => g === f)));
  let bad = 0;
  for (const [file, tests] of GATED) {
    if (only && only !== file) continue;
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ['vendor/witness/witness.mjs', 'mutate', file, '--cap', '100000', '--timeout', '120000', '--test', 'node', '--test', ...tests], { encoding: 'utf8', maxBuffer: 64 << 20 });
    const out = r.stdout || '';
    let j = null;
    try { j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); } catch { j = null; }
    const got = j ? { total: j.total, killed: j.killed, ignored: (j.ignored || []).length, clean: j.clean === true, sha256: sha(file), tests, seconds: Math.round((Date.now() - t0) / 1000) } : { total: 0, killed: 0, ignored: 0, clean: false, sha256: sha(file), tests, seconds: 0 };
    if (!got.clean) bad++;
    console.log(`${got.clean ? 'CLEAN    ' : 'NOT CLEAN'} ${String(got.killed).padStart(3)}/${String(got.total).padEnd(3)} ${file}  (${got.seconds} s)`);
    if (j && !got.clean) for (const s of j.survived || []) console.log('   survivor: ' + JSON.stringify(s).slice(0, 220));
    files[file] = got;
  }
  const rows = Object.values(files), total = rows.reduce((a, f) => a + f.total, 0), killed = rows.reduce((a, f) => a + f.killed, 0);
  writeFileSync('data/gates.json', JSON.stringify({ v: 'konomi-colony-gates/1', witness: 'v0.6 (vendor/witness)', total, killed, baselined: 0, clean: rows.length === GATED.length && rows.every((f) => f.clean), files, notGated: NOT_GATED }, null, 1) + '\n');
  console.log(`${killed}/${total} mutants killed across ${rows.length} of ${GATED.length} kernels, none baselined`);
  process.exit(bad ? 1 : 0);
}
