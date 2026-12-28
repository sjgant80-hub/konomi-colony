import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RUNGS, FULL, SMALL, rungOf } from '../kernel/ladder.mjs';
import { LEVELS } from '../kernel/expand.mjs';
import { okK } from '../kernel/mushroom.mjs';

test('the rungs are konomi-mesh\'s own, in its order', () => {
  const mesh = JSON.parse(readFileSync('vendor/konomi-mesh/rungs.json', 'utf8'));
  assert.deepEqual([...RUNGS], mesh.order); assert.deepEqual(Object.keys(mesh.rungs), [...RUNGS]);
  assert.deepEqual({ ...FULL }, { W: 320, H: 180 }); assert.deepEqual({ ...SMALL }, { W: 192, H: 108 });
});
test('a desktop with WebGPU gets the whole dial when it can bind 64 MB, one level less when it cannot', () => {
  assert.deepEqual(rungOf({ webgpu: true, touch: false, cores: 12, storageMB: 128 }), { rung: 'laptop', backend: 'gpu', maxLevel: 4, K: 512, W: 320, H: 180 });
  assert.equal(rungOf({ webgpu: true, cores: 12, storageMB: 64 }).maxLevel, 4);                 // exactly 64 MB is enough
  assert.equal(rungOf({ webgpu: true, cores: 12, storageMB: 63.9 }).maxLevel, 3);
  assert.equal(rungOf({ webgpu: true, cores: 12 }).maxLevel, 3); assert.equal(rungOf({ webgpu: true, storageMB: '128' }).maxLevel, 3);
  assert.equal(rungOf({ webgpu: true, storageMB: 128 }).rung, 'laptop');                        // the cores do not matter when the GPU does the work
});
test('a touch device with WebGPU is the phone rung: 512 brains at most, the smaller tank', () => {
  assert.deepEqual(rungOf({ webgpu: true, touch: true, cores: 8, storageMB: 256 }), { rung: 'phone', backend: 'gpu', maxLevel: 3, K: 512, W: 192, H: 108 });
  for (const notTouch of [false, 1, 'true', null, undefined]) assert.equal(rungOf({ webgpu: true, touch: notTouch, storageMB: 256 }).rung, 'laptop');
});
test('no WebGPU is the node rung: the kernel on the CPU, 64 brains, 64 Kenyon cells unless there are eight cores', () => {
  assert.deepEqual(rungOf({ webgpu: false, cores: 4, storageMB: 256 }), { rung: 'node', backend: 'cpu', maxLevel: 2, K: 64, W: 192, H: 108 });
  assert.equal(rungOf({ webgpu: false, cores: 8 }).K, 512); assert.equal(rungOf({ webgpu: false, cores: 7 }).K, 64); assert.equal(rungOf({ cores: 16 }).K, 512);
  assert.equal(rungOf({ webgpu: false, cores: 7.5 }).K, 64); assert.equal(rungOf({ webgpu: false, cores: '16' }).K, 64);
  for (const notTrue of [1, 'true', null, undefined, {}]) assert.equal(rungOf({ webgpu: notTrue, touch: true, cores: 16, storageMB: 256 }).rung, 'node');
  for (const nothing of [null, undefined, 7, 'caps', [], {}]) assert.deepEqual(rungOf(nothing), { rung: 'node', backend: 'cpu', maxLevel: 2, K: 64, W: 192, H: 108 });
});
test('every rung names a level the dial has and a layer that is a cube of cubes', () => {
  for (const caps of [{ webgpu: true, storageMB: 128 }, { webgpu: true, storageMB: 1 }, { webgpu: true, touch: true }, { cores: 2 }, { cores: 32 }]) {
    const r = rungOf(caps); assert.ok(r.maxLevel >= 0 && r.maxLevel < LEVELS.length); assert.ok(okK(r.K)); assert.ok(RUNGS.includes(r.rung));
  }
});
