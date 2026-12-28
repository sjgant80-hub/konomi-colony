// wgsl-gate.mjs — THE MUTATION GATE OVER THE GPU KERNEL (page/sim-gpu.js: the four WGSL shaders it writes and the host
// code that drives them). The method and the operators are live-weights' (vendor/live-weights/wgsl-gate.mjs and
// deep-gate.mjs): every mutant of the file (arithmetic, comparison, logic, plus and minus one, and the shader
// operators) is run through the battery in test/gpu-harness.html, on this machine's GPU in headless Chrome, held to the
// gated CPU kernel. A mutant the battery does not notice SURVIVES. Survivors are then run again on Chrome's software
// adapter (SwiftShader); a mutant either implementation notices is caught. A survivor of both is listed by line in the
// record, with a written reason when it changes nothing (wgsl-gate.baseline.json), and as a survivor when it has none.
//   node scripts/wgsl-gate.mjs [--pages N] [--no-software]     run the gate (needs a WebGPU adapter) → data/wgsl-gate.json
//   node scripts/wgsl-gate.mjs --check                          (CI) the record was made on page/sim-gpu.js's current bytes
//   node scripts/wgsl-gate.mjs --rebaseline                     apply the written reasons to the record already made
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { OPS } from '../vendor/live-weights/deep-gate.mjs';
import { openChrome, serve } from './chrome.mjs';

