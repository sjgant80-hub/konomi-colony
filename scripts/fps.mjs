// fps.mjs — FRAMES PER SECOND AT EVERY EXPAND LEVEL, measured on the built page in Chrome on this machine's GPU.
// The colony is first run past frame 3,000, so the rival is in the tank at every level. Then for each level: the colony
// is expanded to it, run 300 frames so the tank is busy, and timed three times over 120 frames, each frame one whole
// step of the simulation and one whole picture at the FULL setting, handed to the GPU back to back and waited for until
// the last is finished. The figure is the middle one of the three: what this GPU finishes a second, with no display
// refresh in the way. Beside it, the rate the game's own loop holds (one step and one picture per refresh, so never
// above the refresh rate), and the rate when every single frame is waited for before the next is sent.
// A level is timed only while no other program is using the GPU: on a machine other work shares, a timing taken while
// another program held the GPU or the processor says what was left over and not what the machine does. Windows' own counters
// are read before each level, every two seconds or so throughout it, and after it (scripts/gpu-free.mjs); a timing with another
// program on the machine is thrown away and taken again, and the record says what was read. Where it cannot be read the record
// says that too. The small sizes are held back by the processor and the large ones by the GPU, so both are read.
// the small sizes are held back by the processor, and a processor busy with other work reads them a third low on a free GPU.
//   node scripts/fps.mjs            → data/fps.json, each level against the bar CLAIMS.md sealed for it
import { writeFileSync } from 'node:fs';
import { openChrome, serve } from './chrome.mjs';
import { FPS_BARS } from '../src/claims.mjs';
import { others, waiter, watch, readings, busy, read, BUSY, SPIKE, CPU_BUSY } from './gpu-free.mjs';

