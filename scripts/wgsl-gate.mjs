// wgsl-gate.mjs — THE MUTATION GATE OVER THE GPU KERNEL (page/sim-gpu.js: the four WGSL shaders it writes and the host
// code that drives them). The method and the operators are live-weights' (vendor/live-weights/wgsl-gate.mjs and
// deep-gate.mjs): every mutant of the file (arithmetic, comparison, logic, plus and minus one, and the shader
// operators) is run through the battery in test/gpu-harness.html, on this machine's GPU in headless Chrome, held to the
// gated CPU kernel. A mutant the battery does not notice SURVIVES. Survivors are then run again on Chrome's software
// adapter (SwiftShader); a mutant either implementation notices is caught. A survivor of both is listed by line in the
// record, with a written reason when it changes nothing (wgsl-gate.baseline.json), and as a survivor when it has none.
// The record is bound to the kernel's bytes and to the battery's (test/gpu-harness.html and every kernel file it imports):
// change any of them and what was ruled before is thrown away, and the bytes are looked at again whenever a browser is
// started and before the record is written, so every record is ONE battery over every mutant. A mutant that ends in an error
// and not in numbers is caught only when the kernel as written, run alone straight after under the same limit, finishes and
// holds. A catch made in a browser while its GPU was being taken is made again once, in a browser of its own.
//   node scripts/wgsl-gate.mjs [--pages N] [--no-software]     run the gate (needs a WebGPU adapter) → data/wgsl-gate.json
//   node scripts/wgsl-gate.mjs --only 102,430                   rule the mutants on those lines now; a whole run takes up the rest
//   node scripts/wgsl-gate.mjs --check                          (CI) the record was made on page/sim-gpu.js's current bytes
//   node scripts/wgsl-gate.mjs --rebaseline                     apply the written reasons to the record already made
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import { OPS } from '../vendor/live-weights/deep-gate.mjs';
import { openChrome, serve } from './chrome.mjs';

