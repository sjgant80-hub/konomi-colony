// copy-cost.mjs — WHAT THE COPY COSTS THE PLAYER. So that a GPU taken away mid-game costs a few seconds and not the colony,
// the game copies the colony off the GPU every few seconds (page/game.js, SAFE_MS). This measures whether that can be seen:
// at 64, 512 and 4,096 brains the game's own loop is run with the copy and without it, in turn (off, on, off, on: the order
// is alternated because one run of a busy tank differs from the next by more than the copy costs), and every gap between
// two pictures is timed. The record gives, per size: the bytes of one copy, the pictures a second with and without, and
// the longest gap between two pictures with and without. A run is timed only while no other program is using the GPU,
// by Windows' own counter read before it, throughout it and after it (scripts/gpu-free.mjs); one that another program
// got into is taken again.
//   node scripts/copy-cost.mjs [--wait minutes]            → data/copy-cost.json
import { writeFileSync, readFileSync } from 'node:fs';
import { openChrome, serve } from './chrome.mjs';
import { others, waiter, watch, readings, busy, read, BUSY, SPIKE, CPU_BUSY } from './gpu-free.mjs';

const SECONDS = 18, every = +(/const SAFE_MS = (\d+)/.exec(readFileSync('page/game.js', 'utf8')) || [0, NaN])[1] / 1000;
const WAIT_MIN = process.argv.includes('--wait') ? +process.argv[process.argv.indexOf('--wait') + 1] : 30;
const srv = await serve(process.cwd()), b = await openChrome({ width: 1600, height: 900 }), free = waiter(b.pid, WAIT_MIN);
try {
  const sizes = [];
  for (const level of [2, 3, 4]) {
    const runs = [];
    for (const copy of [false, true, false, true]) {
      let r, gpuOthers;
      for (let go = 1; ; go++) {
        const p = await b.page(`${srv.url}/index.html?level=${level}`);
        await p.eval('new Promise((r) => { const f = () => (window.__colony ? window.__colony.ready.then(r) : setTimeout(f, 50)); f(); })', 180000);
        const before = await free.quiet(), eye = watch(b.pid); await eye.ready;
        r = await p.eval(`(async () => { const C = window.__colony, G = C.G; if (G.backend.kind !== 'gpu' || G.level !== ${level}) return null; C.begin(); const copies = [];
          if (!${copy}) G.backend.snapshot = () => new Promise(() => {});
          else { const whole = G.backend.snapshot.bind(G.backend); G.backend.snapshot = (...a) => whole(...a).then((s) => { copies.push(s.parts.reduce((n, x) => n + x[1].byteLength, 0)); return s; }); }
          await new Promise((r) => setTimeout(r, 3000));
          const gaps = []; let last = performance.now(); const t0 = last;
          await new Promise((done) => { const f = (now) => { gaps.push(now - last); last = now; if (now - t0 < ${SECONDS * 1000}) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
          return { brains: G.own.N, fps: (gaps.length * 1000) / (last - t0), longest: Math.max(...gaps), copies: copies.length, bytes: copies[0] || 0 }; })()`, 120000);
        if (!r) await eye.stop();
        await p.close();
        if (!r) throw new Error('no WebGPU here, or this machine does not reach that size: the cost of the copy cannot be measured');
        const during = await eye.stop(), after = others(b.pid); gpuOthers = readings(before.gpu === null ? null : before, during, after, { waited: before.waited, timings: go });
        if (!busy(gpuOthers) || go >= 4 || free.over()) break;
        console.log(`  ${r.brains} brains, ${copy ? 'with' : 'without'} the copy: another program was on the machine while this was timed (GPU ${gpuOthers.before} / ${gpuOthers.during ? gpuOthers.during.mean : '?'} / ${gpuOthers.after} % before / during / after (${gpuOthers.during ? gpuOthers.during.max : '?'} % at most), processor ${gpuOthers.cpuBefore} / ${gpuOthers.cpuDuring} / ${gpuOthers.cpuAfter} %): taken again`);
      }
      runs.push({ copy, ...r, gpuOthers });
    }
    const of = (on, k) => runs.filter((x) => x.copy === on).map((x) => x[k]), mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    const size = { brains: runs[0].brains, bytes: Math.max(...of(true, 'bytes')), copiesPerRun: of(true, 'copies'), fpsWith: mean(of(true, 'fps')), fpsWithout: mean(of(false, 'fps')), runsWith: of(true, 'fps'), runsWithout: of(false, 'fps'), longestWith: Math.max(...of(true, 'longest')), longestWithout: Math.max(...of(false, 'longest')), gpuOthers: runs.map((x) => x.gpuOthers) };
    // the copy is seen when every run with it is slower than every run without it
    size.seen = Math.max(...size.runsWith) < Math.min(...size.runsWithout);
    sizes.push(size);
    console.log(`${String(size.brains).padStart(5)} brains · a copy of ${(size.bytes / 1048576).toFixed(1)} MB every ${every} s · ${size.fpsWith.toFixed(1)} pictures/s with it (${size.runsWith.map((x) => x.toFixed(1)).join(', ')}) · ${size.fpsWithout.toFixed(1)} without (${size.runsWithout.map((x) => x.toFixed(1)).join(', ')}) · longest gap ${size.longestWith.toFixed(0)} ms with, ${size.longestWithout.toFixed(0)} ms without · ${size.seen ? 'SEEN' : 'not seen'}`);
  }
  const quiet = sizes.every((z) => z.gpuOthers.every((o) => read(o) && !busy(o)));
  writeFileSync('data/copy-cost.json', JSON.stringify({ v: 'konomi-colony-copy-cost/2', when: new Date().toISOString(), every, seconds: SECONDS, viewport: '1600 x 900',
    method: `the game's own loop at each size, ${SECONDS} s a run after 3 s, with the copy and without it in turn (off, on, off, on), every gap between two pictures timed. "seen" is true when every run with the copy is slower than every run without it. Each run is timed only while other programs leave the machine alone, by Windows' own counters read before, every two seconds or so throughout, and after (gpuOthers): under ${BUSY} % of the GPU before and after and on average during, under ${SPIKE} % in any two seconds, and under ${CPU_BUSY} % of the processor before, during and after. A run another program got into is taken again, up to four times, and the whole measurement waits ${WAIT_MIN} minutes at most.`, sizes, quiet }, null, 1) + '\n');
  console.log(`data/copy-cost.json written · the copy is seen at ${sizes.filter((x) => x.seen).length} of ${sizes.length} sizes · ${quiet ? 'no other program on the machine in any run' : 'another program was on the machine in at least one run'}`);
} finally { await b.close(); srv.close(); }
