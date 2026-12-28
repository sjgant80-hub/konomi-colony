// claims.mjs — THE RECORD, SAID ONCE. Every number the page, the README and the papers show is read here from the files
// the runs wrote: data/run.json (the sealed run and its rulings), data/gates.json (the mutation gate), data/gpu-parity.json
// and data/wgsl-gate.json (the GPU held to the kernel), data/fps.json (frames per second) and data/science.json (the
// sourced figures). Nothing in this file is a result: it only formats what those files hold, and a file that is not
// there yet is shown as still sealing, never as a number.
import { readFileSync, existsSync } from 'node:fs';

export const FPS_BARS = Object.freeze([[1, 60], [8, 60], [64, 60], [512, 30], [4096, 10]]);   // CLAIMS.md, written before the shader existed
const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const f1 = (x) => (fin(x) ? x.toFixed(1) : 'none'), f2 = (x) => (fin(x) ? x.toFixed(2) : 'none'), f0 = (x) => (fin(x) ? Math.round(x).toLocaleString('en-GB') : 'none');
const times = (x) => (x === Infinity ? 'the control scored nothing' : fin(x) ? '×' + (x >= 10 ? x.toFixed(0) : x >= 2 ? x.toFixed(1) : x.toFixed(2)) : 'no pair');
const GOOD = new Set(['MEASURED', 'MET', 'HELD']);
const NAME = { random: 'RANDOM', scripted: 'SCRIPTED', 'ablate-cx': 'NO COMPASS', 'ablate-mb': 'NO MUSHROOM BODY', frozen: 'NO LEARNING', 'coord-off': 'NO COORDINATOR', night: 'NIGHT', circuit: 'CIRCUIT' };
export const PREDICTED = Object.freeze({ 'home-vector': 'MEASURED', food: 'MEASURED', 'food-without-compass': 'MEASURED', 'food-without-mushroom-body': 'MEASURED', 'food-without-learning': 'MEASURED', 'food-without-coordinator': 'VOID', 'first-trail': 'VOID', 'odour-choice': 'MEASURED', 'compass-by-day': 'MEASURED', sparsity: 'MET', 'home-vector-size': 'MET', 'no-compass': 'HELD', 'no-mushroom-body': 'HELD' });

/** load() → every record on disk, or null where there is none yet. */
export function load() {
  return { run: read('data/run.json'), gates: read('data/gates.json'), parity: read('data/gpu-parity.json'), wgsl: read('data/wgsl-gate.json'), fps: read('data/fps.json'), science: read('data/science.json'), seal: read('SEAL.json'), walk: read('data/walkthrough.json') };
}

/** facts(records) → what the records say, in the page's own terms: rulings, each with its numbers and its controls. */
export function facts(R) {
  const run = R.run && R.run.runs === R.run.expected ? R.run : null, S = run ? run.summary : null;
  const mean = (arm, stat) => (S && S[arm] && S[arm][stat] ? S[arm][stat].mean : NaN), count = (arm, stat) => (S && S[arm] && S[arm][stat] ? S[arm][stat].n : 0);
  const measures = run ? run.rulings.measures.map((m) => ({ ...m, predicted: PREDICTED[m.id], circuit: mean('circuit', m.stat), against: m.comparisons.map((c) => ({ ...c, name: NAME[c.control], mean: mean(c.control, m.stat), seeds: count(c.control, m.stat) })) })) : [];
  const bands = run ? run.rulings.bands.map((b) => ({ ...b, predicted: PREDICTED[b.id] })) : [];
  const dissociations = run ? run.rulings.dissociations.map((d) => ({ ...d, predicted: PREDICTED[d.id] })) : [];
  const M = (id) => measures.find((m) => m.id === id) || null, Bd = (id) => bands.find((b) => b.id === id) || null, D = (id) => dissociations.find((d) => d.id === id) || null;
  const all = [...measures, ...bands, ...dissociations];
  const fps = R.fps && Array.isArray(R.fps.levels) ? R.fps.levels.map((l) => ({ ...l, bar: (FPS_BARS.find((b) => b[0] === l.brains) || [0, NaN])[1] })).map((l) => ({ ...l, ruling: l.fps >= l.bar ? 'MET' : 'RED' })) : [];
  const gates = R.gates && R.gates.clean ? R.gates : null;
  return {
    sealed: !!run, run, mean, count, measures, bands, dissociations, M, Bd, D, fps, gates,
    seal: R.seal ? { at: R.seal.sealed, files: Object.keys(R.seal.files).length, digest: run ? run.seal : null } : null,
    parity: R.parity && R.parity.ok ? R.parity : null, wgsl: R.wgsl || null, science: R.science || null, walk: R.walk || null,
    tally: { asPredicted: all.filter((x) => x.ruling === x.predicted).length, total: all.length, good: all.filter((x) => GOOD.has(x.ruling)).length, fpsMet: fps.filter((l) => l.ruling === 'MET').length },
    config: run ? run.config : null, seeds: run ? run.seeds : [],
  };
}

