import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAGIC, VERSION, pack, unpack } from '../kernel/save.mjs';

const sample = () => ({ w: new Float32Array([1.5, -2.25, 3e-9, 0]), claim: new Int32Array([-7, 0x7fffffff, 0]), rock: new Uint8Array([1, 0, 255, 7, 9]) });

test('pack then unpack is the same header and the same numbers, bit for bit', () => {
  const header = { name: 'colony', frame: 1234, nest: [{ x: 96, y: 60, r: 5 }, null], text: 'ünï "quoted"' }, blocks = sample();
  const bytes = pack(header, blocks), back = unpack(bytes);
  assert.deepEqual(back.header, header);
  assert.deepEqual(Object.keys(back.blocks), ['w', 'claim', 'rock']);
  assert.ok(back.blocks.w instanceof Float32Array && back.blocks.claim instanceof Int32Array && back.blocks.rock instanceof Uint8Array);
  for (const k of Object.keys(blocks)) assert.deepEqual([...back.blocks[k]], [...blocks[k]]);
  assert.deepEqual([...pack(header, blocks)], [...bytes]);                    // the same colony is the same file
  back.blocks.w[0] = 99; assert.equal(blocks.w[0], 1.5);                      // what comes back is a copy
});
test('the file starts with KCOL and the version, and every block starts on a four-byte boundary', () => {
  const bytes = pack(1, { a: new Uint8Array([1, 2, 3]), b: new Float32Array([4]) });
  assert.deepEqual([...bytes.subarray(0, 4)], [0x4b, 0x43, 0x4f, 0x4c]); assert.deepEqual(MAGIC, [0x4b, 0x43, 0x4f, 0x4c]);
  assert.equal(new DataView(bytes.buffer).getUint32(4, true), VERSION); assert.equal(VERSION, 1);
  assert.equal(bytes.length % 4, 0);
  const u = unpack(bytes); assert.deepEqual([...u.blocks.a], [1, 2, 3]); assert.deepEqual([...u.blocks.b], [4]);
});
test('a view into a bigger buffer packs only the view', () => {
  const big = new Float32Array([9, 9, 1, 2, 3, 9]), view = big.subarray(2, 5);
  assert.deepEqual([...unpack(pack(null, { v: view })).blocks.v], [1, 2, 3]);
  const shifted = new Uint8Array(pack({ k: 1 }, { v: view }).length + 3); shifted.set(pack({ k: 1 }, { v: view }), 3);
  assert.deepEqual([...unpack(shifted.subarray(3)).blocks.v], [1, 2, 3]);     // and a file that is itself a view unpacks
});
test('no blocks, an empty block and an undefined header all round-trip', () => {
  assert.deepEqual(unpack(pack({ a: 1 }, {})), { header: { a: 1 }, blocks: {} });
  assert.deepEqual(unpack(pack({ a: 1 })).blocks, {});
  assert.equal(unpack(pack(undefined, {})).header, null);
  assert.equal(unpack(pack(null, { e: new Float32Array(0) })).blocks.e.length, 0);
  for (const notBlocks of [null, 7, 'x']) assert.deepEqual(unpack(pack(1, notBlocks)).blocks, {});
});
test('pack refuses a block that is not numbers and a header that cannot be written', () => {
  for (const bad of [{ a: [1, 2] }, { a: new Float64Array(2) }, { a: 'x' }, { a: null }, { a: new Uint16Array(2) }]) assert.equal(pack(1, bad), null);
  const loop = {}; loop.self = loop;
  assert.equal(pack(loop, {}), null); assert.equal(pack(10n, {}), null);
  assert.equal(unpack(pack(() => 1, {})).header, null);                       // a header JSON has no way to write is read back as none
});
test('unpack: anything that is not a save is null, and nothing throws', () => {
  const good = pack({ a: 1 }, sample());
  for (const bad of [null, undefined, 'KCOL', [...good], new Uint8Array(0), new Uint8Array(11), good.subarray(0, 11), new Float32Array(8)]) assert.equal(unpack(bad), null);
  assert.notEqual(unpack(good.slice(0)), null);
  for (let i = 0; i < 4; i++) { const b = good.slice(0); b[i] ^= 1; assert.equal(unpack(b), null); }      // each byte of the magic
  const v = good.slice(0); v[4] = 2; assert.equal(unpack(v), null);                                        // another version
  const n = good.slice(0); new DataView(n.buffer).setUint32(8, good.length, true); assert.equal(unpack(n), null);   // a header longer than the file
  let fits = 0;                                                                // a header that ends exactly at the end of the file
  for (let len = 1; len <= 4; len++) { const f = pack('h'.repeat(len), {}), n = new DataView(f.buffer).getUint32(8, true); if (12 + n === f.length) fits++; assert.equal(unpack(f).header, 'h'.repeat(len)); }
  assert.equal(fits, 1);
  const twelve = new Uint8Array(12); twelve.set(MAGIC); new DataView(twelve.buffer).setUint32(4, 1, true); assert.equal(unpack(twelve), null);   // a header of no bytes is not JSON
  for (let cut = 13; cut < good.length; cut += 7) assert.equal(unpack(good.subarray(0, cut)), null);       // every truncation
});
test('unpack: an index that lies about its blocks is refused', () => {
  const lie = (edit) => { const enc = new TextEncoder(), meta = { v: 1, header: null, index: [{ name: 'a', kind: 'f32', at: 0, bytes: 8, length: 2 }] }; edit(meta);
    const head = enc.encode(JSON.stringify(meta)), pad = Math.ceil((12 + head.length) / 4) * 4, out = new Uint8Array(pad + 8); out.set(MAGIC); const dv = new DataView(out.buffer); dv.setUint32(4, 1, true); dv.setUint32(8, head.length, true); out.set(head, 12); return out; };
  assert.equal(unpack(lie(() => {})).blocks.a.length, 2);
  for (const edit of [(m) => { m.index[0].kind = 'f64'; }, (m) => { m.index[0].at = -4; }, (m) => { m.index[0].at = 4; }, (m) => { m.index[0].bytes = 12; }, (m) => { m.index[0].length = 3; }, (m) => { m.index[0].bytes = -8; m.index[0].length = -2; }, (m) => { m.index[0].name = 7; }, (m) => { m.index[0].at = 0.5; }, (m) => { m.index[0].bytes = 8.5; }, (m) => { m.index[0].length = 2.5; }, (m) => { m.index[0] = null; }, (m) => { m.index = 'x'; }, (m) => { delete m.index; }, (m) => { m.index[0].at = '0'; }, (m) => { m.index[0].length = '2'; }, (m) => { m.index[0].bytes = '8'; }, (m) => { m.index[0].bytes = 4; m.index[0].length = 1; m.index[0].at = 6; }]) assert.equal(unpack(lie(edit)), null);
  assert.equal(unpack(lie((m) => { m.index[0].bytes = 4; m.index[0].length = 1; m.index[0].at = 4; })).blocks.a.length, 1);   // a block that ends exactly at the end of the file is honest
  const notObject = (json) => { const head = new TextEncoder().encode(json), out = new Uint8Array(Math.ceil((12 + head.length) / 4) * 4); out.set(MAGIC); const dv = new DataView(out.buffer); dv.setUint32(4, 1, true); dv.setUint32(8, head.length, true); out.set(head, 12); return out; };
  for (const json of ['null', '7', '"x"', '[1]', '{bad json']) assert.equal(unpack(notObject(json)), null);
  assert.equal(unpack(lie((m) => { m.index[0].at = 0; m.index[0].bytes = 0; m.index[0].length = 0; })).blocks.a.length, 0);   // an empty block at the very start is honest
});
