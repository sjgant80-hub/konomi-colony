import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ORGANS, extract, coreOf } from '../scripts/vendor.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
test('every vendored file hashes to the pin in its SOURCE.json', () => {
  for (const o of ORGANS) {
    const rec = JSON.parse(readFileSync(`vendor/${o.organ}/SOURCE.json`, 'utf8'));
    assert.equal(rec.repo, `sjgant80-hub/${o.organ}`); assert.match(rec.commit, /^[0-9a-f]{40}$/); assert.ok(rec.why.length > 20);
    assert.deepEqual(Object.keys(rec.files).sort(), o.files.map(([, to]) => to).sort());
    for (const [to, f] of Object.entries(rec.files)) assert.equal(sha(readFileSync(`vendor/${o.organ}/${to}`)), f.sha256, `vendor/${o.organ}/${to}`);
  }
});
test('every core is cut out of its pinned source, not written', () => {
  for (const o of ORGANS.filter((x) => x.core)) {
    const src = readFileSync(`vendor/${o.organ}/${o.core.from}`, 'utf8'), core = readFileSync(`vendor/${o.organ}/${o.core.to}`, 'utf8');
    assert.equal(core, coreOf(src, o.core, o.organ));
    for (const name of o.core.names) assert.ok(src.includes(extract(src, name)) && extract(src, name).length > 10, name);
  }
});
test('the vendor folder holds only what the list names', () => {
  assert.deepEqual(readdirSync('vendor').sort(), ORGANS.map((o) => o.organ).sort());
  assert.equal(existsSync('witness.baseline.json'), false);                 // nothing is baselined in this repository
});
test('extract: a function by name, braces matched; a one-line const; nothing for a name that is not there', () => {
  const src = 'const a = 1;\nexport function f(x) { if (x) { return { y: 1 }; } return 2; }\nfunction g() { return 3; }\nexport const h = (s) => s + 1;\n';
  assert.equal(extract(src, 'f'), 'function f(x) { if (x) { return { y: 1 }; } return 2; }');
  assert.equal(extract(src, 'g'), 'function g() { return 3; }');
  assert.equal(extract(src, 'h'), 'const h = (s) => s + 1;'); assert.equal(extract(src, 'a'), 'const a = 1;');
  assert.equal(extract(src, 'zz'), ''); assert.equal(extract(null, 'f'), '');
  assert.equal(coreOf(src, { to: 'c.mjs', from: 's.mjs', names: ['f', 'zz'] }, 'o'), '');
});
test('the rungs the device ladder was measured on are konomi-mesh\'s own', () => {
  const r = JSON.parse(readFileSync('vendor/konomi-mesh/rungs.json', 'utf8'));
  assert.deepEqual(r.order, ['laptop', 'phone', 'node']); assert.equal(r.rungs.phone.i8, true); assert.equal(r.rungs.laptop.i8, false);
  const rec = JSON.parse(readFileSync('vendor/konomi-mesh/SOURCE.json', 'utf8'));
  assert.equal(sha(readFileSync('vendor/konomi-mesh/rungs.json')), rec.rungs.sha256);
});