const tag = (ruling) => `<span class="tag ${GOOD.has(ruling) ? 'cy' : ruling === 'SEALING' ? 'gd' : 'rd'}">${ruling}</span>`;
// one receipt: the number, what it is a number of, each ruling with its controls beside it, and the record it comes from
const stat = (o) => `<div class="stat"><div class="n">${o.n}</div><div class="u">${o.u}</div>${o.rows.map(([ruling, text]) => `<div class="r">${tag(ruling)}${text}</div>`).join('')}<a class="src" href="${o.href}">${o.src}</a></div>`;
const pct = (x) => f0(100 * x) + ' %';

/** cards(facts) → the eight receipts of the PROOF panel, as HTML: the number, its ruling, its controls, its source. */
export function cards(F) {
  if (!F.sealed) return stat({ n: 'sealing now', u: 'the sealed run: 64 runs on eight fresh seeds', rows: [['SEALING', 'the predictions are committed']], href: 'CLAIMS.md', src: 'THE PREDICTIONS' });
  const food = F.M('food'), hv = F.M('home-vector'), ch = F.M('odour-choice'), tr = F.M('first-trail'), sp = F.Bd('sparsity'), size = F.Bd('home-vector-size'), day = F.M('compass-by-day');
  const parts = ['food-without-compass', 'food-without-mushroom-body', 'food-without-learning', 'food-without-coordinator'].map((id) => F.M(id));
  const dis = [F.D('no-compass'), F.D('no-mushroom-body')], held = dis.filter((d) => d.ruling === 'HELD').length, bl = (arm) => f2(F.mean(arm, 'hvErrBL'));
  const paired = (a) => (a.n === 0 ? `${a.name} no pair` : null);
  const out = [];
  out.push(stat({ n: f1(food.circuit), u: 'grain home per 1,000 frames', rows: [[food.ruling, food.against.map((a) => `${a.name} ${f1(a.mean)}`).join(' &middot; ')]], href: 'data/run.json', src: `${F.seeds.length} SEEDS &middot; ${F.config.N} ANTS` }));
  out.push(stat({ n: times(parts[0].comparisons[0].ratio), u: 'the food the compass is worth', rows: parts.map((p) => [p.ruling, `${p.against[0].name} ${f1(p.against[0].mean)}`]), href: 'data/run.json', src: 'FOOD WITHOUT EACH PART' }));
  out.push(stat({ n: bl('circuit'), u: `body lengths out, ${f1(F.mean('circuit', 'hvDistBL'))} from the nest`, rows: [[hv.ruling, hv.against.map((a) => paired(a) || `${a.name} ${bl(a.control)}`).join(' &middot; ')], [size.ruling, `error &divide; distance ${f2(size.value)}, bar ${size.hi}`], [day.ruling, `by night ${bl('night')}`]], href: 'data/run.json', src: 'READ OFF 16 MEMORY COLUMNS' }));
  out.push(stat({ n: pct(ch.circuit), u: 'of rewarded ants choose the rewarded smell', rows: [[ch.ruling, ch.against.map((a) => `${a.name} ${pct(a.mean)}`).join(' &middot; ')]], href: 'data/run.json', src: 'CHOICE ASSAY, LEARNING OFF' }));
  out.push(stat({ n: f2(sp.value) + ' %', u: 'of Kenyon cells firing', rows: [[sp.ruling, `the fly's measured band, ${sp.lo} to ${sp.hi} % (Lin 2014)`]], href: 'data/science.json', src: 'THE BAR, SOURCED' }));
  out.push(stat({ n: f0(tr.circuit), u: 'frames to a first trail', rows: [[tr.ruling, tr.against.map((a) => `${a.name} ${f0(a.mean)}`).join(' &middot; ')]], href: 'CLAIMS.md', src: `PREDICTED ${tr.predicted}` }));
  out.push(stat({ n: `${held} of ${dis.length}`, u: 'ablations broke one ability and spared the other', rows: dis.map((d) => [d.ruling, `${NAME[d.arm]}: ${d.breaks} ${times(d.broke.ratio)} worse${d.spared.some((x) => x.n === 0) ? '; the other unpaired' : ''}`]), href: 'data/run.json', src: 'TWO ABLATIONS' }));
  if (F.fps.length) {
    const last = F.fps[F.fps.length - 1], by = ['MET', 'RED'].map((r) => [r, F.fps.filter((l) => l.ruling === r)]).filter(([, l]) => l.length);
    out.push(stat({ n: f0(last.fps), u: `frames a second at ${f0(last.brains)} brains`, rows: by.map(([r, l]) => [r, l.map((x) => `${f0(x.brains)}: ${f0(x.fps)}`).join(' &middot; ') + (r === 'RED' ? ` (bars ${l.map((x) => x.bar).join(', ')})` : '')]), href: 'data/fps.json', src: 'CHROME &middot; WEBGPU &middot; THIS LAPTOP' }));
  } else out.push(stat({ n: 'sealing now', u: 'frames a second at every EXPAND level', rows: [['SEALING', 'each level against its sealed bar']], href: 'CLAIMS.md', src: 'THE BARS' }));
  return out.join('\n    ');
}

