import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrap, limit, tip, cell, script, deposit, stride, drag, free } from '../kernel/body.mjs';
import { MODEL } from '../kernel/params.mjs';

test('wrap: a heading stays inside (-pi, pi]', () => {
  assert.equal(wrap(0.3), 0.3); assert.equal(wrap(-3), -3);
  assert.equal(wrap(Math.PI), Math.PI); assert.equal(wrap(-Math.PI), -Math.PI);             // the ends themselves are left alone
  assert.ok(Math.abs(wrap(Math.PI + 0.1) - (-Math.PI + 0.1)) < 1e-12);
  assert.ok(Math.abs(wrap(-Math.PI - 0.1) - (Math.PI - 0.1)) < 1e-12);
  assert.ok(wrap(Math.PI + 1e-9) < 0); assert.ok(wrap(-Math.PI - 1e-9) > 0);
});
test('limit: the body turns no more than OMEGA_MAX either way', () => {
  assert.equal(limit(0.03), 0.03); assert.equal(limit(-0.03), -0.03);
  assert.equal(limit(5), MODEL.OMEGA_MAX); assert.equal(limit(-5), -MODEL.OMEGA_MAX);
  assert.equal(limit(MODEL.OMEGA_MAX), MODEL.OMEGA_MAX); assert.equal(MODEL.OMEGA_MAX, 0.1);
});
test('tip: each antenna reaches ANT_A cells out, ANT_ALPHA to its side, and never leaves the grid', () => {
  const W = 40, H = 30;
  assert.equal(tip(10.5, 10.5, 0, 1, W, H), Math.floor(10.5 + 2 * Math.sin(0.6)) * W + Math.floor(10.5 + 2 * Math.cos(0.6)));
  assert.equal(tip(10.5, 10.5, 0, -1, W, H), Math.floor(10.5 - 2 * Math.sin(0.6)) * W + Math.floor(10.5 + 2 * Math.cos(0.6)));
  assert.notEqual(tip(10.5, 10.5, 0, 1, W, H), tip(10.5, 10.5, 0, -1, W, H));
  assert.equal(tip(10.5, 10.5, Math.PI / 2, 1, W, H), Math.floor(10.5 + 2 * Math.sin(Math.PI / 2 + 0.6)) * W + Math.floor(10.5 + 2 * Math.cos(Math.PI / 2 + 0.6)));
  assert.equal(tip(0.2, 0.2, Math.PI, 1, W, H), 0);                                         // off the left and top edge: held at the corner
  assert.equal(tip(39.8, 29.8, 0.6, -1, W, H), 29 * W + 39);                                // off the right edge, and
  assert.equal(tip(39.8, 29.8, Math.PI / 2, -1, W, H), 29 * W + 39);                        // off the bottom
  assert.equal(MODEL.ANT_A, 2); assert.equal(MODEL.ANT_ALPHA, 0.6);
});
test('cell: the cell a point is in', () => {
  assert.equal(cell(3.9, 2.1, 10), 23); assert.equal(cell(0, 0, 10), 0); assert.equal(cell(9.999, 4.999, 10), 49);
});
test('script, the ordinary rule: turn toward the antenna that smells more, by the difference over the sum', () => {
  assert.ok(Math.abs(script(3, 1, 0) - MODEL.SCR_G * 0.5) < 1e-12);
  assert.ok(Math.abs(script(1, 3, 0) + MODEL.SCR_G * 0.5) < 1e-12);
  assert.equal(script(2, 2, 0), 0);
  assert.ok(Math.abs(script(3, 1, 0.4) - (MODEL.SCR_G * 0.5 + MODEL.SCR_WANDER * 0.4)) < 1e-12);
  assert.ok(Math.abs(script(300, 100, 0) - script(3, 1, 0)) < 1e-12);                       // only the ratio matters
});
test('script: when neither antenna smells enough it only wanders', () => {
  assert.ok(Math.abs(script(0, 0, 0.4) - MODEL.SCR_WANDER * 0.4) < 1e-12);
  assert.equal(script(MODEL.SCR_EPS, 0, 0), 0);                                             // exactly at the floor: not enough
  assert.ok(Math.abs(script(MODEL.SCR_EPS * 1.01, 0, 0) - MODEL.SCR_G) < 1e-12);            // a hair over it: all on one side
  assert.ok(Math.abs(script(MODEL.SCR_EPS / 2, MODEL.SCR_EPS / 2, -1) + MODEL.SCR_WANDER) < 1e-12);
});
test('deposit: less the longer since the last stop, in whole 1024ths', () => {
  assert.equal(deposit(0, 1), 1);
  assert.equal(deposit(MODEL.DEP_TAU, 1), 0.5);
  assert.equal(deposit(0, 1.2), Math.round(1024 * 1.2) / 1024);
  for (const [age, trait] of [[1, 1], [37, 0.83], [399, 1.17], [5000, 1], [123456, 0.9]]) {
    const d = deposit(age, trait);
    assert.equal(d * 1024, Math.round(d * 1024));
    assert.ok(Math.abs(d - trait / (1 + age / MODEL.DEP_TAU)) <= 0.5 / 1024 + 1e-12);
    assert.equal(Math.fround(d), d);                                                        // and exact in f32
  }
  assert.ok(deposit(0, 1) > deposit(100, 1));
});
test('stride: walking speed, less what hunger and standing water take', () => {
  assert.equal(stride(1, 0, 0), MODEL.V0);
  assert.ok(Math.abs(stride(1.1, 0, 0) - MODEL.V0 * 1.1) < 1e-12);
  assert.ok(Math.abs(stride(1, 0.3, 0) - MODEL.V0 * 0.7) < 1e-12);
  assert.ok(Math.abs(stride(1, 0, 0.5) - MODEL.V0 * 0.65) < 1e-12);
  assert.ok(Math.abs(stride(1, 0, 1) - MODEL.V0 * 0.3) < 1e-12);
  assert.ok(Math.abs(stride(1, 0, 9) - MODEL.V0 * 0.3) < 1e-12);                            // a cell is no more than full
  assert.ok(Math.abs(stride(1.1, 0.3, 0.5) - MODEL.V0 * 1.1 * 0.7 * 0.65) < 1e-12);
});
test('drag: packed soil takes DRAG of a step', () => {
  assert.equal(drag(0.5, 0), 0.5);
  assert.ok(Math.abs(drag(0.5, 1) - 0.5 * (1 - MODEL.DRAG)) < 1e-12);
  assert.ok(Math.abs(drag(0.5, 0.25) - 0.5 * (1 - MODEL.DRAG * 0.25)) < 1e-12);
  assert.ok(Math.abs(drag(0.5, 3) - drag(0.5, 1)) < 1e-12);
});
test('free: stopped by rock the ant turns as fast as it can, one way', () => {
  assert.equal(free(0.4), MODEL.OMEGA_MAX); assert.equal(free(-0.4), -MODEL.OMEGA_MAX);
  assert.equal(free(1e-9), MODEL.OMEGA_MAX); assert.equal(free(0), -MODEL.OMEGA_MAX);        // a draw of exactly zero goes the other way
});
