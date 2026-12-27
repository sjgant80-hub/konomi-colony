// params.mjs — every number the colony runs on, in two kinds that are never mixed.
//   ANATOMY  measured, with its paper: data/science.json carries the citation for each key here, and
//            test/params.test.mjs fails if a key below has no citation there.
//   MODEL    chosen for this build and frozen by SEAL.json before the sealed run. A model number is not a measurement.
// Units: one cell is 2 mm, one frame is 0.1 s of ant time, one body length (BL) is 2 cells.
export const ANATOMY = Object.freeze({
  WEDGES: 16,                 // wedges of the ellipsoid body (fly)
  PB_GLOMERULI: 18,           // glomeruli of the protocerebral bridge (fly); recorded, the model ring has one unit per wedge
  CLAWS: 7,                   // dendritic claws per Kenyon cell, mean of 200 cells (fly)
  GLOM_PER_ODOUR: 6,          // glomeruli one pheromone activates, at most (clonal raider ant)
  KC_SPARSE_LO: 0.05,         // share of Kenyon cells that answer an odour: low end (fly, locust)
  KC_SPARSE_HI: 0.10,         // the same: high end
  TRAIL_HALF_LIFE_S: 540,     // trail pheromone on plastic (Pharaoh's ant): 9 minutes
  TRAIL_HALF_LIFE_PAPER_S: 180, // the same trail on paper: 3 minutes
});

export const MODEL = Object.freeze({
  CELL_MM: 2, FRAME_S: 0.1, BL: 2,
  // body
  V0: 0.5,                    // cells walked per frame in open air
  OMEGA_MAX: 0.1,             // radians turned per frame, at most
  ANT_A: 2.0, ANT_ALPHA: 0.6, // antenna reach (cells) and half-angle (radians)
  G_TOUCH: 0.12,              // reflex: steer away from the antenna that feels more soil
  DIG: 0.2,                   // soil an ant takes from the cell ahead per frame
  DRAG: 0.8,                  // share of walking speed lost in packed soil
  DEP: 1.0, DEP_TAU: 400,     // marker laid per frame, and the frames over which an ant lays less since its last stop
  DEP_UNIT: 1024,             // marker is laid in whole 1024ths, so a sum of deposits is the same number on any machine
  BOUT: 1200,                 // frames an ant with nothing to show for it searches before it turns for home
  // ring attractor (central complex)
  RING_R: 3, RING_S: 1.6, RING_C: 0.35, RING_GI: 0.12, RING_B: 0.2, RING_TAU: 0.75,
  PEN_W: 0.27,                // weight of each P-EN projection, one wedge over
  PEN_G: 6.7373,              // P-EN gain per radian of turn: calibrated so the bump turns exactly as far as the ant (scripts/calibrate.mjs)
  SKY_G: 0.06,                // weight of the sky compass on the ring in full daylight
  SKY_NOISE: 0.3,             // spread of the sky compass reading (radians, triangular)
  EFF_NOISE: 0.25,            // spread of the copy of each turn the ring receives (share of the turn, triangular)
  EFF_ADD: 0.02,              // and the spread of what is added to it whether the ant turned or not (radians, triangular)
  // home vector
  KAPPA: 0.0007,              // what one cell walked adds to a memory column whose wedge is silent
  PFL_SHIFT: 4,               // wedges each steering population reads the bump from (a quarter turn)
  PFL_GH: 10, PFL_THR: 0.3, PFL_GS: 0.6,
  GAP_EPS: 0.00390625, GIVE_FRAMES: 200, // the feeder vector is given up after this many frames at its end with nothing found
  // mushroom body
  LINES: 32,                  // inputs to one calyx: 5 odours x 6 glomeruli + laden + unladen
  STATE_SLOTS: 3,             // how many of the 36 claw slots each state line fills
  STATE_GAIN: 1.0,            // how much one claw on the active state line multiplies a Kenyon cell's odour drive
  ODOUR_K0: 0.02, ODOUR_KSTEP: 3.2, // the faintest glomerulus half-fires at K0; each next one needs KSTEP times more
  ODOUR_MIN: 0.00390625,      // below this an antenna smells nothing (2^-8: exact in f32)
  APL_LOCAL: 1.0,             // share of its block's mean drive a Kenyon cell is held back by
  APL_G: 28,                  // gain of the feedback inhibition that sets the firing threshold: SET so the share that fires lands in the measured band
  APL_ITERS: 6,
  KC_EXPECT: 0.07,            // the share of cells the readout divides by
  W0: 0.5, W_MIN: 0.02,       // resting weight of a Kenyon-cell output synapse, and its floor
  W_JITTER: 0.1,              // spread of the starting weights the genome sets (share of W0)
  ETA: 0.06, EL_DECAY: 0.985, DEPRESS_MAX: 0.8, // one frame of dopamine takes at most this share of a synapse
  OMIT: 0.003,                 // an odour that promised food and brought none: this share of the promise arrives as punishment
  RECOVER: 0.001, RECOVER_EVERY: 8, // a synapse drifts back to rest once every 8 frames
  G_MB: 30,                   // radians of turn per unit of left-right difference in learned value (the body caps the turn)
  // coordinator
  CO_TEMP: 0.05, CO_K: 0.5, CO_W: 200, CO_PRIOR_MEAN: 0.9, CO_PRIOR_SD: 0.1, CO_PRIOR_N: 20,
  NOISE_LO: 0.035, NOISE_HI: 0.09, // radians of random turn per frame: when the odour verdict is sure, and when it is not
  // chemistry (per frame)
  TRAIL_D: 0.03, HOME_D: 0.03, FOOD_D: 0.2, NEST_D: 0.2,
  FOOD_DECAY: 0.002, NEST_DECAY: 0.0008, SOIL_PERM: 0.35,
  FOOD_SRC: 0.05, NEST_SRC: 0.2,
  // rewards (the player can change these)
  R_PICKUP: 1, R_DELIVER: 1, R_PUNISH: 1,
  // scripted control: the ordinary rule
  SCR_G: 0.1, SCR_WANDER: 0.05, SCR_EPS: 0.002,
});

/** decayPerFrame(halfLifeSeconds) → the share of a marker lost in one frame, from its measured half-life. 0 for anything that is not a positive time. */
export function decayPerFrame(halfLifeS) {
  if (typeof halfLifeS !== 'number' || !(halfLifeS > 0) || !Number.isFinite(halfLifeS)) return 0;
  return 1 - Math.pow(0.5, MODEL.FRAME_S / halfLifeS);
}
