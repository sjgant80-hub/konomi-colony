// wgsl-gate.mjs — the mutation gate over the WebGPU kernel (page/gpu.js: the three WGSL shaders it writes and the host code
// that drives them). Every mutant of the file (the deep gate's arithmetic and witness operators, applied to the JS AND to the
// WGSL text, plus the shader operators: tanh, exp, sqrt, log, %, select, and each barrier removed) is run through the battery
// in test/gpu-harness.html, on this machine's GPU in the installed browser, held to the gated CPU kernel. A mutant the
// battery does not catch SURVIVES. Two WebGPU implementations judge: this machine's GPU first, then every survivor again on
// Chrome's software adapter (SwiftShader), which runs lanes and treats stray writes differently; a mutant either catches is
// caught. A mutant neither catches is clean only with a written reason in wgsl-gate.baseline.json (an equivalent mutant on
// both implementations); any other survivor fails the gate. Writes data/wgsl-gate.json, bound to the SHA-256 of page/gpu.js.
//   node scripts/wgsl-gate.mjs [--pages N]      run the gate (needs a WebGPU adapter)
//   node scripts/wgsl-gate.mjs --check          CI: the record is clean and was made on page/gpu.js's current bytes
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { OPS } from './deep-gate.mjs';
import { open, serve } from '../test/browser.mjs';

