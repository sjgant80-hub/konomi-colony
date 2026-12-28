// ladder.mjs — THE DEVICE LADDER. The same colony, one rung smaller each time, so that it runs on what the player has.
// The rungs are konomi-mesh's (laptop, phone, node: vendor/konomi-mesh/rungs.json); what each rung means for a colony
// is decided here, from four facts about the machine and nothing else.
//   laptop  WebGPU on a desktop: the whole dial, up to 4,096 brains of 512 Kenyon cells, the full tank
//   phone   WebGPU on a touch device: up to 512 brains, the smaller tank
//   node    no WebGPU: the gated kernel itself runs the colony on the CPU, up to 64 brains; 64 Kenyon cells unless the
//           machine has eight cores to spare
export const RUNGS = Object.freeze(['laptop', 'phone', 'node']);
export const FULL = Object.freeze({ W: 320, H: 180 }), SMALL = Object.freeze({ W: 192, H: 108 });

/** rungOf(caps) → { rung, backend, maxLevel, K, W, H }. caps: { webgpu (true when a WebGPU device was made), touch (true
 *  on a touch-first device), cores (logical processors), storageMB (the largest storage buffer the device binds) }.
 *  Anything missing counts against the machine: no WebGPU, one core, no storage. */
export function rungOf(caps) {
  const c = caps instanceof Object ? caps : {};
  const cores = Number.isInteger(c.cores) ? c.cores : 1, storage = typeof c.storageMB === 'number' ? c.storageMB : 0;
  if (c.webgpu !== true) {
    let K = 64;
    if (cores >= 8) K = 512;
    return { rung: 'node', backend: 'cpu', maxLevel: 2, K, W: SMALL.W, H: SMALL.H };
  }
  if (c.touch === true) return { rung: 'phone', backend: 'gpu', maxLevel: 3, K: 512, W: SMALL.W, H: SMALL.H };
  let maxLevel = 3;                                   // 4,096 brains need 42 MB in one buffer
  if (storage >= 64) maxLevel = 4;
  return { rung: 'laptop', backend: 'gpu', maxLevel, K: 512, W: FULL.W, H: FULL.H };
}