// the named cause of each ruling that did not hold, written from the record's own numbers, in one line
function cause(x, F) {
  const hvRandom = F.count('random', 'hvRatio'), seeds = F.seeds.length, won = (a) => `${times(a.ratio)}, ${fin(a.wins) ? Math.round(a.wins * a.n) : 0} of ${a.n} seeds`;
  if (x.id === 'home-vector') {
    const cx = x.against.find((a) => a.control === 'ablate-cx'), rnd = x.against.find((a) => a.control === 'random');
    if (rnd && rnd.n === 0) return `${won(cx)} over NO COMPASS. RANDOM grasped nothing in ${seeds - hvRandom} of ${seeds} seeds, so the rule had no pair to rule on. Cause: the plan gave a control that never grasps no score.`;
  }
  if (x.id === 'no-mushroom-body' && x.ruling === 'UNSPARING') {
    const r = x.spared.find((s) => s.control === 'random');
    if (r && r.n === 0) return `Cutting it broke odour choice ${times(x.broke.ratio)}. Its home vector (${f2(F.mean('ablate-mb', 'hvRatio'))}) could not be ruled spared: the same missing RANDOM pair.`;
  }
  if (x.id === 'food-without-coordinator') return `${f1(x.circuit)} against ${f1(x.against[0].mean)} without it: ${won(x.against[0])}. The coordinator adds nothing to foraging here.`;
  if (x.id === 'first-trail') { const s = x.against.find((a) => a.control === 'scripted'); if (s && !s.beats) return `${f0(x.circuit)} frames against the scripted rule's ${f0(s.mean)}: ${won(s)}. A rule that follows smell lays a first trail as fast.`; }
  if (x.against) return `Circuit ${f2(x.circuit)}; ${x.against.map((a) => `${a.name} ${f2(a.mean)}, ${won(a)}${a.beats ? '' : ' (did not beat it)'}`).join('; ')}. The bar is ×${F.run.margin} and ${Math.round(F.run.wins * seeds)} of ${seeds} seeds.`;
  if (x.lo !== undefined) return `${f2(x.value)} against a bar of ${x.lo} to ${x.hi}.`;
  return `Broke ${x.breaks} ${times(x.broke.ratio)}${x.broke.beats ? '' : ' (below the bar)'}; spared ${x.spares}: ${x.spared.map((s) => `${NAME[s.control]} ${times(s.ratio)}${s.beats ? '' : ' (did not beat it)'}`).join(', ')}.`;
}

