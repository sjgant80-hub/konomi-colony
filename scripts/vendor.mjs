// vendor.mjs — pull the estate organs this build stands on. Nothing here is re-written: each source file is copied byte
// for byte from its repository, its SHA-256 and commit are written to SOURCE.json beside it, and where a build needs only
// part of a file the part is CUT OUT of the pinned bytes by name (never retyped) into a *-core.mjs next to it.
// test/vendor.test.mjs re-derives every core from the pinned bytes and fails on any drift.
//   node scripts/vendor.mjs            copy from the sibling repositories on this machine and regenerate the cores
//   node scripts/vendor.mjs --check    no copy: the pinned files hash to SOURCE.json and every core is its own extraction
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ORGANS = [
  { organ: 'world-engine', why: 'the counter-hash dice of its latent-rollout loop: one draw per (key, frame, ant, stream), identical on CPU and GPU', files: [['src/planner.mjs', 'planner.mjs']], core: { from: 'planner.mjs', to: 'dice-core.mjs', names: ['pcg', 'hashU'] } },
  { organ: 'femto-cube', why: 'the cube coordinator: an entropy baseline that decides, with no fixed threshold, when a decision is handed on', files: [['src/coordinator.mjs', 'coordinator.mjs']], core: { from: 'coordinator.mjs', to: 'coordinator-core.mjs', names: ['entropy', 'baseline', 'observe', 'threshold'] } },
  { organ: 'emergent-language', why: 'the Konomi dot-cell: six lit points in a 2x3 cell, the written form of a pattern of lit points in a solid', files: [['src/dotcell.mjs', 'dotcell.mjs']], core: { from: 'dotcell.mjs', to: 'dotcell-core.mjs', names: ['bits', 'dotRows', 'popcount', 'renderText'] } },
  { organ: 'live-weights', why: 'the WebGPU plumbing: the headless-Chrome driver its WGSL gate runs on, and the gate\'s own mutant generator', files: [['test/browser.mjs', 'browser.mjs'], ['scripts/wgsl-gate.mjs', 'wgsl-gate.mjs'], ['scripts/deep-gate.mjs', 'deep-gate.mjs']] },
  { organ: 'house-standard', why: 'the ship gate, the token sheet the overlay panels are set in, the three faces, and the SHA-256 the genome is read with', files: [['src/standard.mjs', 'standard.mjs'], ['kit/house.css', 'house.css'], ['vendor/light/sha256.mjs', 'sha256.mjs'], ['vendor/fonts/fraunces/files/fraunces-latin-full-normal.woff2', 'fonts/fraunces.woff2'], ['vendor/fonts/fraunces/files/fraunces-latin-full-italic.woff2', 'fonts/fraunces-italic.woff2'], ['vendor/fonts/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', 'fonts/hanken-grotesk.woff2'], ['vendor/fonts/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'fonts/jetbrains-mono.woff2']] },
  { organ: 'witness', why: 'witness v0.6, the mutation gate every kernel here is held to', files: [['witness.mjs', 'witness.mjs'], ['runner.mjs', 'runner.mjs']] },
  { organ: 'konomi-mesh', why: 'the device ladder: the rungs a mind was already measured on, so the phone path here is that path', files: [['src/ladder.mjs', 'ladder.mjs']], rungs: true },
];
const HOME = process.env.ESTATE_HOME || '..';      // the other repositories, checked out beside this one
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** extract(src, name) → the declaration of `name` cut out of src: a function (brace-matched) or a one-line const. '' when absent. */
export function extract(src, name) {
  const s = typeof src === 'string' ? src : '';
  const fn = new RegExp(`(^|\\n)(?:export )?function ${name}\\(`).exec(s);
  if (fn) {
    const start = fn.index + fn[1].length, open = s.indexOf('{', start);
    let depth = 0;
    for (let i = open; i < s.length; i++) {
      if (s[i] === '{') depth++;
      else if (s[i] === '}') { depth--; if (depth === 0) return s.slice(start, i + 1).replace(/^export /, ''); }
    }
    return '';
  }
  const c = new RegExp(`(^|\\n)(?:export )?const ${name} = [^\\n]*`).exec(s);
  return c ? s.slice(c.index + c[1].length, c.index + c[0].length).replace(/^export /, '') : '';
}
/** coreOf(src, spec, organ) → the text of a *-core.mjs: the named declarations, in order, exported, and nothing else. */
export function coreOf(src, spec, organ) {
  const parts = spec.names.map((n) => extract(src, n));
  if (parts.some((p) => p === '')) return '';
  return `// ${spec.to} — CUT, not written: ${spec.names.join(', ')} taken by name out of vendor/${organ}/${spec.from} (pinned in SOURCE.json).\n// Regenerate with node scripts/vendor.mjs; test/vendor.test.mjs fails if this file is anything else.\n` + parts.join('\n') + `\nexport { ${spec.names.join(', ')} };\n`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const check = process.argv.includes('--check'); let bad = 0;
  for (const o of ORGANS) {
    const dir = join('vendor', o.organ), srcFile = join(dir, 'SOURCE.json');
    if (!check) {
      const repo = join(HOME, o.organ), files = {};
      for (const [from, to] of o.files) { mkdirSync(dirname(join(dir, to)), { recursive: true }); copyFileSync(join(repo, from), join(dir, to)); files[to] = { from, sha256: sha(readFileSync(join(dir, to))) }; }
      const commit = execSync('git log -1 --format=%H', { cwd: repo, encoding: 'utf8' }).trim();
      const rec = { repo: `sjgant80-hub/${o.organ}`, commit, why: o.why, files };
      if (o.core) { const text = coreOf(readFileSync(join(dir, o.core.from), 'utf8'), o.core, o.organ); if (!text) throw new Error(`cannot cut ${o.core.names} out of ${o.organ}`); writeFileSync(join(dir, o.core.to), text); rec.core = { file: o.core.to, cutFrom: o.core.from, names: o.core.names, sha256: sha(text) }; }
      if (o.rungs) { const m = await import(pathToFileURL(join(repo, 'src/ladder.mjs')).href); const rungs = { order: m.ORDER, rungs: m.RUNGS }; writeFileSync(join(dir, 'rungs.json'), JSON.stringify(rungs, null, 1) + '\n'); rec.rungs = { file: 'rungs.json', readFrom: 'RUNGS and ORDER as src/ladder.mjs exports them', sha256: sha(JSON.stringify(rungs, null, 1) + '\n') }; }
      writeFileSync(srcFile, JSON.stringify(rec, null, 1) + '\n');
      console.log(`vendored ${o.organ} @ ${commit.slice(0, 10)}: ${Object.keys(files).length} file(s)${o.core ? ', core ' + o.core.to : ''}${o.rungs ? ', rungs.json' : ''}`);
    } else {
      const rec = existsSync(srcFile) ? JSON.parse(readFileSync(srcFile, 'utf8')) : null;
      if (!rec) { console.log(`MISSING ${srcFile}`); bad++; continue; }
      for (const [to, f] of Object.entries(rec.files)) if (!existsSync(join(dir, to)) || sha(readFileSync(join(dir, to))) !== f.sha256) { console.log(`DRIFT ${join(dir, to)}`); bad++; }
      if (o.core) { const text = coreOf(readFileSync(join(dir, o.core.from), 'utf8'), o.core, o.organ); if (!existsSync(join(dir, o.core.to)) || readFileSync(join(dir, o.core.to), 'utf8') !== text) { console.log(`DRIFT ${join(dir, o.core.to)} is not its own extraction`); bad++; } }
    }
  }
  if (check) console.log(bad ? `${bad} vendored file(s) differ from their pins` : `every vendored file hashes to its pin and every core is its own extraction (${ORGANS.length} organs)`);
  process.exit(bad ? 1 : 0);
}
