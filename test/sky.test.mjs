import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, LIGHT, RAMP, STORM, SUBSTRATES, daylight, rain, trailDecay } from '../kernel/sky.mjs';
import { ANATOMY, MODEL, decayPerFrame } from '../kernel/params.mjs';
import { uni } from '../kernel/dice.mjs';

test('daylight: a ramp at dawn, full day, a ramp at dusk, then night, every day the same', () => {
  assert.equal(DAY, 7200); assert.equal(LIGHT, 4320); assert.equal(RAMP, 360);
  assert.equal(daylight(0), 0);
  assert.equal(daylight(RAMP / 2), 0.5);
  assert.equal(daylight(RAMP - 1), 359 / 360);
  assert.equal(daylight(RAMP), 1);
  assert.equal(daylight(2000), 1);
  assert.equal(daylight(LIGHT - RAMP), 1);
  assert.equal(daylight(LIGHT - RAMP + 1), 359 / 360);
  assert.equal(daylight(LIGHT - RAMP / 2), 0.5);
  assert.equal(daylight(LIGHT - 1), 1 / 360);
  assert.equal(daylight(LIGHT), 0);
  assert.equal(daylight(6000), 0); assert.equal(daylight(DAY - 1), 0);
  for (const f of [0, 100, 1000, 3000, 4200, 4319, 4320, 6000]) assert.equal(daylight(f + 3 * DAY), daylight(f));
  for (const bad of [-5, 1.5, NaN, '10', null, undefined, Infinity]) assert.equal(daylight(bad), 0);
});
test('rain: half the days have one storm, STORM frames long, ramping in and out, at the hour the seed picks', () => {
  let stormy = 0;
  for (let day = 0; day < 200; day++) {
    const wet = uni(5, day, 0, 51) < 0.5, start = day * DAY + Math.floor(uni(5, day, 1, 51) * (DAY - STORM));
    let frames = 0, peak = 0;
    for (let t = day * DAY; t < (day + 1) * DAY; t++) { const r = rain(5, t); assert.ok(r >= 0 && r <= 1); if (r > 0) frames++; peak = Math.max(peak, r); }
    if (!wet) { assert.equal(frames, 0); continue; }
    stormy++;
    assert.equal(frames, STORM - 1);                                    // the first frame of a storm is the ramp's zero
    assert.equal(peak, 1);
    assert.equal(rain(5, start), 0); assert.ok(Math.abs(rain(5, start + 30) - 0.5) < 1e-9); assert.equal(rain(5, start + 60), 1);
    assert.equal(rain(5, start + STORM - 60), 1); assert.ok(Math.abs(rain(5, start + STORM - 30) - 0.5) < 1e-9);
    assert.ok(rain(5, start + STORM - 1) > 0); assert.equal(rain(5, start + STORM), 0); assert.equal(rain(5, start - 1), 0);
  }
  assert.ok(stormy > 70 && stormy < 130);
});
test('rain: a different seed is different weather; a bad seed is seed 0; a bad frame is frame 0', () => {
  const days = (seed) => [...Array(40).keys()].map((d) => (uni(seed, d, 0, 51) < 0.5 ? 1 : 0)).join('');
  assert.notEqual(days(5), days(6));
  for (const bad of [NaN, '5', null, undefined, Infinity]) for (const t of [0, 500, 4000, 9000]) assert.equal(rain(bad, t), rain(0, t));
  for (const bad of [-1, 2.5, NaN, 'x']) assert.equal(rain(5, bad), rain(5, 0));
  assert.equal(rain(5.9, 100), rain(5, 100));
});
test('a trail fades at its measured half-life: 9 minutes on plastic, 3 on paper', () => {
  assert.equal(SUBSTRATES.plastic, ANATOMY.TRAIL_HALF_LIFE_S); assert.equal(SUBSTRATES.paper, ANATOMY.TRAIL_HALF_LIFE_PAPER_S);
  assert.equal(SUBSTRATES.plastic, 540); assert.equal(SUBSTRATES.paper, 180);
  const plastic = trailDecay('plastic'), paper = trailDecay('paper');
  assert.ok(Math.abs((1 - plastic) ** (540 / MODEL.FRAME_S) - 0.5) < 1e-9);
  assert.ok(Math.abs((1 - paper) ** (180 / MODEL.FRAME_S) - 0.5) < 1e-9);
  assert.ok(paper > plastic);
  for (const other of ['soil', '', null, undefined, 7, 'PAPER']) assert.equal(trailDecay(other), plastic);
});
test('decayPerFrame: a half-life in seconds to a loss per frame, and zero for anything that is not a positive time', () => {
  assert.ok(Math.abs(decayPerFrame(540) - 1.2835e-4) < 1e-8);
  assert.ok(Math.abs((1 - decayPerFrame(0.1)) - 0.5) < 1e-12);            // a half-life of one frame halves it every frame
  for (const bad of [0, -5, NaN, Infinity, '540', null, undefined, 540n]) assert.equal(decayPerFrame(bad), 0);
  assert.ok(decayPerFrame(1e-9) > 0.999);                                 // any positive time, however short, is a half-life
});
