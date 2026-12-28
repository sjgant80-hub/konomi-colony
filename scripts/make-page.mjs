// make-page.mjs — BUILD THE PAGE. One index.html: the gated kernels, byte for byte, each in its own scope (the code the
// witness gate mutates IS the code the page runs), the GPU step and the renderers, the game, and the record baked in
// from the files the runs wrote (src/claims.mjs). Nothing on the page is typed here by hand.
//   node scripts/make-page.mjs            write index.html, sw.js, manifest.webmanifest
//   node scripts/make-page.mjs --check    (CI) the committed index.html is exactly what this build produces
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { posix, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { load, facts, cards, redsHtml } from '../src/claims.mjs';

// the kernels the page runs, in the order they depend on one another
export const MODULES = [
  ['sha', 'vendor/house-standard/sha256.mjs'], ['diceCore', 'vendor/world-engine/dice-core.mjs'], ['coordCore', 'vendor/femto-cube/coordinator-core.mjs'], ['dotcell', 'vendor/emergent-language/dotcell-core.mjs'],
  ['params', 'kernel/params.mjs'], ['dice', 'kernel/dice.mjs'], ['ring', 'kernel/ring.mjs'], ['homevec', 'kernel/homevec.mjs'], ['mushroom', 'kernel/mushroom.mjs'], ['learn', 'kernel/learn.mjs'], ['gate', 'kernel/gate.mjs'],
  ['genome', 'kernel/genome.mjs'], ['world', 'kernel/world.mjs'], ['body', 'kernel/body.mjs'], ['brain', 'kernel/brain.mjs'], ['colony', 'kernel/colony.mjs'], ['sky', 'kernel/sky.mjs'], ['expand', 'kernel/expand.mjs'],
  ['score', 'kernel/score.mjs'], ['save', 'kernel/save.mjs'], ['ladder', 'kernel/ladder.mjs'],
];
export const APP = ['page/sim-gpu.js', 'page/render-gpu.js', 'page/render-gl.js', 'page/audio.js', 'page/game.js'];
// what the build has cut down from the brief, and why: on the page, behind a click, in these words
export const LIMITS = [
  '<b>Sealed at 64 ants on the CPU kernel.</b> The game runs 4,096 on the GPU; no sealed claim is made at that size.',
  '<b>No ant connectome exists.</b> The circuits are the fly&rsquo;s and the bee&rsquo;s; each figure says which animal it is from.',
  '<b>The feeder-vector copy is this model&rsquo;s choice.</b> How the insect stores a learned vector is unknown (Knaden 2006).',
  '<b>The coordinator is not insect anatomy.</b> It was put under test like every other part.',
];

/** scope(name, file) → that module as one scope of the bundle: its imports read from the scopes before it, its exports returned. */
export async function scope(name, file) {
  const names = Object.keys(await import(pathToFileURL(resolve(file)).href)).filter((n) => n !== 'default');
  let code = readFileSync(file, 'utf8').replace(/^import\s+\{([^}]+)\}\s+from\s+'([^']+)';?[ \t]*$/gm, (_, list, from) => {
    const target = posix.normalize(posix.join(posix.dirname(file), from)), found = MODULES.find(([, f]) => f === target);
    if (!found) throw new Error(`${file} imports ${target}, which the bundle does not carry`);
    return `const { ${list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.replace(/\s+as\s+/, ': ')).join(', ')} } = KN.${found[0]};`;
  });
  code = code.replace(/^export\s+\{[^}]*\};?[ \t]*$/gm, '').replace(/^export\s+(?=const|let|function|class|async)/gm, '');
  if (/^\s*(?:import|export)\b/m.test(code)) throw new Error(`${file}: an import or an export the bundler did not rewrite`);
  return `// ---- ${file} ----\nKN.${name} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
}

const sha = (s) => createHash('sha256').update(s).digest('hex');
/** build() → { html, sw, manifest, record }: the page and its two small companions, as text. */
export async function build() {
  const R = load(), F = facts(R);
  const kernels = ['const KN = {};'];
  for (const [name, file] of MODULES) kernels.push(await scope(name, file));
  const app = APP.map((f) => `// ---- ${f} ----\n${readFileSync(f, 'utf8')}`).join('\n');
  const g = F.gates, p = F.parity, w = F.wgsl;
  // what the page itself carries of the record (for the receipt a player exports): rulings, seal, gate, parity
  const record = {
    seal: F.seal, sealedRun: F.sealed ? { seeds: F.seeds, ants: F.config.N, kenyonCells: F.config.K, frames: F.config.frames, runs: F.run.runs } : null,
    rulings: F.sealed ? [...F.measures.map((m) => ({ id: m.id, ruling: m.ruling, predicted: m.predicted, circuit: m.circuit, against: m.against.map((a) => ({ control: a.control, mean: a.mean, ratio: a.ratio === Infinity ? 'Infinity' : a.ratio, wins: a.wins, seeds: a.n })) })), ...F.bands.map((b) => ({ id: b.id, ruling: b.ruling, predicted: b.predicted, value: b.value, lo: b.lo, hi: b.hi })), ...F.dissociations.map((d) => ({ id: d.id, ruling: d.ruling, predicted: d.predicted }))] : null,
    gates: g ? { killed: g.killed, total: g.total, kernels: Object.keys(g.files).length, baselined: g.baselined } : null,
    gpu: p ? { scenes: p.scenes, checks: p.checks, worst: p.worst, adapter: p.adapter } : null, wgslGate: w ? { killed: w.killed, total: w.total } : null,
    fps: F.fps.map((l) => ({ brains: l.brains, fps: l.fps, bar: l.bar, ruling: l.ruling })), science: R.science ? { figures: R.science.figures.length, checked: R.science.checked } : null,
  };
  const sealLine = F.sealed ? `sealed ${F.seal.at.slice(0, 10)} &middot; ${F.run.runs} runs &middot; ${F.tally.asPredicted} of ${F.tally.total} rulings as predicted` : 'sealed before measuring; the run is sealing now';
  const gateLine = g ? `${g.killed} of ${g.total} mutants killed across ${Object.keys(g.files).length} kernels, none baselined${p ? `; GPU = kernel on ${p.checks.toLocaleString('en-GB')} values` : ''}${w ? `; ${w.killed} of ${w.total} shader mutants caught` : ''}` : 'every kernel mutation-gated clean, nothing baselined';
  let html = readFileSync('page/template.html', 'utf8');
  const put = (mark, text) => { if (!html.includes(mark)) throw new Error(`the template has no ${mark}`); html = html.split(mark).join(text); };
  put('/*PAGE_CSS*/', readFileSync('page/style.css', 'utf8').trim());
  put('<!--RECEIPTS-->', cards(F)); put('<!--REDS-->', redsHtml(F, LIMITS)); put('<!--SEAL_LINE-->', sealLine); put('<!--GATE_LINE-->', gateLine);
  put('/*DATA*/', JSON.stringify(record).replace(/</g, '\\u003c'));
  put('/*KERNELS*/', kernels.join('\n')); put('/*APP*/', app);
  for (const bad of ['</script', '<!--']) { const body = kernels.join('\n') + app; if (body.includes(bad)) throw new Error(`the script holds ${bad}, which would end it early`); }
  // the offline shell: the page, its faces and its downloads, cached under the hash of the page so a new build replaces the old
  const assets = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', ...['fraunces-italic', 'fraunces', 'hanken-grotesk', 'jetbrains-mono'].map((f) => `vendor/house-standard/fonts/${f}.woff2`)];
  const later = ['docs/white-paper.pdf', 'docs/white-paper.md', 'docs/brochure.pdf', 'docs/brochure.md', 'docs/blueprint.pdf', 'docs/blueprint.md', 'data/run.json', 'data/gates.json', 'data/science.json', 'data/fps.json', 'CLAIMS.md'];
  const sw = `// sw.js — written by scripts/make-page.mjs. The game works with no network after the first visit: the page and its faces
// are cached on install, the downloads when first asked for. Nothing is ever sent anywhere.
const CACHE = 'konomi-colony-${sha(html).slice(0, 16)}';
const SHELL = ${JSON.stringify(assets)};
const LATER = ${JSON.stringify(later)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).then(() => Promise.allSettled(LATER.map((u) => c.add(u))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })));
});
`;
  const manifest = JSON.stringify({ name: 'Konomi Colony', short_name: 'Colony', description: 'A glass ant farm you play. Every ant steers with two insect brain circuits, on your own graphics card.', start_url: './', scope: './', display: 'fullscreen', orientation: 'landscape', background_color: '#02070c', theme_color: '#02070c', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }] }, null, 1) + '\n';
  return { html, sw, manifest, record, facts: F };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/make-page.mjs')) {
  const out = await build();
  if (process.argv.includes('--check')) {
    const same = existsSync('index.html') && readFileSync('index.html', 'utf8') === out.html && existsSync('sw.js') && readFileSync('sw.js', 'utf8') === out.sw;
    console.log(same ? 'index.html and sw.js are exactly what this build produces' : 'index.html or sw.js is not what this build produces: run node scripts/make-page.mjs');
    process.exit(same ? 0 : 1);
  }
  writeFileSync('index.html', out.html); writeFileSync('sw.js', out.sw); writeFileSync('manifest.webmanifest', out.manifest);
  console.log(`index.html ${(out.html.length / 1024).toFixed(0)} KB · ${MODULES.length} kernels in scopes · record: ${out.facts.sealed ? `${out.facts.tally.asPredicted}/${out.facts.tally.total} rulings as predicted` : 'the sealed run is not complete'} · gate ${out.record.gates ? out.record.gates.killed + '/' + out.record.gates.total : 'no record'}`);
}
