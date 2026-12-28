// page.test.mjs — THE BUILT PAGE. index.html is exactly what scripts/make-page.mjs builds from the kernels and the
// records; every kernel is in it byte for byte, in its own scope; both credits are in the footer and in the blueprint;
// the ship gate passes; no panel holds more than eight lines; every link leads to a file; nothing is loaded from
// anywhere else. Then, where Chrome is installed, the page is opened and played on the CPU path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { build, scope, MODULES, APP } from '../scripts/make-page.mjs';
import { check } from '../vendor/house-standard/standard.mjs';
import { browserPath } from '../vendor/live-weights/browser.mjs';

const CREDITS = ['Powered by the Konomi architecture, created by Thomas Frumkin.', 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.'];
const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body'), html.indexOf('<script type="application/json"'));
const section = (id) => { const a = body.indexOf(`id="${id}"`), b = body.indexOf('</aside>', a); return body.slice(a, b); };
const text = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&mdash;/g, '—').replace(/\s+/g, ' ');

test('index.html, sw.js and the manifest are exactly what this build produces', async () => {
  const out = await build();
  assert.equal(html, out.html, 'index.html is stale: run node scripts/make-page.mjs');
  assert.equal(readFileSync('sw.js', 'utf8'), out.sw); assert.equal(readFileSync('manifest.webmanifest', 'utf8'), out.manifest);
});
test('every kernel is in the page byte for byte, each in its own scope, and so is the shell', async () => {
  for (const [name, file] of MODULES) assert.ok(html.includes(await scope(name, file)), `${file} is not in the page as built`);
  for (const f of APP) assert.ok(html.includes(readFileSync(f, 'utf8')), `${f} is not in the page as written`);
  for (const [, file] of MODULES) { const src = readFileSync(file, 'utf8'), fn = src.split('\n').find((l) => /^export function \w+/.test(l)); if (fn) assert.ok(html.includes(fn.replace(/^export /, '')), `${file}: its code is not in the page`); }
});
test('both credits, verbatim: in the footer and in the blueprint', () => {
  const foot = text(body.slice(body.indexOf('<footer'), body.indexOf('</footer>'))), blue = text(section('p-blueprint'));
  for (const c of CREDITS) { assert.ok(foot.includes(c), 'footer: ' + c); assert.ok(blue.includes(c), 'blueprint: ' + c); }
});
test('the ship gate passes on the built page', () => {
  const r = check(html);
  assert.ok(r.pass, r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.why}`).join('; '));
});
test('no panel holds more than eight lines, and none is a wall of prose', () => {
  for (const id of ['keys', 'science', 'proof', 'blueprint', 'team', 'data', 'set']) {
    const s = section('p-' + id), lines = (s.match(/<li\b/g) || []).length, rows = (s.match(/class="srow"/g) || []).length, stats = (s.match(/class="stat"/g) || []).length;
    assert.ok(lines <= 8 && rows <= 8 && stats <= 8, `${id}: ${lines} lines, ${rows} rows, ${stats} receipts`);
    assert.ok(lines + rows + stats > 0, `${id} is empty`);
    for (const li of s.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) || []) assert.ok(text(li).split(' ').filter(Boolean).length <= 34, `${id}: a line of more than 34 words: ${text(li).slice(0, 60)}`);
  }
});
test('every citation in the science panel is a source the figures were found in', () => {
  const cites = JSON.parse(readFileSync('data/science.json', 'utf8')).figures.map((f) => f.cite).join(' | ');
  const named = [...section('p-science').matchAll(/<span class="c">([^<]+)<\/span>/g)].flatMap((m) => m[1].split(/[·,]|&middot;/).map((x) => x.trim()).filter((x) => /\d{4}/.test(x)));
  assert.ok(named.length >= 8, 'the panel cites its sources');
  for (const c of named) { const [who, year] = [c.replace(/\s*\d{4}.*/, ''), c.match(/\d{4}/)[0]]; assert.ok(new RegExp(who.replace(/[-]/g, '.') + '[^|]*' + year).test(cites), `"${c}" is not among the sourced figures`); }
});
test('every link on the page leads to a file in this repository, and nothing is loaded from anywhere else', () => {
  const hrefs = [...body.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length >= 12);
  for (const h of hrefs) { assert.ok(!/^[a-z]+:/i.test(h), `${h} leaves the page`); assert.ok(existsSync(h), `${h} does not exist`); }
  for (const pdf of hrefs.filter((h) => h.endsWith('.pdf'))) assert.equal(readFileSync(pdf).subarray(0, 5).toString(), '%PDF-', pdf);
  const outside = [...html.matchAll(/(?:src|href)\s*=\s*["'](https?:)?\/\/[^"']+/g)].map((m) => m[0]);
  assert.deepEqual(outside, [], 'the page loads something from another origin');
  assert.ok(!/\bfetch\(\s*['"`]https?:/.test(html) && !/XMLHttpRequest|sendBeacon|WebSocket\(/.test(html), 'the page talks to a server');
});
test('the page says what it is, takes the player\'s own data and gives it back', () => {
  for (const id of ['crystal', 'file', 'load', 'word', 'saveBtn', 'csvBtn', 'receiptBtn', 'expand', 'shrink', 'go']) assert.ok(body.includes(`id="${id}"`), id);
  assert.ok(/No ant connectome exists/.test(text(section('p-science'))));
  assert.ok(/class="tag rd"/.test(section('p-proof')), 'a failure is shown as a failure');
});
test('in Chrome, on the CPU path: the page boots, plays, and logs no error', { skip: browserPath() ? false : 'no Google Chrome on this machine' }, async (t) => {
  const { openChrome, serve } = await import('../scripts/chrome.mjs');
  const srv = await serve(process.cwd());
  let b;
  try { b = await openChrome({ width: 1280, height: 720 }); } catch (e) { srv.close(); t.skip('Chrome would not start here: ' + e.message); return; }
  try {
    const p = await b.page(`${srv.url}/index.html?run=cpu`);
    const boot = await p.eval('window.__colony.ready.then(() => ({ kind: window.__colony.G.backend ? window.__colony.G.backend.kind : null, N: window.__colony.G.own ? window.__colony.G.own.N : 0, toast: document.getElementById("toast").textContent }))', 120000);
    if (boot.kind === null && /WebGL2/.test(boot.toast)) { t.skip('this browser has no WebGL2: nothing to draw with here'); return; }
    assert.equal(boot.kind, 'cpu'); assert.equal(boot.N, 64);
    await p.eval('window.__colony.begin()');
    const r = await p.eval('(async () => { const C = window.__colony, G = C.G; G.paused = true; await new Promise((r) => setTimeout(r, 200)); const f0 = G.backend.frame, h0 = await C.hash(); await C.step(120); return { frames: G.backend.frame - f0, moved: (await C.hash()) !== h0, playing: document.body.classList.contains("playing") }; })()', 180000);
    assert.equal(r.frames, 120); assert.ok(r.moved, 'the colony moved'); assert.ok(r.playing);
    const errors = p.log.filter((l) => (l.kind === 'exception' || l.kind === 'error') && !/icon\.svg|favicon/.test(l.text)).map((l) => l.text);
    assert.deepEqual(errors, []);
  } finally { await b.close(); srv.close(); }
});
