// gpu-parity.mjs — THE GPU STEP AGAINST THE GATED KERNEL, in headless Chrome on this machine's GPU. Every scene of
// test/gpu-harness.html is run one frame (or two) on the kernel and on the GPU from the identical state, and every number
// of the tank and of every ant is compared. Then six model numbers are changed on the GPU side only, one at a time: the
// battery must notice each. Writes data/gpu-parity.json, bound to the SHA-256 of page/sim-gpu.js and to the battery's own
// bytes (test/gpu-harness.html and every kernel file it imports).
//   node scripts/gpu-parity.mjs [--swiftshader]     run it
//   node scripts/gpu-parity.mjs --check             (CI) the record passes and was made on page/sim-gpu.js's and the battery's current bytes
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openChrome, serve } from './chrome.mjs';
import { MODEL } from '../kernel/params.mjs';
import { batterySha } from './wgsl-gate.mjs';

const FILE = 'page/sim-gpu.js', sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
// one model number each from the compass, learning, the tank, steering, digging and touch, each nudged
export const WRONG = [['RING_TAU', MODEL.RING_TAU - 0.05], ['ETA', MODEL.ETA * 2], ['FOOD_SRC', MODEL.FOOD_SRC * 2], ['G_MB', MODEL.G_MB - 1], ['DIG', MODEL.DIG + 0.01], ['G_TOUCH', MODEL.G_TOUCH - 0.01]];
if (process.argv.includes('--check')) {
  const r = existsSync('data/gpu-parity.json') ? JSON.parse(readFileSync('data/gpu-parity.json', 'utf8')) : null;
  const ok = !!r && r.ok === true && r.sha256 === sha(FILE) && r.battery === batterySha() && r.checks > 100000 && r.negatives.caught === r.negatives.total && r.negatives.total === WRONG.length;
  console.log(ok ? `the GPU record passes on page/sim-gpu.js's bytes: ${r.scenes} scenes, ${r.checks} values, worst gap ${r.worst.toExponential(1)}, ${r.negatives.caught}/${r.negatives.total} wrong numbers noticed, on ${r.adapter}` : 'the GPU record is missing, failing, or was made on other bytes of page/sim-gpu.js or of the battery');
  process.exit(ok ? 0 : 1);
}
const sw = process.argv.includes('--swiftshader');
const srv = await serve(process.cwd()), b = await openChrome({ args: sw ? ['--use-webgpu-adapter=swiftshader'] : [] });
try {
  const page = await b.page(`${srv.url}/test/gpu-harness.html`);
  await page.eval('new Promise((r) => { const f = () => (window.__ready ? r(true) : setTimeout(f, 50)); f(); })');
  const t0 = Date.now();
  const r = await page.eval('window.__parity().catch((e) => ({ ok: false, fails: [String(e && e.stack || e)] }))', 900000);
  const scenes = await page.eval('window.__SCENES.length');
  const negatives = [];
  if (r.ok) for (const [key, value] of WRONG) { const n = await page.eval(`window.__wrong(${JSON.stringify(key)}, ${value})`, 300000); negatives.push({ number: key, is: MODEL[key], setTo: value, noticed: !n.ok, by: n.ok ? null : String(n.fails[0]).slice(0, 120) }); }
  const rec = { v: 'konomi-colony-gpu-parity/1', when: new Date().toISOString(), file: FILE, sha256: sha(FILE), battery: batterySha(), adapter: r.adapter + (sw ? ' (software)' : ''), ok: r.ok === true, scenes, checks: r.checks, worst: r.worst, fails: r.fails || [], negatives: { total: negatives.length, caught: negatives.filter((n) => n.noticed).length, each: negatives }, seconds: Math.round((Date.now() - t0) / 1000) };
  if (!sw) writeFileSync('data/gpu-parity.json', JSON.stringify(rec, null, 1) + '\n');
  console.log(`${rec.ok ? 'PASS' : 'FAIL'} ${scenes} scenes · ${rec.checks} values · worst gap ${Number(rec.worst).toExponential(1)} · ${rec.negatives.caught}/${rec.negatives.total} wrong numbers noticed · ${rec.adapter} · ${rec.seconds} s`);
  for (const f of rec.fails) console.log('  ' + f);
  for (const n of negatives) if (!n.noticed) console.log(`  NOT NOTICED: ${n.number} set to ${n.setTo}`);
  process.exitCode = rec.ok && rec.negatives.caught === rec.negatives.total ? 0 : 1;
} finally { await b.close(); srv.close(); }
