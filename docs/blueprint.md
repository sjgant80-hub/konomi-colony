# Konomi Colony: the blueprint

**How it is built, organ by organ, and how to re-run every claim.**

Konomi Colony · round 1 · sealed 2026-12-27, digest `55cabc79bde48d26` · live at https://sjgant80-hub.github.io/konomi-colony/ · code at https://github.com/sjgant80-hub/konomi-colony

## The shape

- **Kernels** (`kernel/`): every rule of the simulation and of the game, pure functions, each mutation-gated clean.
- **Harness** (`src/`): builds a tank, runs frames, hands counts to the measuring kernel. Decides nothing.
- **Page** (`page/` → `index.html`): the I/O shell. The kernels are bundled byte for byte, so the gated code is the live code.
- **Records** (`data/`): the sealed run, the gate, the GPU checks, the frame rates, the sourced figures, the walkthrough.

## The kernels

| file | what it is |
| --- | --- |
| `params.mjs` | every number: ANATOMY (measured, cited) and MODEL (chosen, frozen by the seal), never mixed |
| `dice.mjs` | counter-hash dice: the same draw on the CPU and the GPU |
| `ring.mjs` | the compass: 16-wedge ring attractor, shift by turning, sky by day |
| `homevec.mjs` | the way home and the way back to food: 16 memory columns, steering |
| `mushroom.mjs` | smell: glomeruli, 7-claw Kenyon cells on a cube lattice, feedback inhibition, two outputs |
| `learn.mjs` | dopamine-gated depression, eligibility trace, extinction, slow recovery |
| `gate.mjs` | the entropy coordinator (femto-cube's code) |
| `brain.mjs` | one ant, one frame of thought, in order |
| `body.mjs` | antennae, stride, marker, the scripted control's rule |
| `colony.mjs` | one frame of every ant; the ten reflexes; EXPAND and fold |
| `world.mjs` | the tank: soil, rock, grain, water, seven odours; one field pass a frame |
| `genome.mjs` | your bytes → weights, wiring, traits, signature |
| `sky.mjs` | day (7,200 frames, 4,320 light), storms (500 frames), trail half-life by surface |
| `score.mjs` | the game: meals, brood, win and lose, the grain that falls, the player's hand |
| `expand.mjs` | the census: what one brain computes, part by part |
| `measure.mjs`, `verdict.mjs` | what is measured; the controls, the plan and the one rule |
| `save.mjs`, `ladder.mjs` | the colony as one file; which machine runs what |

## The game's rules (all in `score.mjs`)

- **Meals.** Every 600 frames the colony eats one grain per 32 ants. 6 missed meals in a row: starved.
- **Brood.** Every 300 frames the queen turns 3 meals into one brood if 2 more are left over. **Win at 10 brood**, at any size of colony.
- **Supply.** Every 1,500 frames 2 times what the colony eats in that time falls somewhere in the tank.
- **The hand.** 3 handfuls of grain (one back every 1500 frames), 4 rocks (900), 1 move of the queen (3,000).
- **The rival** arrives at frame 3,000 and runs the scripted rule. Lose a fight and an ant is out for 300 frames. An empty larder with more foes than defenders in the nest for 900 frames: overrun.
- **Score** = grains home + 25 a brood + up to 100 for coming home straight.

## The page

| file | what it is |
| --- | --- |
| `page/sim-gpu.js` | the kernels restated in WGSL: 4 compute passes a frame plus the player's edit pass; 8 storage buffers |
| `page/render-gpu.js` | the picture, WebGPU: the tank from the compute buffers, instanced ants, the brain raymarched through its lattice, bloom |
| `page/render-gl.js` | the same picture in WebGL2, from the kernel's arrays, where there is no WebGPU |
| `page/game.js` | canvas, pointer, keys, files, HUD, replay log. No rule of the simulation |
| `page/audio.js` | every tone driven by a number the colony holds |
| `scripts/make-page.mjs` | bundles the kernels into scopes and bakes the record in; `--check` in CI |

- **Every pixel is a number.** Soil, hardness, rock, grain, water and seven odours are read straight from the simulation's buffers; an ant's antenna tips glow with the learned value of what each smells; the brain view is one ant's Kenyon rates, ring and memory columns.
- **House standard.** Suspended for the game surface on the owner's instruction: no hero, no article, no scroll. Its colour tokens and three faces are kept for the panels, and its ship gate still passes on the built page.

## Reused, not rebuilt

| organ | what was taken | pinned |
| --- | --- | --- |
| witness v0.6 | the mutation gate and its 20 hostile inputs | `vendor/witness/SOURCE.json` |
| world-engine | the counter-hash dice (cut from its planner by name) | `vendor/world-engine/SOURCE.json` |
| femto-cube | the cube coordinator: entropy, baseline, observe, threshold | `vendor/femto-cube/SOURCE.json` |
| emergent-language | the six-dot cell, for the colony's signature | `vendor/emergent-language/SOURCE.json` |
| live-weights | the Chrome driver and the shader gate's method and operators | `vendor/live-weights/SOURCE.json` |
| konomi-mesh | the device ladder's rungs | `vendor/konomi-mesh/SOURCE.json` |
| house-standard | tokens, faces, SHA-256, the ship gate | `vendor/house-standard/SOURCE.json` |

## Re-run every claim

| claim | command |
| --- | --- |
| the tests | `npm test` |
| the seal holds | `node scripts/seal.mjs --check` |
| the sealed run | `node src/run.mjs --all --jobs 4` (64 runs) |
| the mutation gate | `node scripts/gates.mjs` |
| the figures are in their sources | `node scripts/science.mjs` |
| the GPU equals the kernel | `node scripts/gpu-parity.mjs` |
| the shader gate | `node scripts/wgsl-gate.mjs` |
| frames per second | `node scripts/fps.mjs` |
| what the copy costs | `node scripts/copy-cost.mjs` |
| the walkthrough | `node scripts/walk.mjs` |
| the page is this build | `node scripts/make-page.mjs --check` |

## Credits

- Powered by the Konomi architecture, created by Thomas Frumkin.
- DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
- Built by Kar for AI Native Solutions. MIT licence.