export const FILE = 'page/sim-gpu.js', BATTERY = 'test/gpu-harness.html';
// the shader operators, as in live-weights' gate
export const WGSL_OPS = [['tanh(', 'sinh('], ['exp(', 'exp2('], ['sqrt(', 'inverseSqrt('], ['log(', 'log2('], [' % ', ' / '], ['select(0.0, 1.0,', 'select(1.0, 0.0,'], ['workgroupBarrier();', ''], ['storageBarrier();', '']];
const sha = (b) => createHash('sha256').update(b).digest('hex');
// the battery is the harness page and every kernel file it imports, directly or through another: one hash over all of them
export const batteryFiles = () => { const seen = new Set(), walk = (f) => { if (seen.has(f)) return; seen.add(f); for (const m of readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) walk(posix.normalize(posix.dirname(f) + '/' + m[1])); }; walk(BATTERY); return [...seen].sort(); };
export const batterySha = () => sha(batteryFiles().map((f) => `${f}:${sha(readFileSync(f, 'utf8'))}`).join('\n'));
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
//   survived    anything else: a bit changed under the tolerance, or there is no written reason, or it was never ruled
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
  const a = process.argv.slice(2), src = readFileSync(FILE, 'utf8'), bat = batterySha();
  const baseline = existsSync('wgsl-gate.baseline.json') ? JSON.parse(readFileSync('wgsl-gate.baseline.json', 'utf8')) : [];
  if (a.includes('--check')) {
    const r = existsSync('data/wgsl-gate.json') ? JSON.parse(readFileSync('data/wgsl-gate.json', 'utf8')) : null;
    const ok = !!r && r.sha256 === sha(src) && !!r.battery && r.battery.sha256 === bat && r.total > 0 && r.killed + r.equivalent + r.unreached + r.survived === r.total && r.results.length === r.total && r.survived === 0;
    console.log(ok ? `the shader gate's record was made on page/sim-gpu.js's bytes and on this battery's: ${r.killed} of ${r.total} mutants caught, ${r.equivalent} equivalent (not a bit changed, reason written), ${r.unreached} not reached (differ only at an exact equality), none unexplained, on ${r.adapter}` : 'the shader gate\'s record is missing, or was made on other bytes of page/sim-gpu.js or of the battery (test/gpu-harness.html and the kernel files it imports)');
    process.exit(ok ? 0 : 1);
  }
  if (a.includes('--rebaseline')) {
    const r = JSON.parse(readFileSync('data/wgsl-gate.json', 'utf8'));
    if (r.sha256 !== sha(src) || !r.battery || r.battery.sha256 !== bat) { console.log('the record was made on other bytes of page/sim-gpu.js or of the battery: run the gate'); process.exit(1); }
    settle(r, baseline); writeFileSync('data/wgsl-gate.json', JSON.stringify(r, null, 1) + '\n');
    console.log(`${r.clean ? 'CLEAN' : 'NOT CLEAN'} ${r.killed}/${r.total} caught · ${r.equivalent} equivalent · ${r.unreached} not reached · ${r.survived} unexplained  ${FILE}`);
    process.exit(0);
  }
  const J = +(a.includes('--pages') ? a[a.indexOf('--pages') + 1] : 3), ms = mutantsOf(src), t0 = Date.now(), only = a.includes('--only') ? new Set(String(a[a.indexOf('--only') + 1]).split(',').map(Number)) : null;
  const srv = await serve(process.cwd()), results = new Array(ms.length), passes = [];
  // a long run can be cut short: what has been ruled on these bytes is kept, and a later run takes up where it stopped
  const PART = 'data/wgsl-gate.partial.json', part = existsSync(PART) ? JSON.parse(readFileSync(PART, 'utf8')) : null, kept = part && part.sha256 === sha(src) && part.battery === bat ? part : { sha256: sha(src), battery: bat, gpu: {}, swiftshader: {}, passes: {}, seconds: 0 };
  const before = kept.seconds || 0, unruled = { gpu: new Set(), swiftshader: new Set() }, save = () => { kept.seconds = before + Math.round((Date.now() - t0) / 1000); writeFileSync(PART, JSON.stringify(kept) + '\n'); };
  console.log(kept === part ? `taking up a run on these bytes and this battery: ${Object.keys(kept.gpu).length} of ${ms.length} mutants already ruled on the GPU` : `a whole run on one battery: ${ms.length} mutants, nothing kept from before`);
  const sameBytes = () => { if (batterySha() !== bat || sha(readFileSync(FILE, 'utf8')) !== sha(src)) { console.log('the battery or page/sim-gpu.js changed on disk while the gate ran: nothing more is ruled on a mixture. Run it again.'); process.exit(1); } };
  const ready = 'new Promise((r) => { const f = () => (window.__ready ? r(true) : setTimeout(f, 50)); f(); })';
  for (const [pass, args] of [['gpu', []], ...(a.includes('--no-software') ? [] : [['swiftshader', ['--use-webgpu-adapter=swiftshader']]])]) {
    const all = pass === 'gpu' ? ms.map((_, i) => i) : results.map((r, i) => (r.killed ? -1 : i)).filter((i) => i >= 0);
    if (!all.length) break;
    for (const i of all) if (kept[pass][i]) results[i] = kept[pass][i];
    const todo = all.filter((i) => !kept[pass][i] && (!only || only.has(ms[i].line)));
    if (!todo.length) { passes.push(kept.passes[pass]); continue; }
    let b = { close: async () => {} }, pages = [], gen = 0;
    const fresh = async () => { sameBytes(); pages = []; for (let j = 0; j < J; j++) { const p = await b.page(`${srv.url}/test/gpu-harness.html`); await p.eval(ready); pages.push(p); } };
    // start(): a new browser with the test page ready on every page of it. One that will not come up (the machine is busy, the
    // GPU is still coming back) is tried again; six failures running end the run, with what is ruled so far kept.
    const start = async () => {
      for (let go = 0; ; go++) {
        try { try { await b.close(); } catch {} b = await openChrome({ args }); await fresh(); gen++; return; } catch (e) {
          if (go >= 5) { save(); console.log(`Chrome did not come up with the test page six times running (${String(e && e.message).slice(0, 80)}): what is ruled so far is kept in ${PART}; run the gate again and it takes up the rest`); try { await b.close(); } catch {} srv.close(); process.exit(1); }
          await new Promise((on) => setTimeout(on, 20000));
        }
      }
    };
    // a failure that looks like the machine and not a wrong number: no device, a lost device, a timeout, a closed browser
    const infra = (r) => !r.ok && (r.lost || /no GPU|Device|device|lost|timeout|mapAsync|Target closed|closed|WebSocket|not open/.test(String(r.fails[0])));
    await start();
    let base = null, baseMs = 0;
    for (let go = 0; go < 3; go++) {
      const tb = Date.now(); try { base = await pages[0].eval(`window.__battery(${JSON.stringify(src)})`, 900000); } catch (e) { base = { ok: false, fails: [`${e.message}`] }; } baseMs = Date.now() - tb;
      if (base.ok || !infra(base) || go === 2) break;
      console.log(`  ${pass}: the kernel as written ended in an error and not in numbers (${String(base.fails[0]).slice(0, 80)}); a new browser, and again`); await start();
    }
    const POOL = Math.max(150000, 6 * baseMs), LONE = Math.max(300000, 8 * baseMs);
    if (!base.ok) { console.log(`the battery fails on the unmutated kernel (${pass}):`, base.fails); await b.close(); srv.close(); process.exit(1); }
    console.log(`${pass}: ${base.checks} values agree (worst gap ${base.worst.toExponential(1)}) on ${base.adapter} in ${Math.round(baseMs / 1000)} s; ${todo.length} mutants, ${J} pages; each has ${Math.round(POOL / 1000)} s among the others and ${Math.round(LONE / 1000)} s alone`);
    passes.push({ pass, adapter: base.adapter + (pass === 'swiftshader' ? ' (software)' : ''), checks: base.checks, worst: base.worst, mutants: all.length, killed: all.filter((i) => kept[pass][i] && kept[pass][i].killed).length });
    kept.passes[pass] = passes[passes.length - 1];
    let next = 0, restarting = null, doubted = 0, round = 0; const suspects = new Set(), flying = new Map(), epoch = [], again = [];
    // not(): a ruling that is not kept. A catch made in a browser while its GPU was being taken is not trusted: it is made again,
    // ONCE, with the others like it in a browser of their own after the list is done, and one doubted there too is run alone.
    // Nothing is ever put back on the list it came from, so a list only gets shorter.
    const not = (i) => { doubted++; if (round === 0) again.push(i); else suspects.add(i); };
    // doubt(): every catch made in this browser since the earliest of the mutants now in flight began is un-ruled. What was not
    // noticed with the same bits stands: the whole battery agreed.
    const doubt = () => {
      const since = Math.min(...[...flying.values()].map((x) => x.at));
      for (const e of epoch) { const r = kept[pass][e.i]; if (e.at >= since && r && (r.killed || r.bits !== 'same')) { if (r.killed) passes[passes.length - 1].killed--; delete kept[pass][e.i]; results[e.i] = undefined; not(e.i); } }
      epoch.length = 0;
    };
    const rule = (i, r, how) => {
      const m = ms[i];
      results[i] = { line: m.line, col: m.col, mutation: m.mutation, killed: !r.ok, pass: r.ok ? null : pass, by: r.ok ? null : String(r.fails[0]).slice(0, 140), ...(r.ok ? { bits: r.digest === base.digest ? 'same' : 'differ' } : {}), ...how };
      kept[pass][i] = results[i];
      if (!r.ok) passes[passes.length - 1].killed++; else console.log(`  ${pass} not noticed, line ${m.line}: ${m.mutation}`);
    };
    const one = async (j, list) => {
      while (next < list.length) {
        const i = list[next++], m = ms[i];
        if (restarting) await restarting;
        const mine = gen; flying.set(j, { i, at: Date.now() });
        let r; try { r = await pages[j].eval(`window.__battery(${JSON.stringify(m.source)}, { first: true })`, POOL); } catch (e) { r = { ok: false, fails: [`${e.message}`] }; }
        // A mutant that takes the GPU takes it from every page of the browser, so its neighbours fail with it. None of them is
        // ruled here: each is set aside to be run alone, and the browser is started again ONCE for all of them. A call that
        // ended because its browser was already being replaced does not replace the next one.
        if (infra(r)) {
          suspects.add(i); console.log(`  ${pass} set aside, line ${m.line}: ${m.mutation} (${String(r.fails[0]).slice(0, 60)}) · ${Math.round((Date.now() - t0) / 1000)} s`);
          if (!restarting && mine === gen) restarting = (async () => { doubt(); await start(); restarting = null; })();
          if (restarting) await restarting;
        } else if ((restarting || mine !== gen) && !(r.ok && r.digest === base.digest)) not(i);   // it answered while its browser was going
        else { rule(i, r, round ? { again: true } : {}); epoch.push({ i, at: Date.now() }); }
        flying.delete(j);
        if (next % 20 === 0) { save(); console.log(`  ${pass} ${next}/${list.length}${round ? ' made again' : ''} · ${suspects.size} set aside · ${Math.round((Date.now() - t0) / 1000)} s`); }
      }
    };
    for (round = 0; round < 2; round++) {
      const list = round ? again : todo; if (!list.length) continue;
      if (round) { console.log(`  ${pass}: ${again.length} catches were made while a GPU was being taken; each is now made again, in a browser of their own`); await start(); epoch.length = 0; }
      next = 0; await Promise.all(Array.from({ length: J }, (_, j) => one(j, list)));
    }
    passes[passes.length - 1].madeAgain = doubted; passes[passes.length - 1].setAside = suspects.size;
    save();
    try { await b.close(); } catch {}
    // the ones set aside, each alone on a browser of its own. One that ends in numbers alone was a bystander and is ruled on
    // them like any other. One that ends in an error alone is caught ONLY when the kernel as written, run alone straight after
    // under the same limit, finishes and holds every number: otherwise it was the machine and not the mutant, and both are tried
    // again. Three tries without a ruling leave it NOT RULED, which the record counts as not caught and a later run takes up.
    const lone = async (source) => { let br = null, r; try { br = await openChrome({ args }); const p = await br.page(`${srv.url}/test/gpu-harness.html`); await p.eval(ready); r = await p.eval(`window.__battery(${JSON.stringify(source)}, { first: true })`, LONE); } catch (e) { r = { ok: false, fails: [`${e.message}`] }; } try { if (br) await br.close(); } catch {} return r; };
    if (suspects.size) console.log(`  ${pass}: ${suspects.size} set aside, each now run alone`);
    for (const i of suspects) {
      let r = null, how = { alone: true };
      for (let go = 0; go < 3 && !r; go++) {
        const m = await lone(ms[i].source);
        if (!infra(m)) { r = m; break; }
        const ctl = await lone(src);
        if (ctl.ok && ctl.digest === base.digest) { r = { ok: false, fails: [`alone it ends in an error and not in numbers (${String(m.fails[0]).slice(0, 48)}); the kernel as written, run alone straight after, held`] }; how = { alone: true, control: 'held' }; }
        else { console.log(`  ${pass} line ${ms[i].line}: neither the mutant nor the kernel as written finished alone (${String(ctl.fails && ctl.fails[0]).slice(0, 80)}); both again in 30 s`); await new Promise((on) => setTimeout(on, 30000)); }
      }
      if (r) { rule(i, r, how); if (!r.ok) console.log(`  ${pass} caught alone, line ${ms[i].line}: ${ms[i].mutation} (${how.control ? 'error, control held' : String(r.fails[0]).slice(0, 60)})`); }
      else { const m = ms[i]; unruled[pass].add(i); results[i] = { line: m.line, col: m.col, mutation: m.mutation, killed: false, pass: null, by: null, bits: 'unruled', alone: true }; console.log(`  ${pass} NOT RULED, line ${m.line}: ${m.mutation}`); }
      save();
    }
  }
  srv.close();
  save(); sameBytes();
  const holes = []; for (let i = 0; i < results.length; i++) if (!results[i]) holes.push(i);
  if (holes.length) { console.log(`${results.length - holes.length} of ${results.length} mutants ruled so far, kept in ${PART}; no record is written until every one is ruled: run the gate again and it takes up the rest`); process.exit(only ? 0 : 1); }
  const bitsOf = (i) => Object.fromEntries(['gpu', 'swiftshader'].flatMap((ps) => (unruled[ps].has(i) ? [[ps, 'unruled']] : kept[ps][i] && !kept[ps][i].killed ? [[ps, kept[ps][i].bits]] : [])));
  for (let i = 0; i < results.length; i++) if (!results[i].killed) results[i] = { ...results[i], bits: bitsOf(i) };
  const rec = settle({ v: 'konomi-colony-wgsl-gate/3', method: 'live-weights wgsl-gate (vendor/live-weights): every mutant on this machine\'s GPU, on one battery (the record is bound to the battery\'s bytes as well as the kernel\'s, and a change to either throws away what was ruled before); every one not noticed there again on Chrome\'s software adapter; anything that ended in an error and not in numbers, or stood beside one that did, again alone on a browser of its own, where an error counts as caught only when the kernel as written, run alone straight after under the same limit, finished and held; a catch made in a browser while its GPU was being taken is not kept, and is made again once in a browser of its own.', file: FILE, sha256: sha(src), battery: { file: BATTERY, files: batteryFiles(), sha256: bat, checks: passes[0].checks }, when: new Date().toISOString(), adapter: passes.map((p) => p.adapter).join(' + '), passes, total: results.length, results, ops: [...OPS, ...WGSL_OPS].map(([f, t]) => `${f.trim()} → ${t.trim() || '(removed)'}`), seconds: kept.seconds }, baseline);
  writeFileSync('data/wgsl-gate.json', JSON.stringify(rec, null, 1) + '\n');
  console.log(`${rec.clean ? 'CLEAN' : 'NOT CLEAN'} ${rec.killed}/${rec.total} caught · ${rec.equivalent} equivalent · ${rec.unreached} not reached · ${rec.survived} unexplained  ${FILE}  (${rec.seconds} s)`);
  process.exit(0);
}
