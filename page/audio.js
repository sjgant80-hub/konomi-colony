// audio.js — THE COLONY, HEARD. No recording and no music: every tone is driven by a number the simulation holds.
//   a low drone        its brightness is the share of Kenyon cells firing
//   a ping             one for each grain brought home; its pitch is how straight the foragers are coming home
//   a click            one for each grain found
//   a thud             one for each ant that lost a fight
//   noise              as loud as it is raining
// Nothing plays until the player has pressed a key (browsers require it, and so does good manners).
function makeAudio() {
  let ctx = null, on = true, drone = null, lowpass = null, rainGain = null, master = null;
  const start = () => {
    if (ctx || !on) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 220; lowpass.Q.value = 0.8;
    drone = ctx.createGain(); drone.gain.value = 0.085; lowpass.connect(drone); drone.connect(master);
    for (const [f, type] of [[55, 'sawtooth'], [55.4, 'sawtooth'], [82.4, 'triangle']]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lowpass); o.start(); }
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let s = 22222; for (let i = 0; i < len; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s / 2147483648 - 1; }
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 2400; band.Q.value = 0.5;
    rainGain = ctx.createGain(); rainGain.gain.value = 0; noise.connect(band); band.connect(rainGain); rainGain.connect(master); noise.start();
  };
  const tone = (freq, dur, vol, type) => {
    if (!ctx || !on) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type || 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  };
  const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];                       // a minor pentatonic, two octaves
  let voices = 0;
  return {
    start,
    get on() { return on; },
    toggle() { on = !on; if (!on && ctx) { ctx.close(); ctx = null; } else start(); return on; },
    // update(n): the numbers of the last stretch of frames → sound
    update(n) {
      if (!ctx || !on) return;
      const t = ctx.currentTime;
      lowpass.frequency.setTargetAtTime(160 + 5200 * Math.min(0.12, n.sparse || 0), t, 0.4);
      rainGain.gain.setTargetAtTime(0.16 * (n.rain || 0), t, 0.3);
      voices = 0;
      const ping = Math.min(4, n.delivered || 0), step = SCALE[Math.min(SCALE.length - 1, Math.floor((n.straight || 0) * SCALE.length))];
      for (let i = 0; i < ping; i++) setTimeout(() => tone(440 * Math.pow(2, (step + (i % 2) * 7) / 12), 0.5, 0.11, 'sine'), i * 70);
      for (let i = 0; i < Math.min(3, n.pickups || 0); i++) setTimeout(() => tone(1760, 0.05, 0.05, 'triangle'), i * 40);
      if ((n.knocked || 0) > 0) tone(70, 0.3, 0.2, 'sine');
    },
    chime(freqs) { freqs.forEach((f, i) => setTimeout(() => tone(f, 0.9, 0.12, 'triangle'), i * 140)); },
  };
}
