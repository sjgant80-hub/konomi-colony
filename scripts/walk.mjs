// walk.mjs — THE WALKTHROUGH. Chrome opens the built page cold and does what a stranger would: presses the key, uses
// every tool, opens every panel, follows every download, grows a colony from its own data, exports it and loads it
// back, replays a run, folds and expands the cube, loses a game, pulls the network cable. Every control is pressed and
// every result is checked against the simulation's own state, not against the picture.
//   node scripts/walk.mjs [--url <page>] [--quick] [--shots <dir>] [--record]      exit 0 when every check holds
//   walk({ url, quick, shots }) → { ok, checks: [{ id, pass, detail }], adapter, ... }
// Chrome only, headless, a throwaway profile, closed when done (scripts/chrome.mjs).
import { writeFileSync, readFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openChrome, serve } from './chrome.mjs';

const CREDITS = ['Powered by the Konomi architecture, created by Thomas Frumkin.', 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.'];
const PANELS = ['keys', 'science', 'proof', 'blueprint', 'team', 'data', 'set'];

export async function walk(opt = {}) {
  const checks = [], shots = opt.shots || null, quick = !!opt.quick;
  const ok = (id, pass, detail) => { checks.push({ id, pass: !!pass, detail: String(detail === undefined ? '' : detail) }); return !!pass; };
  if (shots) mkdirSync(shots, { recursive: true });
  const srv = opt.url ? null : await serve(process.cwd()), url = opt.url || `${srv.url}/index.html`, live = !!opt.url;
  const tmp = mkdtempSync(join(tmpdir(), 'kc-walk-'));
  const b = await openChrome({ width: 1600, height: 900, args: opt.args || [] });
  const out = { url: live ? url : 'the built index.html, served on 127.0.0.1', when: new Date().toISOString(), adapter: null };
  const shot = async (p, name) => { if (shots) { await p.sleep(250); await p.shot(join(shots, name + '.png')); } };
  const errs = (p) => p.log.filter((l) => (l.kind === 'exception' || l.kind === 'error') && !/icon\.svg|favicon/.test(l.text)).map((l) => l.text.slice(0, 200));
  const state = (p, body) => p.eval(`(async () => { const C = window.__colony, G = C.G, KN = C.KN; ${body} })()`, 180000);
  // a point in the tank → where it is on the screen, once the camera has stopped
  const settle = (p) => state(p, 'G.cam.x = G.cam.tx; G.cam.y = G.cam.ty; G.cam.z = G.cam.tz; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));');
  const screen = (p, x, y) => state(p, `return { x: (${x} - G.cam.x) * G.cam.z + innerWidth / 2, y: (${y} - G.cam.y) * G.cam.z + innerHeight / 2 };`);
  try {
    // ------------------------------------------------------------------------------------------------ the main walk
    const p = await b.page(url);
    await p.send('Network.enable');
    const requests = []; const onReq = p.send; void onReq;
    const boot = await state(p, 'await C.ready; const info = G.device && G.device.adapterInfo ? G.device.adapterInfo : null; return { kind: G.backend && G.backend.kind, rung: G.rung, parity: G.parity, N: G.own.N, K: G.K, frame: G.backend.frame, adapter: info ? [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(" ") : "" };');
    out.adapter = boot.adapter; out.backend = boot.kind; out.rung = boot.rung;
    ok('boot', boot.kind === 'gpu' || boot.kind === 'cpu', `backend ${boot.kind}, rung ${boot.rung.rung}, ${boot.N} brains of ${boot.K} Kenyon cells, tank ${boot.rung.W} x ${boot.rung.H}`);
    ok('gpu-held-to-kernel', boot.kind !== 'gpu' || (boot.parity.ok && boot.parity.checks > 10000), boot.kind === 'gpu' ? `${boot.parity.checks} values, worst gap ${boot.parity.worst.toExponential(1)}` : `CPU path: ${boot.parity.why}`);
    const title = await state(p, 'return { playing: document.body.classList.contains("playing"), hud: getComputedStyle(document.getElementById("hudTL")).opacity, h1: document.querySelector("#title h1").textContent.trim(), lines: document.querySelectorAll("#title .pitch li").length, go: !!document.getElementById("go"), frame: G.backend.frame };');
    ok('title', !title.playing && title.hud === '0' && /KONOMI\s+COLONY/.test(title.h1) && title.lines === 3 && title.go, `title "${title.h1}", ${title.lines} lines, one key; the HUD is hidden until play`);
    await p.sleep(1200);
    const alive0 = await state(p, 'return G.backend.frame;');
    ok('alive-on-open', alive0 > title.frame, `the colony is already running behind the title: frame ${title.frame} → ${alive0}`);
    await shot(p, '01-title');
    await p.key('Space', ' '); await p.sleep(700);
    const began = await state(p, 'return { playing: document.body.classList.contains("playing"), hud: getComputedStyle(document.getElementById("hudTL")).opacity };');
    ok('one-key-starts', began.playing && +began.hud > 0.5, 'one key: the title lifts and the HUD is up');
    // the colony forages
    await state(p, 'G.speed = 8; const t0 = performance.now(); while (G.backend.frame < 900 && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 200)); G.speed = 1; await new Promise((r) => setTimeout(r, 600));');
    const run = await state(p, 'await new Promise((r) => setTimeout(r, 400)); return { frame: G.backend.frame, steps: G.total ? G.total.own.steps : 0, pickups: G.total ? G.total.own.pickups : 0, delivered: G.game.delivered, sparse: G.sparse, fps: G.fps, curve: G.curve.length };');
    ok('colony-forages', run.steps > 0 && run.pickups > 0, `frame ${run.frame}: ${run.pickups} grains found, ${run.delivered} home`);
    ok('sparse-code-live', run.sparse > 0.03 && run.sparse < 0.12, `${(100 * run.sparse).toFixed(1)} % of Kenyon cells firing in the game`);
    ok('learning-curve-live', run.curve >= 2, `${run.curve} samples on the learning curve`);
    const hud = await state(p, 'G.paused = true; await new Promise((r) => setTimeout(r, 900)); const t = KN.expand.totals(G.level, G.K), txt = (id) => document.getElementById(id).textContent.replace(/[^0-9.]/g, ""); return { brains: txt("nBrains") === String(t.brains), neurons: txt("nNeurons") === String(t.neurons), synapses: txt("nSynapses") === String(t.synapses), fps: +txt("nFps"), grain: txt("sGrain") === String(G.game.delivered), t };');
    ok('hud-is-the-kernel', hud.brains && hud.neurons && hud.synapses && hud.grain, `${hud.t.brains} brains, ${hud.t.neurons} neurons, ${hud.t.synapses} synapses on screen are the kernel's census`);
    await shot(p, '02-farm');
    // ---- the tools, each checked against the tank itself
    await state(p, 'G.paused = true; await new Promise((r) => setTimeout(r, 300)); await G.backend.sync();');
    const spot = await state(p, 'const w = G.world, n = w.nest[0]; let best = null; for (let y = w.ground + 8; y < w.H - 8 && !best; y += 3) for (let x = 8; x < w.W - 8 && !best; x += 3) { let free = Math.hypot(x - n.x, y - n.y) > 22; for (let dy = -4; dy <= 4 && free; dy++) for (let dx = -4; dx <= 4 && free; dx++) { const i = (y + dy) * w.W + x + dx; if (w.rock[i] || w.grain[i] > 0 || w.soil[i] < 0.9) free = false; } if (free) best = { x, y }; } return best;');
    ok('found-untouched-soil', !!spot, spot ? `cell ${spot.x}, ${spot.y}` : 'no untouched soil left to test on');
    if (spot) {
      await state(p, `G.cam.tx = ${spot.x}; G.cam.ty = ${spot.y}; G.cam.tz = 14;`); await settle(p);
      const sum = (what, r) => state(p, `await G.backend.sync(); const w = G.world; let s = 0; for (let dy = -${r}; dy <= ${r}; dy++) for (let dx = -${r}; dx <= ${r}; dx++) s += w.${what}[(${spot.y} + dy) * w.W + ${spot.x} + dx]; return s;`);
      const at = await screen(p, spot.x + 0.5, spot.y + 0.5);
      // dig: drag across soil
      const soil0 = await sum('soil', 4);
      await p.key('Digit4', '4'); const a2 = await screen(p, spot.x + 3.5, spot.y + 0.5), a0 = await screen(p, spot.x - 3.5, spot.y + 0.5);
      await p.drag(a0.x, a0.y, a2.x, a2.y, 12); await state(p, 'await C.step(1);');
      const soil1 = await sum('soil', 4);
      ok('tool-dig', soil1 < soil0 - 3, `dragging DIG across soil removed ${(soil0 - soil1).toFixed(1)} cells of it`);
      // food: a handful from the hand
      const g0 = await sum('grain', 3), hand0 = await state(p, 'return { ...G.hand };');
      await p.key('Digit2', '2'); await p.click(at.x, at.y); await state(p, 'await C.step(1);');
      const g1 = await sum('grain', 3), hand1 = await state(p, 'const s = KN.score.supply(G.own.N); return { ...G.hand, each: s.each, cells: [0, 5, 13][s.radius] };');
      ok('tool-food', g1 - g0 >= hand1.cells * hand1.each - 2 && hand1.grain === hand0.grain - 1, `a handful laid ${g1 - g0} grains (${hand1.cells} cells x ${hand1.each}); the hand went ${hand0.grain} → ${hand1.grain}`);
      await p.click(at.x, at.y); await p.click(at.x, at.y); await p.click(at.x, at.y); await p.sleep(200);
      const dry = await state(p, 'return { grain: G.hand.grain, toast: document.getElementById("toast").textContent };');
      ok('hand-runs-out', dry.grain === 0 && /none in hand/.test(dry.toast), `an empty hand refuses: "${dry.toast}"`);
      // rock
      const r0 = await sum('rock', 3);
      const at2 = await screen(p, spot.x + 0.5, spot.y - 3.5);
      await p.key('Digit3', '3'); await p.click(at2.x, at2.y); await state(p, 'await C.step(1);');
      const r1 = await sum('rock', 3) ;
      ok('tool-rock', r1 > r0, `ROCK turned ${r1 - r0} cells to rock`);
      await shot(p, '03-tools');
    }
    // queen: the nest moves, once
    const q0 = await state(p, 'const n = G.world.nest[0]; return { x: n.x, y: n.y, queen: G.hand.queen };');
    const qTo = { x: q0.x + 16, y: q0.y + 6 };
    await state(p, `G.cam.tx = ${qTo.x}; G.cam.ty = ${qTo.y}; G.cam.tz = 10;`); await settle(p);
    const qAt = await screen(p, qTo.x, qTo.y);
    await p.key('Digit5', '5'); await p.click(qAt.x, qAt.y); await state(p, 'await C.step(2); await G.backend.sync();');
    const q1 = await state(p, 'const n = G.world.nest[0], w = G.world; return { x: n.x, y: n.y, queen: G.hand.queen, open: w.soil[Math.round(n.y) * w.W + Math.round(n.x)] === 0 };');
    ok('tool-queen', Math.hypot(q1.x - qTo.x, q1.y - qTo.y) < 2 && q1.queen === q0.queen - 1 && q1.open, `the queen's chamber moved from ${q0.x}, ${q0.y} to ${q1.x}, ${q1.y} and is dug out`);
    // follow an ant by clicking it
    const antAt = await state(p, 'const a = await G.backend.bodies(); let i = 0; for (let k = 0; k < G.own.N; k++) if (!(a[k * 80 + 7] > 0) && a[k * 80 + 1] > G.world.ground + 4) { i = k; break; } return { i, x: a[i * 80], y: a[i * 80 + 1] };');
    await state(p, `G.cam.tx = ${antAt.x}; G.cam.ty = ${antAt.y}; G.cam.tz = 24;`); await settle(p);
    const aAt = await screen(p, antAt.x, antAt.y);
    await p.key('Digit1', '1'); await p.click(aAt.x, aAt.y); await p.sleep(400);
    const fol = await state(p, 'return { follow: G.follow, following: G.following, picked: G.picked, card: document.getElementById("antCard").classList.contains("show") };');
    ok('click-follows-an-ant', fol.following && fol.picked, `clicked ant #${antAt.i}: following #${fol.follow}`);
    await state(p, 'G.paused = false;'); await p.sleep(500);
    const card = await state(p, 'await new Promise((r) => setTimeout(r, 500)); return { card: document.getElementById("antCard").classList.contains("show"), text: document.getElementById("antCard").textContent.replace(/\\s+/g, " ").trim() };');
    ok('ant-card', card.card && /compass/i.test(card.text), card.text.slice(0, 90));
    await shot(p, '04-follow');
    // seize: the player steers, the ant's own turn obeys
    await p.key('KeyE', 'e');
    await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 }); await p.sleep(700);
    const sz = await state(p, 'const r = await G.backend.ant(G.follow); return { seized: G.seized, steer: G.steer, turn: r[9], max: KN.params.MODEL.OMEGA_MAX };');
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 }); await p.sleep(200);
    ok('seize-steers', sz.seized && Math.abs(sz.steer - sz.max) < 1e-9 && Math.abs(sz.turn - sz.max) < 1e-6, `holding D: the seized ant turns ${sz.turn.toFixed(3)} rad a frame, the most a body can (${sz.max})`);
    await p.key('KeyE', 'e'); await p.sleep(200);
    ok('seize-releases', !(await state(p, 'return G.seized;')), 'E again lets it go');
    // through the head
    await p.key('KeyB', 'b'); await p.sleep(3200);
    const br = await state(p, 'return { brain: G.brain, labels: document.getElementById("labels").classList.contains("show"), n: document.querySelectorAll("#labels span").length };');
    ok('dive-into-the-brain', br.brain > 0.9 && br.labels && br.n === 4, `brain view at ${br.brain.toFixed(2)}, ${br.n} parts named`);
    await shot(p, '05-brain');
    await p.key('Escape', 'Escape'); await p.sleep(1800);
    ok('back-out', (await state(p, 'return G.brain;')) < 0.1, 'Esc flies back out to the tank');
    // rain
    await state(p, 'G.cam.tx = G.rung.W / 2; G.cam.ty = G.rung.H / 2; G.cam.tz = Math.min(innerWidth / (G.rung.W + 6), innerHeight / (G.rung.H + 6));');
    await p.key('KeyR', 'r'); await state(p, 'G.paused = true; await new Promise((r) => setTimeout(r, 200)); await C.step(260); await G.backend.sync();');
    const wet = await state(p, 'return { wet: G.world.wet, sky: document.getElementById("skyNow").textContent };');
    ok('rain-floods', wet.wet > 1, `after 260 frames of rain ${wet.wet.toFixed(1)} cells of water stand in the tank`);
    await state(p, 'G.paused = false;'); await p.sleep(600); await shot(p, '06-rain');
    // pause, speed
    await p.key('KeyP', 'p'); const f1 = await state(p, 'await new Promise((r) => setTimeout(r, 400)); return G.backend.frame;'), f2 = await state(p, 'await new Promise((r) => setTimeout(r, 500)); return G.backend.frame;');
    await p.key('KeyP', 'p'); const f3 = await state(p, 'await new Promise((r) => setTimeout(r, 700)); return G.backend.frame;');
    ok('pause', f1 === f2 && f3 > f2, `paused at frame ${f2}, running again to ${f3}`);
    await p.key('Period', '.'); const sp = await state(p, 'return G.speed;'); await p.key('Comma', ','); const sp2 = await state(p, 'return G.speed;');
    ok('speed', sp === 2 && sp2 === 1, 'the period key doubles the speed, the comma halves it');
    // EXPAND: every level this machine has
    const levels = [];
    const maxLevel = boot.rung.maxLevel, top = quick ? Math.min(3, maxLevel) : maxLevel;
    for (let l = (await state(p, 'return G.level;')) + 1; l <= top; l++) {
      await p.key('BracketRight', ']');
      levels.push(await state(p, `const t0 = performance.now(); while ((G.busy || G.level !== ${l}) && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 900)); const t = KN.expand.totals(G.level, G.K); return { level: G.level, N: G.own.N, brains: document.getElementById("nBrains").textContent, synapses: t.synapses, fps: G.fps, frame: G.backend.frame, larder: G.game.store };`));
    }
    ok('expand', levels.length > 0 && levels.every((l, i) => l.N === 8 ** l.level && l.brains.replace(/\D/g, '') === String(l.N)), levels.map((l) => `${l.N} brains (${l.synapses.toLocaleString('en-GB')} synapses)`).join(' → '));
    await shot(p, '07-expanded');
    const before = await state(p, 'return { N: G.own.N, level: G.level };');
    await p.key('BracketLeft', '[');
    const folded = await state(p, `const t0 = performance.now(); while ((G.busy || G.level !== ${before.level - 1}) && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50)); return { N: G.own.N, level: G.level };`);
    ok('fold', folded.N * 8 === before.N, `${before.N} brains folded to ${folded.N}`);
    if (!quick) for (let l = folded.level - 1; l >= 2; l--) { await p.key('BracketLeft', '['); await state(p, `const t0 = performance.now(); while ((G.busy || G.level !== ${l}) && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50));`); }
    // ---- panels: each opens, fits without a scroll, holds at most eight lines, and closes
    const panels = [];
    for (const id of PANELS) {
      await state(p, `document.querySelector('[data-panel=${id}]').click();`); await p.sleep(350);
      const m = await state(p, `const el = document.getElementById('p-${id}'), r = el.getBoundingClientRect(); return { id: '${id}', shown: el.classList.contains('show'), over: el.scrollHeight - el.clientHeight, lines: el.querySelectorAll('li').length, rows: el.querySelectorAll('.srow').length, stats: el.querySelectorAll('.stat').length, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, running: G.backend.frame };`);
      if (id === 'proof') { await shot(p, '08-proof'); await state(p, 'document.getElementById("reds").open = true;'); await p.sleep(200); const o = await state(p, 'const el = document.getElementById("p-proof"), r = el.getBoundingClientRect(); return { over: el.scrollHeight - el.clientHeight, inView: r.top >= 0 && r.bottom <= innerHeight, reds: el.querySelectorAll("#reds p").length };'); m.redsOver = o.over; m.redsInView = o.inView; m.reds = o.reds; await shot(p, '09-proof-reds'); await state(p, 'document.getElementById("reds").open = false;'); }
      if (id === 'team') await shot(p, '10-team');
      if (id === 'science') await shot(p, '11-science');
      if (id === 'blueprint') await shot(p, '12-blueprint');
      const f0 = m.running; await p.sleep(300); m.stillRunning = (await state(p, 'return G.backend.frame;')) > f0;
      await state(p, `document.querySelector('[data-panel=${id}]').click();`); await p.sleep(250);
      m.closed = !(await state(p, `return document.getElementById('p-${id}').classList.contains('show');`));
      panels.push(m);
    }
    ok('panels-open-and-close', panels.every((m) => m.shown && m.closed), PANELS.join(', '));
    ok('panels-never-scroll', panels.every((m) => m.over <= 1 && m.inView && (m.redsOver === undefined || (m.redsOver <= 1 && m.redsInView))), panels.map((m) => `${m.id} ${m.over <= 1 ? 'fits' : 'overflows by ' + m.over + 'px'}`).join(', '));
    ok('panels-eight-lines', panels.every((m) => m.lines <= 8 && m.rows <= 8 && m.stats <= 8), panels.map((m) => `${m.id} ${Math.max(m.lines, m.rows, m.stats)}`).join(', '));
    ok('farm-never-stops', panels.every((m) => m.stillRunning), 'the colony ran on behind every panel');
    // ---- every link on the page leads somewhere
    const links = await state(p, 'const out = []; for (const a of document.querySelectorAll("a[href]")) { const href = a.getAttribute("href"); try { const r = await fetch(href); const buf = await r.arrayBuffer(); out.push({ href, ok: r.ok, bytes: buf.byteLength, head: Array.from(new Uint8Array(buf.slice(0, 5))).map((c) => String.fromCharCode(c)).join("") }); } catch (e) { out.push({ href, ok: false, bytes: 0, head: "" }); } } return out;');
    ok('every-link-resolves', links.length > 0 && links.every((l) => l.ok && l.bytes > 200), `${links.length} links: ${links.filter((l) => !l.ok || l.bytes <= 200).map((l) => l.href).join(', ') || 'all present'}`);
    ok('pdfs-are-pdfs', links.filter((l) => l.href.endsWith('.pdf')).length === 3 && links.filter((l) => l.href.endsWith('.pdf')).every((l) => l.head === '%PDF-'), links.filter((l) => l.href.endsWith('.pdf')).map((l) => `${l.href} ${(l.bytes / 1024).toFixed(0)} KB`).join(', '));
    // ---- credits
    const cr = await state(p, 'return { foot: document.querySelector("footer").textContent.replace(/\\s+/g, " "), blue: document.getElementById("p-blueprint").textContent.replace(/\\s+/g, " ") };');
    ok('credits', CREDITS.every((c) => cr.foot.includes(c) && cr.blue.includes(c)), 'both credits, verbatim, in the footer and in the blueprint');
    // ---- your data: a typed word, then a file
    await state(p, 'document.querySelector("[data-panel=data]").click();'); await p.sleep(300);
    const g0 = await state(p, 'return { digest: G.own.genome.digest, sig: document.getElementById("sigText").textContent };');
    await state(p, 'document.getElementById("word").focus();'); await p.send('Input.insertText', { text: 'wishwood' }); await p.key('Enter', 'Enter', '\r');
    const g1 = await state(p, 'const t0 = performance.now(); while ((G.busy || G.name !== "wishwood") && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50)); return { name: G.name, digest: G.own.genome.digest, sig: document.getElementById("sigText").textContent, bytes: G.bytes.length, frame: G.backend.frame, w0: Array.from(G.own.w.subarray(0, 4)), expect: Array.from(KN.genome.wiring(G.bytes, G.K).w.subarray(0, 4)) };');
    ok('typed-word-grows-a-colony', g1.name === 'wishwood' && g1.digest !== g0.digest && g1.sig !== g0.sig && g1.bytes === 8 && JSON.stringify(g1.w0) === JSON.stringify(g1.expect), `"wishwood": 8 bytes, signature ${g1.sig}, first weights ${g1.w0.map((x) => x.toFixed(4)).join(' ')} are the kernel's wiring of those bytes`);
    const doc = await p.send('DOM.getDocument', {}), fileNode = await p.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#file' });
    const sample = resolve('CLAIMS.md'), sampleBytes = existsSync(sample) ? readFileSync(sample).length : 0;
    if (!live && sampleBytes) {
      await p.send('DOM.setFileInputFiles', { nodeId: fileNode.nodeId, files: [sample] });
      await state(p, 'document.getElementById("file").dispatchEvent(new Event("change"));');
      const g2 = await state(p, 'const t0 = performance.now(); while ((G.busy || G.name !== "CLAIMS.md") && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50)); return { name: G.name, bytes: G.bytes.length, digest: G.own.genome.digest };');
      ok('own-file-grows-a-colony', g2.name === 'CLAIMS.md' && g2.bytes === sampleBytes && g2.digest !== g1.digest, `CLAIMS.md: ${g2.bytes} bytes became the colony's starting synapses`);
    }
    await shot(p, '13-your-data');
    // ---- export, then load back: the identical colony, and the identical future
    await state(p, 'window.__dl = []; const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download && this.href.startsWith("blob:")) window.__dl.push({ name: this.download, bytes: fetch(this.href).then((r) => r.arrayBuffer()) }); else click.call(this); };');
    await state(p, 'G.paused = true; await new Promise((r) => setTimeout(r, 300)); await C.step(180);');
    await state(p, 'document.getElementById("saveBtn").click(); const t0 = performance.now(); while ((G.busy || window.__dl.length < 1) && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50));');
    const save = await state(p, 'const d = window.__dl[0], buf = new Uint8Array(await d.bytes); let s = ""; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768)); return { name: d.name, b64: btoa(s), n: buf.length, frame: G.backend.frame, hash: await C.hash(), game: JSON.stringify(G.game) };');
    const savePath = join(tmp, 'saved.colony'); writeFileSync(savePath, Buffer.from(save.b64, 'base64'));
    ok('export-colony', save.n > 10000 && /\.colony$/.test(save.name), `${save.name}: ${(save.n / 1024).toFixed(0)} KB at frame ${save.frame}`);
    const fut = await state(p, 'await C.step(60); return { frame: G.backend.frame, hash: await C.hash() };');
    await state(p, 'await C.step(40);');
    const loadNode = await p.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#load' });
    await p.send('DOM.setFileInputFiles', { nodeId: loadNode.nodeId, files: [savePath] });
    await state(p, 'document.getElementById("load").dispatchEvent(new Event("change"));');
    const back = await state(p, `const t0 = performance.now(); while ((G.busy || G.backend.frame !== ${save.frame}) && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 200)); return { frame: G.backend.frame, hash: await C.hash(), game: JSON.stringify(G.game), toast: document.getElementById("toast").textContent };`);
    ok('load-is-the-identical-colony', back.frame === save.frame && back.hash === save.hash && back.game === save.game, `loaded at frame ${back.frame}: state hash ${back.hash} = ${save.hash} at export`);
    const fut2 = await state(p, 'await C.step(60); return { frame: G.backend.frame, hash: await C.hash() };');
    ok('load-has-the-identical-future', fut2.frame === fut.frame && fut2.hash === fut.hash, `60 frames on from the load: hash ${fut2.hash} = ${fut.hash} from the run that was saved`);
    // csv and receipt
    await state(p, 'G.paused = false; G.speed = 8; const t0 = performance.now(); const f = G.backend.frame + 600; while (G.backend.frame < f && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100)); G.speed = 1; window.__dl = []; document.getElementById("csvBtn").click(); document.getElementById("receiptBtn").click(); await new Promise((r) => setTimeout(r, 300));');
    const files = await state(p, 'const out = []; for (const d of window.__dl) out.push({ name: d.name, text: new TextDecoder().decode(await d.bytes) }); return out;');
    const csv = files.find((f) => f.name.endsWith('.csv')), rec = files.find((f) => f.name.endsWith('.json'));
    ok('export-run-csv', !!csv && csv.text.split('\n')[0].startsWith('frame,grain_home') && csv.text.trim().split('\n').length >= 3, csv ? `${csv.name}: ${csv.text.trim().split('\n').length - 1} samples` : 'no CSV');
    let receipt = null; try { receipt = JSON.parse(rec.text); } catch { receipt = null; }
    ok('export-receipt', !!receipt && receipt.thisRun && receipt.thisRun.sha256.length === 64 && CREDITS.every((c) => receipt.credits.includes(c)) && Array.isArray(receipt.replay.actions), receipt ? `${rec.name}: seed ${receipt.thisRun.seed}, ${receipt.thisRun.brains} brains, sha256 ${receipt.thisRun.sha256.slice(0, 12)}…, gate ${receipt.gate ? receipt.gate.killed + '/' + receipt.gate.total : 'none'}` : 'no receipt');
    await state(p, 'document.querySelector("[data-panel=data]").click();');
    // ---- replay from the seed: the same actions at the same frames give the same colony
    await state(p, 'for (const el of document.querySelectorAll(".panel.show")) el.classList.remove("show"); G.paused = true; await C.restart({ seed: 7, bytes: new TextEncoder().encode("replay"), name: "replay", level: 1 }); await C.step(40);');
    const rs = await state(p, 'const n = G.world.nest[0]; G.cam.tx = n.x + 14; G.cam.ty = n.y; G.cam.tz = 12; return { x: n.x + 14, y: n.y };'); await settle(p);
    const rAt = await screen(p, rs.x, rs.y);
    await p.key('Digit2', '2'); await p.click(rAt.x, rAt.y); await state(p, 'await C.step(50);');
    await p.key('BracketRight', ']'); await state(p, 'const t0 = performance.now(); while ((G.busy || G.level !== 2) && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 30)); await C.step(40);');
    await p.key('KeyR', 'r'); await state(p, 'await C.step(90);');
    const r1 = await state(p, 'return { frame: G.backend.frame, hash: await C.hash(), actions: G.log.length, N: G.own.N };');
    await state(p, 'document.getElementById("replayBtn").click(); const t0 = performance.now(); while ((G.busy || G.backend.frame > 5) && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 30));');
    const r2 = await state(p, `await C.step(${r1.frame} - G.backend.frame); return { frame: G.backend.frame, hash: await C.hash(), N: G.own.N };`);
    ok('replay-from-seed', r1.actions === 3 && r2.frame === r1.frame && r2.N === r1.N && r2.hash === r1.hash, `seed 7 with ${r1.actions} logged actions (a handful, an EXPAND, a storm): replayed to frame ${r2.frame}, hash ${r2.hash} = ${r1.hash}`);
    // ---- settings
    await state(p, 'document.querySelector("[data-panel=set]").click();'); await p.sleep(250);
    const set = await state(p, 'const out = {}; const q = (n) => document.querySelector(`[data-q="${n}"]`); q(0).click(); out.q0 = G.quality; out.q0r = G.backend.render.quality; q(2).click(); out.q2 = G.backend.render.quality; document.querySelector("[data-sub=paper]").click(); out.paper = G.substrate; out.decayPaper = KN.sky.trailDecay(G.substrate); document.querySelector("[data-sub=plastic]").click(); out.decayPlastic = KN.sky.trailDecay(G.substrate); const s = document.getElementById("rPick"); s.value = "2.5"; s.dispatchEvent(new Event("input")); out.dose = G.doses.rPickup; s.value = "1"; s.dispatchEvent(new Event("input")); document.getElementById("odourBtn").click(); out.odours = G.odours; document.getElementById("odourBtn").click(); document.getElementById("soundBtn").click(); out.sound = document.getElementById("soundBtn").textContent; document.getElementById("soundBtn").click(); out.sound2 = document.getElementById("soundBtn").textContent; out.over = document.getElementById("p-set").scrollHeight - document.getElementById("p-set").clientHeight; return out;');
    ok('settings', set.q0 === 0 && set.q0r === 0 && set.q2 === 2 && set.paper === 'paper' && set.decayPaper > set.decayPlastic && set.dose === 2.5 && set.odours === false && set.sound === 'OFF' && set.sound2 === 'ON', `picture FAST/FULL changes the shader, paper trail fades ${(set.decayPaper / set.decayPlastic).toFixed(1)}x faster than plastic, the dopamine dose reaches the kernel, sound toggles`);
    await state(p, 'document.querySelector("[data-panel=set]").click();');
    // ---- the game can be lost, and goes on
    await state(p, 'await C.restart({ seed: 3, bytes: new TextEncoder().encode("konomi-colony"), name: "konomi-colony", level: 2 }); G.paused = false; G.game.store = 0; G.game.hungry = KN.score.STARVE_LIMIT - 1; G.speed = 8; const t0 = performance.now(); while (G.game.status === "alive" && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 100)); G.speed = 1; await new Promise((r) => setTimeout(r, 500));');
    const end = await state(p, 'return { status: G.game.status, shown: document.getElementById("end").classList.contains("show"), text: document.getElementById("endT").textContent + " · " + document.getElementById("endS").textContent };');
    ok('game-can-be-lost', end.status === 'starved' && end.shown, end.text);
    await shot(p, '14-lost');
    const f5 = await state(p, 'document.getElementById("watchBtn").click(); const f = G.backend.frame; await new Promise((r) => setTimeout(r, 500)); return { hidden: !document.getElementById("end").classList.contains("show"), ran: G.backend.frame > f };');
    ok('keep-watching', f5.hidden && f5.ran, 'the farm lives on after the result');
    const nw = await state(p, 'const s = G.seed; document.getElementById("newBtn").click(); const t0 = performance.now(); while ((G.busy || G.seed === s) && performance.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 50)); return { seed: G.seed, was: s, status: G.game.status };');
    ok('new-seed', nw.seed === nw.was + 1 && nw.status === 'alive', `seed ${nw.was} → ${nw.seed}`);
    ok('no-errors-in-the-console', errs(p).length === 0, errs(p).join(' | ') || 'none, through the whole walk');
    await p.close();

    // ------------------------------------------------------------------------- nothing leaves: every request, counted
    const pn = await b.page('about:blank');
    await pn.send('Network.enable');
    const seen = [];
    const origin = new URL(url).origin;
    await pn.send('Page.navigate', { url });
    await pn.eval('new Promise((r) => { const f = () => (window.__colony ? window.__colony.ready.then(r) : setTimeout(f, 50)); f(); })', 120000);
    const res0 = await pn.eval('performance.getEntriesByType("resource").map((e) => e.name)');
    await pn.key('Space', ' ');
    await pn.eval('(async () => { const G = window.__colony.G; G.speed = 4; const f = G.backend.frame + 600; while (G.backend.frame < f) await new Promise((r) => setTimeout(r, 100)); })()', 120000);
    const res1 = await pn.eval('performance.getEntriesByType("resource").map((e) => e.name)');
    const outside = res1.filter((u) => !u.startsWith(origin) && !u.startsWith('blob:') && !u.startsWith('data:'));
    const during = res1.slice(res0.length).filter((u) => !/sw\.js|manifest|icon\.svg|\.woff2|docs\/|data\/|CLAIMS/.test(u));
    ok('nothing-leaves-the-machine', outside.length === 0, `${res1.length} requests in all, every one to the page's own origin; ${outside.length} to anywhere else`);
    ok('nothing-fetched-during-play', during.length === 0, `600 frames of play fetched ${during.length} things${during.length ? ': ' + during.join(', ') : ''}`);
    void seen;
    // offline: the service worker has the page; cut the network and load it again
    const swOk = await pn.eval('navigator.serviceWorker ? Promise.race([navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(() => r(true), 1500))), new Promise((r) => setTimeout(() => r(false), 15000))]) : false', 30000);
    if (swOk) {
      await pn.offline(true);
      await pn.send('Page.reload', {});
      let off = null;
      try { off = await pn.eval('new Promise((r, no) => { const t0 = Date.now(); const f = () => (window.__colony ? window.__colony.ready.then(() => r({ kind: window.__colony.G.backend.kind, N: window.__colony.G.own.N })) : Date.now() - t0 > 60000 ? no(new Error("no page")) : setTimeout(f, 100)); f(); })', 90000); } catch (e) { off = null; }
      ok('works-offline', !!off && off.N > 0, off ? `network cut, page reloaded: ${off.N} brains alive on the ${off.kind} path` : 'the page did not load with the network cut');
      await pn.offline(false);
    } else ok('works-offline', false, 'the service worker did not become ready');
    await pn.close();

    // ---------------------------------------------------------------------------- the CPU path: no WebGPU at all
    const pc = await b.page(url + (url.includes('?') ? '&' : '?') + 'run=cpu');
    const cb = await pc.eval('window.__colony.ready.then(() => ({ kind: window.__colony.G.backend.kind, rung: window.__colony.G.rung.rung, N: window.__colony.G.own.N, K: window.__colony.G.K }))', 120000);
    await pc.key('Space', ' ');
    const cr2 = await pc.eval('(async () => { const C = window.__colony, G = C.G; G.paused = true; await new Promise((r) => setTimeout(r, 200)); await C.step(240); const h = await C.hash(); G.paused = false; await new Promise((r) => setTimeout(r, 1500)); return { frame: G.backend.frame, steps: G.total ? G.total.own.steps : 0, fps: G.fps, hash: h, backend: document.getElementById("nBackend").textContent }; })()', 180000);
    ok('cpu-path', cb.kind === 'cpu' && cb.rung === 'node' && cr2.steps > 0 && errs(pc).length === 0, `no WebGPU: the gated kernel runs ${cb.N} brains of ${cb.K} Kenyon cells and WebGL2 draws them; ${errs(pc).join(' | ') || 'no errors'}`);
    await shot(pc, '15-cpu-path');
    await pc.close();

    // ----------------------------------------- the GPU taken away mid-game (a driver reset, another program hanging it)
    // Once with the loop held, against a colony of the same seed that never lost its device: the two must be the same bit
    // for bit at the copy and 600 frames on, and score the same, and the same again when the device is lost twice running.
    // Once while it runs: it carries on from the last copy and keeps counting ("runs on" is 10 frames or more in the two seconds
    // after it is back: it was 30, which a machine busy with other work missed by one frame on the live URL). And once in the middle of a change to the
    // colony (EXPAND, a new colony): what comes back is the colony before the change or the colony after it, bit for bit.
    if (boot.kind === 'gpu') {
      const pl = await b.page(url);
      const L = await pl.eval(`(async () => { const C = window.__colony, G = C.G; await C.ready; G.paused = true; const o = { seed: 77, bytes: G.bytes, name: G.name, level: 2 };
        await C.restart(o); await C.step(601); const a = await C.hash(), ga = await C.tally(); await C.step(600); const a2 = await C.hash(), ga2 = await C.tally();
        await C.restart(o); await C.step(601); await C.tally(); const took = await C.checkpoint(), bytes = G.safe ? G.safe.parts.reduce((s, x) => s + x[1].byteLength, 0) : 0, t0 = performance.now(), back = await C.lose(), ms = performance.now() - t0; const b = await C.hash();
        const back2 = await C.lose(), b1 = await C.hash(); await C.step(600); const b2 = await C.hash(), gb2 = await C.tally();
        await C.restart({ ...o, seed: 78 }); G.paused = false; await new Promise((r) => setTimeout(r, 10500));
        const before = { frame: G.backend.frame, safe: G.safe ? G.safe.frame : null, rate: G.simFps }, at = await C.lose(); await new Promise((r) => setTimeout(r, 2000));
        return { a, a2, b, b1, b2, took, bytes, back, back2, ms, before, at, home: ga2.delivered - ga.delivered, score: JSON.stringify(ga2) === JSON.stringify(gb2), later: G.backend.frame, tallies: !!G.total, toast: document.getElementById('toast').textContent, kind: G.backend.kind, held: G.parity.ok }; })()`, 240000);
      out.gpuLost = { ms: Math.round(L.ms), bytes: L.bytes, same: L.a === L.b && L.a === L.b1 && L.a2 === L.b2 && L.score, home: L.home, secondsBack: L.before.safe === null ? null : +((L.before.frame - L.before.safe) / Math.max(1, L.before.rate)).toFixed(1) };
      ok('gpu-lost-same-colony', L.took && L.back === 601 && L.back2 === 601 && out.gpuLost.same && L.home > 0 && L.held, `the device destroyed at frame 601, and again the moment the colony was back: a new one is held to the kernel each time and the colony is back in ${out.gpuLost.ms} ms from a copy of ${(L.bytes / 1048576).toFixed(1)} MB, ${out.gpuLost.same ? `bit for bit the colony that never lost its device, still so 600 frames on, and with the identical score after ${L.home} more grains came home` : 'and it is NOT the colony that never lost its device'}`);
      ok('gpu-lost-game-goes-on', L.kind === 'gpu' && L.before.safe !== null && L.at >= L.before.safe && L.at <= L.before.safe + 5 && out.gpuLost.secondsBack <= 9.5 && L.later >= L.at + 10 && L.tallies && /carries on/.test(L.toast) && errs(pl).length === 0, `lost while running at frame ${L.before.frame}: the colony carries on from frame ${L.before.safe}, ${out.gpuLost.secondsBack} s back, with its counts as they stood then, and runs on (${L.later - L.at} frames in the two seconds after it is back); ${errs(pl).join(' | ') || 'no errors'}`);
      await shot(pl, '18-gpu-lost');
      // in the middle of a change: the device goes (1) in the same breath as EXPAND is asked for, (2) once the larger colony is
      // made and is being built, (3) in the same breath as a new colony is asked for
      const M = await pl.eval(`(async () => { const C = window.__colony, G = C.G; G.paused = true; const o = { seed: 79, bytes: G.bytes, name: G.name, level: 2 }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const end = async () => { const h = await C.hash(); await C.tally(); await C.step(120); const h2 = await C.hash(), g = JSON.stringify(await C.tally()); return { N: G.own.N, level: G.level, frame: G.backend.frame, ants: (await G.backend.bodies()).length / 80, h, h2, g, idle: !G.busy && !G.lost }; };
        await C.restart(o); await C.step(300); const stay = await end();
        await C.restart(o); await C.step(300); await C.setLevel(3); const grown = await end();
        await C.restart({ ...o, seed: 80 }); const fresh = await end();
        await C.restart(o); await C.step(300); await C.checkpoint(); const p1 = C.setLevel(3), back1 = await C.lose(), made1 = await p1, one = await end();
        await C.restart(o); await C.step(300); await C.checkpoint(); const p2 = C.setLevel(3), t2 = performance.now(); while (G.own.N !== 512 && performance.now() - t2 < 20000) await wait(1); const back2 = await C.lose(), made2 = await p2, two = await end();
        const p3 = C.restart({ ...o, seed: 80 }), back3 = await C.lose(), made3 = await p3, three = await end();
        const copyAt = async (level) => { await C.restart({ ...o, seed: 81, level }); await C.step(40); for (let k = 0; k < 3; k++) await C.checkpoint(); return { brains: G.own.N, bytes: G.safe.bytes, ms: G.safe.ms, every: G.safe.every }; };
        const copies = [await copyAt(2), await copyAt(G.rung.maxLevel)];
        // how long the game waits between copies goes by the size of a copy and by nothing else: a copy made slow on purpose (400 ms added) as the first of a colony, as one among quick ones, and three times running
        const slow = async () => { const whole = G.backend.snapshot; G.backend.snapshot = (...a) => whole.apply(G.backend, a).then((s) => new Promise((r) => setTimeout(() => r(s), 400))); await C.checkpoint(); G.backend.snapshot = whole; return G.safe.every; };
        await C.restart({ ...o, seed: 82 }); await C.step(20);
        const rule = { first: await slow() }; await C.checkpoint(); await C.checkpoint(); rule.quick = G.safe.every; rule.one = await slow(); await slow(); rule.three = await slow(); await C.checkpoint(); rule.again = G.safe.every;
        return { stay, grown, fresh, one, two, three, back1, back2, back3, made1, made2, made3, copies, rule, toast: document.getElementById('toast').textContent }; })()`, 240000);
      const same = (x, y) => x.N === y.N && x.level === y.level && x.frame === y.frame && x.h === y.h && x.h2 === y.h2 && x.g === y.g, whole = (x) => x.idle && x.ants === x.N;
      const is1 = same(M.one, M.stay) ? 'the colony before it' : same(M.one, M.grown) ? 'the colony after it' : null, is2 = same(M.two, M.grown) ? 'the colony after it' : same(M.two, M.stay) ? 'the colony before it' : null, is3 = same(M.three, M.fresh);
      out.gpuLost.copies = M.copies.map((c) => ({ brains: c.brains, bytes: c.bytes, ms: Math.round(c.ms), everySeconds: +(c.every / 1000).toFixed(1) }));
      out.gpuLost.midChange = !!is1 && !!is2 && is3 && whole(M.one) && whole(M.two) && whole(M.three) && M.stay.h !== M.grown.h && !/still trying/.test(M.toast) && errs(pl).length === 0;
      ok('gpu-lost-mid-change', out.gpuLost.midChange, `the device destroyed as EXPAND was asked for: ${is1 || 'NEITHER colony'} came back (${M.one.N} brains); destroyed while the larger colony was being built: ${is2 || 'NEITHER colony'} (${M.two.N} brains); destroyed as a new colony was asked for: ${is3 ? 'that new colony, from frame 0' : 'NOT that colony'}. Each bit for bit, still so 120 frames on, with the same score; ${errs(pl).join(' | ') || 'no errors'}`);
      // the wait between copies goes by the size of a copy: 8 s, and 8 more for each further 16 MB. It once went by how long the last
      // copy took, and on the live page on 2026-12-29 a loss 10 s in went back to frame 1: the first copy after a load had been slow
      const R = M.rule, top = M.copies[M.copies.length - 1], small = M.copies[0], due = (c) => 8000 * Math.max(1, Math.ceil(c.bytes / (16 * 1048576))); out.gpuLost.rule = R;
      ok('gpu-copy-interval', R.first === 8000 && R.quick === 8000 && R.one === 8000 && R.three === 8000 && R.again === 8000 && small.every === due(small) && top.every === due(top), `a copy slowed by 400 ms on purpose, as the first of a colony, as one among quick ones and three times running: the next comes ${R.first / 1000}, ${R.one / 1000} and ${R.three / 1000} s later, as it does after a quick one (${R.again / 1000} s). The wait goes by size alone: ${(small.bytes / 1048576).toFixed(1)} MB at ${small.brains} brains every ${small.every / 1000} s, ${(top.bytes / 1048576).toFixed(1)} MB at ${top.brains} brains every ${top.every / 1000} s`);
      await pl.close();
    } else for (const id of ['gpu-lost-same-colony', 'gpu-lost-game-goes-on', 'gpu-lost-mid-change', 'gpu-copy-interval']) ok(id, true, 'CPU path: there is no GPU device to lose');

    // ------------------------------------------------------- other screens: a phone held each way, a small laptop
    for (const [w, h, scale, touch, name] of [[844, 390, 2, true, 'phone-sideways'], [390, 844, 2, true, 'phone-upright'], [1366, 768, 1, false, 'small-laptop']]) {
      const pm = await b.page(url, { width: w, height: h, scale, mobile: touch, touch });
      const mb = await pm.eval('window.__colony.ready.then(() => ({ kind: window.__colony.G.backend.kind, rung: window.__colony.G.rung.rung }))', 120000);
      await pm.eval('window.__colony.begin()'); await pm.sleep(1500);
      const bad = await pm.eval(`(() => { const bad = [], box = (el) => el.getBoundingClientRect(); for (const el of document.querySelectorAll('.hud, footer')) { const r = box(el); if (!(r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1)) bad.push((el.id || 'footer') + ' off screen'); }
        const hb = [...document.querySelectorAll('.hud'), ...document.querySelectorAll('footer span')].map(box); for (let i = 0; i < hb.length; i++) for (let j = i + 1; j < hb.length; j++) if (hb[i].left < hb[j].right && hb[j].left < hb[i].right && hb[i].top < hb[j].bottom && hb[j].top < hb[i].bottom) bad.push('two HUD blocks overlap');
        for (const id of ${JSON.stringify(PANELS)}) { const el = document.getElementById('p-' + id); el.classList.add('show'); const chk = (tag) => { const r = box(el); if (el.scrollHeight - el.clientHeight > 1 || r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) bad.push(tag + ' does not fit'); }; chk(id); if (id === 'proof') { document.getElementById('reds').open = true; chk('proof with the failures open'); document.getElementById('reds').open = false; } el.classList.remove('show'); } return bad; })()`);
      ok(name, !!mb.kind && bad.length === 0 && errs(pm).length === 0, `${w} x ${h}${touch ? ', touch' : ''}: rung ${mb.rung}; ${bad.join(', ') || 'the HUD, the credits and every panel fit, the failures open too'}${errs(pm).length ? ' · ' + errs(pm).join(' | ') : ''}`);
      await shot(pm, '16-' + name);
      await pm.eval('document.querySelector("[data-panel=proof]").click()'); await shot(pm, '17-' + name + '-proof');
      await pm.close();
    }
  } catch (e) { ok('the-walk-itself', false, String(e && e.stack || e).slice(0, 600)); } finally { await b.close(); if (srv) srv.close(); try { rmSync(tmp, { recursive: true, force: true }); } catch {} }
  return { ok: checks.every((c) => c.pass), passed: checks.filter((c) => c.pass).length, total: checks.length, ...out, checks };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/walk.mjs')) {
  const a = process.argv.slice(2), val = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
  const r = await walk({ url: val('--url'), quick: a.includes('--quick'), shots: val('--shots') });
  for (const c of r.checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.id.padEnd(30)} ${c.detail}`);
  console.log(`\n${r.passed}/${r.total} checks hold · ${r.backend} · ${r.adapter || 'no adapter name'} · ${r.url}`);
  if (a.includes('--record')) writeFileSync('data/walkthrough.json', JSON.stringify({ v: 'konomi-colony-walkthrough/1', ...r }, null, 1) + '\n');
  process.exit(r.ok ? 0 : 1);
}
