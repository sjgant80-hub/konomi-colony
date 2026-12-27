import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { SEALED_FILES, imports, sealDigest } from '../scripts/seal.mjs';

test('the seal lists the sealed run, everything it imports, and the predictions: nothing more, nothing less', () => {
  const files = SEALED_FILES();
  for (const must of ['src/run.mjs', 'src/assays.mjs', 'kernel/colony.mjs', 'kernel/brain.mjs', 'kernel/world.mjs', 'kernel/verdict.mjs', 'kernel/params.mjs', 'kernel/ring.mjs', 'kernel/homevec.mjs', 'kernel/mushroom.mjs', 'kernel/learn.mjs', 'kernel/gate.mjs', 'kernel/dice.mjs', 'kernel/body.mjs', 'kernel/genome.mjs', 'kernel/measure.mjs', 'vendor/world-engine/dice-core.mjs', 'vendor/femto-cube/coordinator-core.mjs', 'vendor/house-standard/sha256.mjs', 'CLAIMS.md']) assert.ok(files.includes(must), must);
  assert.equal(files.length, 20);
  assert.ok(!files.includes('scripts/seal.mjs'));
  for (const f of files) assert.ok(existsSync(f), f);
  assert.ok(imports('kernel/dice.mjs').has('vendor/world-engine/dice-core.mjs'));
  assert.equal(imports('no/such/file.mjs').size, 0);
});
test('SEAL.json holds: every sealed file on disk hashes to its line', () => {
  const seal = JSON.parse(readFileSync('SEAL.json', 'utf8'));
  assert.deepEqual(Object.keys(seal.files).sort(), SEALED_FILES().sort());
  for (const [f, h] of Object.entries(seal.files)) assert.equal(createHash('sha256').update(readFileSync(f)).digest('hex'), h, f);
  const d = sealDigest({ check: true });
  assert.equal(d.ok, true, d.why); assert.match(d.digest, /^[0-9a-f]{64}$/);
});
test('a sealed record was made under this seal, or has not been made yet', () => {
  if (!existsSync('data/run.json')) return;
  const rec = JSON.parse(readFileSync('data/run.json', 'utf8'));
  assert.equal(rec.seal, sealDigest().digest);
  assert.equal(rec.runs, rec.expected); assert.deepEqual(rec.missing, []);
});