/** reds(facts) → every ruling that did not hold, one line each, with its numbers and its named cause. */
export function reds(F) {
  if (!F.sealed) return [];
  const out = [];
  for (const x of [...F.measures, ...F.bands, ...F.dissociations]) if (!GOOD.has(x.ruling)) out.push({ id: x.id, ruling: x.ruling, predicted: x.predicted, text: cause(x, F) });
  if (F.wgsl && F.wgsl.unreached + F.wgsl.survived > 0) out.push({ id: 'shader-gate', ruling: 'RED', predicted: null, text: `${f0(F.wgsl.killed)} of ${f0(F.wgsl.total)} shader mutants caught, ${F.wgsl.equivalent} more change not one bit; ${F.wgsl.unreached + F.wgsl.survived} are not caught: each differs only at an exact equality no scene produces.` });
  for (const l of F.fps) if (l.ruling === 'RED') out.push({ id: `fps-${l.brains}`, ruling: 'RED', predicted: 'MET', text: `${f0(l.fps)} frames a second at ${f0(l.brains)} brains against a sealed bar of ${l.bar}, written before the shader existed.` });
  return out;
}

/** redsHtml(facts, fixed) → the fail-wall: every red as a line, then the fixed limits of the build. */
export function redsHtml(F, fixed) {
  const lines = reds(F).map((r) => `<p><span class="tag rd">${r.ruling}</span><b>${r.id}</b> <span class="c">${r.predicted === null ? 'not sealed' : r.predicted !== r.ruling ? `predicted ${r.predicted}` : 'as predicted'}</span> ${r.text}</p>`);
  return [...lines, ...fixed.map((t) => `<p>${t}</p>`)].join('\n    ');
}

/** table(facts) → the results as Markdown, for the README and the papers. */
export function table(F) {
  if (!F.sealed) return '_The sealed run is in progress._';
  const rows = ['| measure | circuit | against | ruling | predicted |', '| --- | --- | --- | --- | --- |'];
  for (const m of F.measures) rows.push(`| \`${m.id}\` | ${m.stat === 'firstTrail' ? f0(m.circuit) : f2(m.circuit)} | ${m.against.map((a) => `${a.name} ${m.stat === 'firstTrail' ? f0(a.mean) : f2(a.mean)} ${a.n === 0 ? `(grasped in ${a.seeds} of ${F.seeds.length} seeds only: no pair)` : `(${times(a.ratio)}, ${Math.round(a.wins * a.n)}/${a.n} seeds)`}`).join('; ')} | **${m.ruling}** | ${m.predicted} |`);
  for (const b of F.bands) rows.push(`| \`${b.id}\` | ${f2(b.value)} | bar ${b.lo} to ${b.hi} | **${b.ruling}** | ${b.predicted} |`);
  for (const d of F.dissociations) rows.push(`| \`${d.id}\` | cut: ${NAME[d.arm]} | broke \`${d.breaks}\` ${times(d.broke.ratio)}; spared \`${d.spares}\`: ${d.spared.map((s) => `${NAME[s.control]} ${times(s.ratio)}`).join(', ')} | **${d.ruling}** | ${d.predicted} |`);
  return rows.join('\n');
}

/** arms(facts) → every arm's headline numbers as Markdown: the measured number beside its controls. */
export function arms(F) {
  if (!F.sealed) return '';
  const rows = ['| arm | grain home / 1,000 frames | home-vector error (BL) | at distance (BL) | error over distance | chose rewarded smell | Kenyon cells firing | first trail (frames) |', '| --- | --- | --- | --- | --- | --- | --- | --- |'];
  for (const arm of ['circuit', 'random', 'scripted', 'ablate-cx', 'ablate-mb', 'frozen', 'coord-off', 'night']) {
    const sd = F.run.summary[arm].ratePerK.sd;
    rows.push(`| ${NAME[arm]} | ${f2(F.mean(arm, 'ratePerK'))} ± ${f2(sd)} | ${f2(F.mean(arm, 'hvErrBL'))} | ${f1(F.mean(arm, 'hvDistBL'))} | ${f2(F.mean(arm, 'hvRatio'))}${F.count(arm, 'hvRatio') < F.seeds.length ? ` (${F.count(arm, 'hvRatio')} of ${F.seeds.length} seeds)` : ''} | ${fin(F.mean(arm, 'choiceShare')) ? f0(100 * F.mean(arm, 'choiceShare')) + ' %' : 'none'} | ${fin(F.mean(arm, 'sparsityPct')) ? f2(F.mean(arm, 'sparsityPct')) + ' %' : 'none'} | ${f0(F.mean(arm, 'firstTrail'))} |`);
  }
  return rows.join('\n');
}
export const fmt = { f0, f1, f2, times, NAME, GOOD };