const srv = await serve(process.cwd()), b = await openChrome({ width: 1600, height: 900 });
// the whole run waits WAIT_MIN minutes at most for other programs to leave the machine (--wait N changes it); after that it times
// what is left and the record says so
const WAIT_MIN = process.argv.includes('--wait') ? +process.argv[process.argv.indexOf('--wait') + 1] : 30, free = waiter(b.pid, WAIT_MIN), quiet = free.quiet;
try {
  const p = await b.page(`${srv.url}/index.html`);
  const boot = await p.eval('window.__colony.ready.then(async () => { const G = window.__colony.G, a = navigator.gpu ? await navigator.gpu.requestAdapter() : null, i = a && a.info ? a.info : {}; return { kind: G.backend.kind, max: G.rung.maxLevel, rung: G.rung.rung, W: G.rung.W, H: G.rung.H, K: G.K, adapter: [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(" "), ua: navigator.userAgent.replace(/.*(Chrome\\/[\\d.]+).*/, "$1"), parity: G.parity }; })', 120000);
  if (boot.kind !== 'gpu') throw new Error('no WebGPU here: the frame rate of the GPU path cannot be measured');
  await p.eval('window.__colony.begin()'); await p.sleep(2500);
  await p.eval('(async () => { const C = window.__colony, G = C.G; G.paused = true; await new Promise((r) => setTimeout(r, 200)); await C.step(Math.max(0, 3200 - G.backend.frame)); while (G.busy) await new Promise((r) => setTimeout(r, 20)); return !!G.rival; })()', 600000);
  const levels = [];
  for (let level = 0; level <= boot.max; level++) {
    let r, gpuOthers = null;
    for (let go = 1; ; go++) {
    const before = await quiet(), eye = watch(b.pid); await eye.ready;
    r = await p.eval(`(async () => { const C = window.__colony, G = C.G; G.paused = true; await new Promise((r) => setTimeout(r, 200)); while (G.busy) await new Promise((r) => setTimeout(r, 20));
      if (G.level !== ${level}) await C.setLevel(${level}); while (G.busy) await new Promise((r) => setTimeout(r, 20));
      G.backend.quality(2); G.brainTo = 0; G.brain = 0; G.cam.tx = G.rung.W / 2; G.cam.ty = G.rung.H / 2; G.cam.tz = G.cam.z = Math.min(innerWidth / (G.rung.W + 6), innerHeight / (G.rung.H + 6));
      await C.step(300);
      const runs = []; for (let k = 0; k < 3; k++) runs.push(await C.burst(120));
      runs.sort((a, b) => a - b);
      const serial = await C.probe(60);
      G.paused = false; G.speed = 1; await new Promise((r) => setTimeout(r, 1500)); const f0 = G.backend.frame, t0 = performance.now(); await new Promise((r) => setTimeout(r, 5000)); const loop = ((G.backend.frame - f0) * 1000) / (performance.now() - t0);
      const t = C.KN.expand.totals(G.level, G.K);
      return { level: G.level, brains: G.own.N, rival: G.rival ? G.rival.N : 0, neurons: t.neurons, synapses: t.synapses, fps: runs[1], runs, loop, serial, frame: G.backend.frame }; })()`, 600000);
    const during = await eye.stop(), after = others(b.pid); gpuOthers = readings(before.gpu === null ? null : before, during, after, { waited: before.waited, timings: go });
    if (!busy(gpuOthers) || go >= 6 || free.over()) break;
    console.log(`  ${r.brains} brains: another program was on the machine while this was timed (GPU ${gpuOthers.before} / ${gpuOthers.during ? gpuOthers.during.mean : '?'} / ${gpuOthers.after} % before / during / after (${gpuOthers.during ? gpuOthers.during.max : '?'} % at most), processor ${gpuOthers.cpuBefore} / ${gpuOthers.cpuDuring} / ${gpuOthers.cpuAfter} %; ${r.fps.toFixed(1)} frames/s): taken again`);
    }
    const bar = (FPS_BARS.find((x) => x[0] === r.brains) || [0, NaN])[1];
    levels.push({ ...r, bar, met: r.fps >= bar, gpuOthers });
    console.log(`${String(r.brains).padStart(5)} brains · ${r.synapses.toLocaleString('en-GB').padStart(11)} synapses · ${r.fps.toFixed(1).padStart(6)} frames/s (runs ${r.runs.map((x) => x.toFixed(1)).join(', ')}) · the game's loop holds ${r.loop.toFixed(1)} · bar ${bar} · ${r.fps >= bar ? 'MET' : 'RED'}${gpuOthers.after === null ? '' : ` · others: GPU ${gpuOthers.before} / ${gpuOthers.during ? gpuOthers.during.mean : '?'} / ${gpuOthers.after} % before / during / after (${gpuOthers.during ? gpuOthers.during.max : '?'} % at most), processor ${gpuOthers.cpuBefore} / ${gpuOthers.cpuDuring} / ${gpuOthers.cpuAfter} %`}`);
  }
  const errors = p.log.filter((l) => l.kind === 'exception' || l.kind === 'error').map((l) => l.text.slice(0, 160)).filter((t) => !/icon\.svg/.test(t));
  writeFileSync('data/fps.json', JSON.stringify({ v: 'konomi-colony-fps/1', when: new Date().toISOString(), adapter: boot.adapter, browser: boot.ua + ' headless', viewport: '1600 x 900', picture: 'FULL', tank: `${boot.W} x ${boot.H}`, kenyonCellsPerCalyx: boot.K,
    method: 'fps: 120 frames, each one step of the simulation + one picture, handed to the GPU back to back and waited for until the last is finished; the middle of three timings, after 300 frames of warm-up, the rival in the tank. loop: what the game\'s own loop holds, one step and one picture per display refresh. serial: every frame waited for before the next is sent. Each level is timed only while other programs leave the machine alone, by Windows\' own counters read before, every two seconds or so throughout, and after (gpuOthers): under ' + BUSY + ' % of the GPU before and after and on average during, under ' + SPIKE + ' % in any two seconds, and under ' + CPU_BUSY + ' % of the processor before, during and after. A timing with another program on the machine is taken again, up to six times, and the whole run waits ' + WAIT_MIN + ' minutes at most.', levels, errors, quiet: levels.every((l) => read(l.gpuOthers) && !busy(l.gpuOthers)) }, null, 1) + '\n');
  console.log(`data/fps.json written · ${boot.adapter} · ${levels.filter((l) => l.met).length} of ${levels.length} bars met`);
} finally { await b.close(); srv.close(); }