export const FILE = 'page/sim-gpu.js';
// the shader operators, as in live-weights' gate
export const WGSL_OPS = [['tanh(', 'sinh('], ['exp(', 'exp2('], ['sqrt(', 'inverseSqrt('], ['log(', 'log2('], [' % ', ' / '], ['select(0.0, 1.0,', 'select(1.0, 0.0,'], ['workgroupBarrier();', ''], ['storageBarrier();', '']];
const sha = (b) => createHash('sha256').update(b).digest('hex');
// the code part of each line: a mutant never lands in a // comment; the WGSL inside the template strings is code
const codeSpans = (src) => { const spans = []; let at = 0; for (const line of src.split('\n')) { const t = line.trimStart(); const c = t.startsWith('//') ? line.length - t.length : (line.indexOf(' // ') >= 0 ? line.indexOf(' // ') : line.length); spans.push([at, at + c]); at += line.length + 1; } return spans; };
export function mutantsOf(src) {
  const spans = codeSpans(src), inCode = (i) => spans.some(([a, b]) => i >= a && i < b), out = [];
  for (const [from, to] of [...OPS, ...WGSL_OPS]) { let i = src.indexOf(from); while (i !== -1) { if (inCode(i)) out.push({ line: src.slice(0, i).split('\n').length, col: i - src.lastIndexOf('\n', i), mutation: `${from.trim()} → ${to.trim() || '(removed)'}`, source: src.slice(0, i) + to + src.slice(i + from.length) }); i = src.indexOf(from, i + from.length); } }
  return out;
}
const key = (x) => `${x.line}:${x.col}:${x.mutation}`;
// settle(record, reasons): what became of every mutant the battery did not notice. Three things, never mixed:
//   equivalent  not one bit either implementation handed back changed, in any scene, AND a written reason says why none ever can
//   unreached   not one bit changed, and the written reason is that it differs only at an exact equality no scene produces
//   survived    anything else: a bit changed under the tolerance, or there is no written reason
const settle = (rec, baseline) => {
  const why = (x) => baseline.find((y) => key(y) === key(x) && typeof y.reason === 'string' && y.reason.length > 40);
  const still = (x) => x.bits instanceof Object && Object.values(x.bits).length > 0 && Object.values(x.bits).every((v) => v === 'same');
  const left = rec.results.filter((x) => !x.killed);
  const eq = left.filter((x) => still(x) && why(x) && why(x).kind !== 'unreached').map((x) => ({ ...x, reason: why(x).reason }));
  const un = left.filter((x) => still(x) && why(x) && why(x).kind === 'unreached').map((x) => ({ ...x, reason: why(x).reason }));
  const sv = left.filter((x) => !(still(x) && why(x)));
  return Object.assign(rec, { killed: rec.results.length - left.length, equivalent: eq.length, equivalents: eq, unreached: un.length, unreachedList: un, survived: sv.length, survivors: sv, clean: un.length + sv.length === 0 });
};

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/wgsl-gate.mjs')) {
  const a = process.argv.slice(2), src = readFileSync(FILE, 'utf8');
  const baseline = existsSync('wgsl-gate.baseline.json') ? JSON.parse(readFileSync('wgsl-gate.baseline.json', 'utf8')) : [];
  if (a.includes('--check')) {
    const r = existsSync('data/wgsl-gate.json') ? JSON.parse(readFileSync('data/wgsl-gate.json', 'utf8')) : null;
    const ok = !!r && r.sha256 === sha(src) && r.total > 0 && r.killed + r.equivalent + r.unreached + r.survived === r.total && r.results.length === r.total && r.survived === 0;
    console.log(ok ? `the shader gate's record was made on page/sim-gpu.js's bytes: ${r.killed} of ${r.total} mutants caught, ${r.equivalent} equivalent (not a bit changed, reason written), ${r.unreached} not reached (differ only at an exact equality), none unexplained, on ${r.adapter}` : 'the shader gate\'s record is missing or was made on other bytes of page/sim-gpu.js');
    process.exit(ok ? 0 : 1);
  }
  if (a.includes('--rebaseline')) {
    const r = JSON.parse(readFileSync('data/wgsl-gate.json', 'utf8'));
    if (r.sha256 !== sha(src)) { console.log('the record was made on other bytes of page/sim-gpu.js: run the gate'); process.exit(1); }
    settle(r, baseline); writeFileSync('data/wgsl-gate.json', JSON.stringify(r, null, 1) + '\n');
    console.log(`${r.clean ? 'CLEAN' : 'NOT CLEAN'} ${r.killed}/${r.total} caught · ${r.equivalent} equivalent · ${r.unreached} not reached · ${r.survived} unexplained  ${FILE}`);
    process.exit(0);
  }
  const J = +(a.includes('--pages') ? a[a.indexOf('--pages') + 1] : 3), ms = mutantsOf(src), t0 = Date.now();
  const srv = await serve(process.cwd()), results = new Array(ms.length), passes = [];
  // a long run can be cut short: what has been ruled on these bytes is kept, and a later run takes up where it stopped
  const PART = 'data/wgsl-gate.partial.json', part = existsSync(PART) ? JSON.parse(readFileSync(PART, 'utf8')) : null, kept = part && part.sha256 === sha(src) ? part : { sha256: sha(src), gpu: {}, swiftshader: {}, passes: {} };
  const save = () => writeFileSync(PART, JSON.stringify(kept) + '\n');
  const ready = 'new Promise((r) => { const f = () => (window.__ready ? r(true) : setTimeout(f, 50)); f(); })';
  for (const [pass, args] of [['gpu', []], ...(a.includes('--no-software') ? [] : [['swiftshader', ['--use-webgpu-adapter=swiftshader']]])]) {
    const all = pass === 'gpu' ? ms.map((_, i) => i) : results.map((r, i) => (r.killed ? -1 : i)).filter((i) => i >= 0);
    if (!all.length) break;
    for (const i of all) if (kept[pass][i]) results[i] = kept[pass][i];
    const todo = all.filter((i) => !kept[pass][i]);
    if (!todo.length) { passes.push(kept.passes[pass]); continue; }
    let b = await openChrome({ args }), pages = [];
    const fresh = async () => { pages = []; for (let j = 0; j < J; j++) { const p = await b.page(`${srv.url}/test/gpu-harness.html`); await p.eval(ready); pages.push(p); } };
    await fresh();
    const base = await pages[0].eval(`window.__battery(${JSON.stringify(src)})`, 900000);
    if (!base.ok) { console.log(`the battery fails on the unmutated kernel (${pass}):`, base.fails); await b.close(); srv.close(); process.exit(1); }
    console.log(`${pass}: ${base.checks} values agree (worst gap ${base.worst.toExponential(1)}) on ${base.adapter}; ${todo.length} mutants, ${J} pages`);
    passes.push({ pass, adapter: base.adapter + (pass === 'swiftshader' ? ' (software)' : ''), checks: base.checks, worst: base.worst, mutants: all.length, killed: all.filter((i) => kept[pass][i] && kept[pass][i].killed).length });
    kept.passes[pass] = passes[passes.length - 1];
    let next = 0, restarting = null; const suspects = [];
    // a failure that looks like the machine and not a wrong number: no device, a lost device, a timeout, a closed page
    const infra = (r) => !r.ok && (r.lost || /no GPU|Device|device|lost|timeout|mapAsync|Target closed|closed|WebSocket|not open/.test(String(r.fails[0])));
    const rule = (i, r, how) => {
      const m = ms[i];
      results[i] = { line: m.line, col: m.col, mutation: m.mutation, killed: !r.ok, pass: r.ok ? null : pass, by: r.ok ? null : String(r.fails[0]).slice(0, 140), ...(r.ok ? { bits: r.digest === base.digest ? 'same' : 'differ' } : {}), ...how };
      kept[pass][i] = results[i];
      if (!r.ok) passes[passes.length - 1].killed++; else console.log(`  ${pass} not noticed, line ${m.line}: ${m.mutation}`);
    };
    const one = async (j) => {
      while (next < todo.length) {
        const i = todo[next++], m = ms[i];
        if (restarting) await restarting;
        let r; try { r = await pages[j].eval(`window.__battery(${JSON.stringify(m.source)}, { first: true })`, 150000); } catch (e) { r = { ok: false, fails: [`${e.message}`] }; }
        // A mutant that hangs the GPU takes the device from every page of the browser, so its neighbours fail with it. None of
        // them is ruled here: each is set aside to be run alone, and the browser is started again for the rest.
        if (infra(r)) { suspects.push(i); restarting ??= (async () => { try { await b.close(); } catch {} b = await openChrome({ args }); await fresh(); restarting = null; })(); await restarting; }
        else rule(i, r, {});
        if (next % 20 === 0) { save(); console.log(`  ${pass} ${next}/${todo.length} · ${suspects.length} set aside · ${Math.round((Date.now() - t0) / 1000)} s`); }
      }
    };
    await Promise.all(pages.map((_, j) => one(j)));
    save();
    try { await b.close(); } catch {}
    // the ones set aside, each alone on a browser of its own: a mutant that brings the GPU down with nothing beside it is caught
    // by that; one that passes alone was a bystander and is ruled on its numbers like any other
    if (suspects.length) console.log(`  ${pass}: ${suspects.length} set aside, each now run alone`);
    for (const i of [...new Set(suspects)]) {
      let alone = null, r;
      try { alone = await openChrome({ args }); const p = await alone.page(`${srv.url}/test/gpu-harness.html`); await p.eval(ready); r = await p.eval(`window.__battery(${JSON.stringify(ms[i].source)}, { first: true })`, 300000); } catch (e) { r = { ok: false, fails: [`${e.message}`] }; }
      if (infra(r)) r = { ok: false, fails: ['alone on a browser of its own it brings the GPU down: ' + String(r.fails[0]).slice(0, 70)] };
      rule(i, r, { alone: true }); save();
      try { if (alone) await alone.close(); } catch {}
    }
    b = { close: async () => {} };
    await b.close();
  }
  srv.close();
  for (let i = 0; i < results.length; i++) if (results[i] && !results[i].killed) results[i] = { ...results[i], bits: Object.fromEntries(['gpu', 'swiftshader'].filter((ps) => kept[ps][i] && !kept[ps][i].killed).map((ps) => [ps, kept[ps][i].bits])) };
  const rec = settle({ v: 'konomi-colony-wgsl-gate/2', method: 'live-weights wgsl-gate (vendor/live-weights): every mutant on this machine\'s GPU; every one not noticed there again on Chrome\'s software adapter; anything that brought the GPU down, or stood beside one that did, again alone on a browser of its own. The battery grew while the gate ran: a mutant it did not notice was run again on the battery as it stands now, which has every check the earlier one had.', file: FILE, sha256: sha(src), when: new Date().toISOString(), adapter: passes.map((p) => p.adapter).join(' + '), passes, total: results.length, results, ops: [...OPS, ...WGSL_OPS].map(([f, t]) => `${f.trim()} → ${t.trim() || '(removed)'}`), seconds: Math.round((Date.now() - t0) / 1000) }, baseline);
  writeFileSync('data/wgsl-gate.json', JSON.stringify(rec, null, 1) + '\n');
  console.log(`${rec.clean ? 'CLEAN' : 'NOT CLEAN'} ${rec.killed}/${rec.total} caught · ${rec.equivalent} equivalent · ${rec.unreached} not reached · ${rec.survived} unexplained  ${FILE}  (${rec.seconds} s)`);
  process.exit(0);
}
