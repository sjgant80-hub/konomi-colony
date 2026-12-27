// brain.mjs — ONE ANT, ONE FRAME OF THOUGHT. The whole circuit in the order it runs:
//   smell      each antenna's odours → glomeruli → Kenyon cells → the learned value of what that antenna smells
//   coordinate is the left-or-right verdict surer than this ant's own recent verdicts? if not, search
//   compass    the ring attractor takes the copy of the last turn, and the sky by day
//   remember   the home vector takes the distance just walked
//   steer      by the home vector when carrying (or when a fruitless bout is over), by the feeder vector when there is
//              one, never by both; plus the difference in learned value between the antennae; plus the search noise
//   learn      the trace fades and grows; dopamine depresses the traced synapses; a promise that brought nothing is punished
// It is handed what the body sensed and nothing else: no position, no heading. `heading` below is what the SKY shows the
// compass, not something the brain is told.
import { MODEL } from './params.mjs';
import { ringStep, skyInput, N as WEDGES } from './ring.mjs';
import { accumulate, steer, gap } from './homevec.mjs';
import { glomeruli, kenyon, readout, LINES } from './mushroom.mjs';
import { trace, learn, recover } from './learn.mjs';
import { decide } from './gate.mjs';

export const O = Object.freeze({ TURN: 0, ROUTE: 1, FIRED: 2, CELLS: 3, VP: 4, VM: 5, AT_END: 6, SIZE: 8 });
const STATE = ['e', 'h', 'goal', 'co', 'el', 'w', 'ap', 'am'];           // the eight buffers that are one ant's own
const gP = new Float32Array(LINES), gM = new Float32Array(LINES), ring2 = new Float32Array(WEDGES), sky = new Float32Array(WEDGES);

/** think(out, v, wire, flags, s) → fills out (see O) with what the circuit decided and counted this frame.
 *  v     this ant's own state: e (ring), h (home vector), goal (feeder vector), co (coordinator), el (trace), w (weights), ap, am (Kenyon rates)
 *  wire  the colony's wiring: { claws, ringW, K }
 *  flags which parts are intact: { noMB, noCX, fixedNoise, plastic }
 *  s     what the body sensed and did: oP, oM (five odours per antenna), laden (true or false), day (daylight 0..1),
 *        heading (shown to the sky compass only), turned and walked (last frame), reward and punish (dopamine doses),
 *        hasGoal (true when a feeder vector is held), age (frames since the last stop), wander (the colony's trait),
 *        n1..n4 (this frame's dice), rest (true on a frame the synapses drift back toward rest)
 *  Returns the turn asked for, before reflexes and the body's limit; 0, with nothing written, when what it is handed is
 *  not shaped as above. */
export function think(out, v, wire, flags, s) {
  if (!(out instanceof Float32Array)) return 0;
  for (const part of [v, wire, flags, s]) if (!(part instanceof Object)) return 0;
  for (const name of STATE) if (!(v[name] instanceof Float32Array)) return 0;
  const K = wire.K;
  let vP = 0, vM = 0, fired = 0, cells = 0;
  if (!flags.noMB) {
    // an antenna that smells nothing drives no Kenyon cell: its layer is silent and is not computed
    if (glomeruli(gP, s.oP, s.laden) > 0) { fired += kenyon(v.ap, gP, wire.claws, K); cells += K; vP = readout(v.ap, v.w, K); } else v.ap.fill(0);
    if (glomeruli(gM, s.oM, s.laden) > 0) { fired += kenyon(v.am, gM, wire.claws, K); cells += K; vM = readout(v.am, v.w, K); } else v.am.fill(0);
  }
  const route = decide(v.co, vM, vP);
  skyInput(sky, s.heading + MODEL.SKY_NOISE * s.n2, s.day);
  let total = ringStep(v.e, ring2, wire.ringW, s.turned * (1 + MODEL.EFF_NOISE * s.n1) + MODEL.EFF_ADD * s.n4, sky);
  v.e.set(ring2);
  if (flags.noCX) { v.e.fill(0); total = 0; }
  accumulate(v.h, v.e, total, s.walked);
  let vector = 0, atEnd = 0;
  if (s.laden) vector = steer(v.e, v.h, null);
  else if (s.hasGoal) {
    vector = steer(v.e, v.h, v.goal);
    if (gap(v.h, v.goal) < MODEL.GAP_EPS) atEnd = 1;
  } else if (s.age > MODEL.BOUT) vector = steer(v.e, v.h, null);
  let search = MODEL.NOISE_LO;
  if (route === 1) search = MODEL.NOISE_HI;
  if (flags.fixedNoise) search = 0.5 * (MODEL.NOISE_LO + MODEL.NOISE_HI);
  const turn = vector + MODEL.G_MB * (vP - vM) + search * s.wander * s.n3;
  if (flags.plastic) {
    trace(v.el, v.ap, v.am, K);
    let broken = 0;                                                       // a promise of food that brought none
    if (s.reward === 0) broken = MODEL.OMIT * Math.max(0, 0.5 * (vP + vM));
    learn(v.w, v.el, K, s.reward, s.punish + broken);
    if (s.rest) recover(v.w, K);
  }
  out[O.TURN] = turn; out[O.ROUTE] = route; out[O.FIRED] = fired; out[O.CELLS] = cells; out[O.VP] = vP; out[O.VM] = vM; out[O.AT_END] = atEnd;
  return turn;
}