export const FILE = 'page/gpu.js';
export const WGSL_OPS = [['tanh(', 'sinh('], ['exp(', 'exp2('], ['sqrt(', 'inverseSqrt('], ['log(', 'log2('], [' % ', ' / '], ['select(0.0, 1.0,', 'select(1.0, 0.0,'], ['workgroupBarrier();', ''], ['storageBarrier();', '']];
const sha = (b) => createHash('sha256').update(b).digest('hex');
// the code part of each line (a mutant never lands in a // comment); the WGSL inside the template strings is code
const codeSpans = (src) => { const spans = []; let at = 0; for (const line of src.split('\n')) { const t = line.trimStart(); const c = t.startsWith('//') ? line.length - t.length : (line.indexOf(' // ') >= 0 ? line.indexOf(' // ') : line.length); spans.push([at, at + c]); at += line.length + 1; } return spans; };
export function mutantsOf(src) {
  const spans = codeSpans(src), inCode = (i) => spans.some(([a, b]) => i >= a && i < b), out = [];
  for (const [from, to] of [...OPS, ...WGSL_OPS]) { let i = src.indexOf(from); while (i !== -1) { if (inCode(i)) out.push({ line: src.slice(0, i).split('\n').length, mutation: `${from.trim()} → ${to.trim() || '(removed)'}`, source: src.slice(0, i) + to + src.slice(i + from.length) }); i = src.indexOf(from, i + from.length); } }
  return out;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/wgsl-gate.mjs')) {
  const a = process.argv.slice(2), src = readFileSync(FILE, 'utf8');
  if (a.includes('--check')) {
    const r = existsSync('data/wgsl-gate.json') ? JSON.parse(readFileSync('data/wgsl-gate.json', 'utf8')) : null;
    const ok = !!r && r.clean === true && r.sha256 === sha(src) && r.survived === 0 && r.killed + r.equivalent === r.total && r.total > 0;
    console.log(ok ? `the WGSL gate record is clean on page/gpu.js's bytes: ${r.killed}/${r.total} caught, ${r.equivalent} equivalent with reasons, on ${r.adapter}` : 'the WGSL gate record is missing, not clean, or was made on other bytes of page/gpu.js');
    process.exit(ok ? 0 : 1);
  }
  // --rebaseline: apply wgsl-gate.baseline.json's written reasons to the record already made on these bytes (no rerun)
  if (a.includes('--rebaseline')) {
    const r = JSON.parse(readFileSync('data/wgsl-gate.json', 'utf8')), base = existsSync('wgsl-gate.baseline.json') ? JSON.parse(readFileSync('wgsl-gate.baseline.json', 'utf8')) : [];
    if (r.sha256 !== sha(src)) { console.log('the record was made on other bytes of page/gpu.js: run the gate'); process.exit(1); }
    const why = (x) => base.find((y) => y.line === x.line && y.mutation === x.mutation && typeof y.reason === 'string' && y.reason.length > 40);
    const left = r.results.filter((x) => !x.killed), eq = left.filter((x) => why(x)).map((x) => ({ ...x, reason: why(x).reason })), sv = left.filter((x) => !why(x));
    Object.assign(r, { equivalent: eq.length, equivalents: eq, survived: sv.length, survivors: sv, clean: sv.length === 0 });
    writeFileSync('data/wgsl-gate.json', JSON.stringify(r, null, 1) + '\n');
    console.log(`${r.clean ? 'CLEAN' : 'NOT CLEAN'} ${r.killed}/${r.total} caught · ${r.equivalent} equivalent (written reasons) · ${r.survived} survived  ${FILE}`);
    process.exit(r.clean ? 0 : 1);
  }
  const J = +(a.includes('--pages') ? a[a.indexOf('--pages') + 1] : 3), ms = mutantsOf(src), t0 = Date.now();
  const srv = await serve(process.cwd()), results = new Array(ms.length), passes = [];
  const baseline = existsSync('wgsl-gate.baseline.json') ? JSON.parse(readFileSync('wgsl-gate.baseline.json', 'utf8')) : [];
  for (const [pass, args] of [['gpu', []], ['swiftshader', ['--use-webgpu-adapter=swiftshader']]]) {
  const todo = pass === 'gpu' ? ms.map((_, i) => i) : results.map((r, i) => (r.killed ? -1 : i)).filter((i) => i >= 0);
  if (!todo.length) break;
  let b = await open({ args }), pages = [];
  const fresh = async () => { pages = []; for (let j = 0; j < J; j++) pages.push(await b.page(`${srv.url}/test/gpu-harness.html`)); };
  await fresh();
  const adapter =  await pages[0].eval('(async () => { const a = await navigator.gpu.requestAdapter(); const i = a.info || {}; return `${i.vendor} ${i.architecture}`; })()');
  const base = await pages[0].eval(`window.__battery(${JSON.stringify(src)})`, 300000);
  if (!base.ok) { console.log(`the battery fails on the unmutated kernel on ${adapter}:`, base.fails); await b.close(); srv.close(); process.exit(1); }
  console.log(`${pass}: ${base.checks} checks agree (worst gap ${base.worst.toExponential(1)}) on ${adapter}; ${todo.length} mutants`);
  passes.push({ pass, adapter, checks: base.checks, worst: base.worst, mutants: todo.length, killed: 0 });
  let next = 0, restarting = null;
  const one = async (j) => {
    while (next < todo.length) {
      const i = todo[next++], m = ms[i];
      // a failure that looks like the machine, not the mutant (no device, a lost device, a timeout): restart the browser, prove
      // the unmutated kernel still passes there, and run the mutant again on its own; only a repeat counts as caught
      const infra = (r) => !r.ok && (r.lost || /no GPU device|Device|device|lost|timeout|mapAsync/.test(String(r.fails[0])));
      const tryOne = async () => { try { return await pages[j].eval(`window.__battery(${JSON.stringify(m.source)}, { first: true })`, 90000); } catch (e) { return { ok: false, fails: [`${e.message}`] }; } };
      let r = await tryOne(), rechecked = false;
      if (infra(r)) {
        restarting ??= (async () => { await b.close(); b = await open({ args }); await fresh(); const h = await pages[0].eval(`window.__battery(${JSON.stringify(src)}, { first: true })`, 300000); if (!h.ok) throw new Error('the unmutated kernel fails after a restart: ' + h.fails[0]); restarting = null; })();
        await restarting; r = await tryOne(); rechecked = true;
        if (infra(r)) { restarting ??= (async () => { await b.close(); b = await open({ args }); await fresh(); restarting = null; })(); await restarting; }
      }
      results[i] = { line: m.line, mutation: m.mutation, killed: !r.ok, pass: r.ok ? null : pass, by: r.ok ? null : String(r.fails[0]).slice(0, 140), rechecked };
      if (!r.ok) passes[passes.length - 1].killed++;
      if (r.ok) console.log(`  ${pass} SURVIVED line ${m.line}: ${m.mutation}`);
      if (next % 25 === 0) console.log(`  ${pass} ${next}/${todo.length} · ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  };
  await Promise.all(pages.map((_, j) => one(j)));
  await b.close();
  }
  srv.close();
  // a survivor of both implementations is clean only with a written reason (matched by line and mutation)
  const why = (r) => baseline.find((x) => x.line === r.line && x.mutation === r.mutation && typeof x.reason === 'string' && x.reason.length > 40);
  const left = results.filter((r) => !r.killed), equivalent = left.filter((r) => why(r)).map((r) => ({ ...r, reason: why(r).reason })), survived = left.filter((r) => !why(r));
  const adapter = passes.map((p) => p.adapter).join(' + ');
  const rec = { v: 'live-weights-wgsl-gate/2', file: FILE, sha256: sha(src), adapter, passes, total: results.length, killed: results.length - left.length, equivalent: equivalent.length, survived: survived.length, clean: survived.length === 0, equivalents: equivalent, ops: [...OPS, ...WGSL_OPS].map(([f, t]) => `${f.trim()} → ${t.trim() || '(removed)'}`), seconds: Math.round((Date.now() - t0) / 1000), survivors: survived, results };
  writeFileSync('data/wgsl-gate.json', JSON.stringify(rec, null, 1) + '\n');
  console.log(`${rec.clean ? 'CLEAN' : 'NOT CLEAN'} ${rec.killed}/${rec.total} caught · ${rec.equivalent} equivalent (written reasons) · ${rec.survived} survived  ${FILE}  (${rec.seconds} s)`);
  process.exit(rec.clean ? 0 : 1);
}
