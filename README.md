# Konomi Colony

**Play it: https://sjgant80-hub.github.io/konomi-colony/**

A glass ant farm you play. Every ant steers with two insect brain circuits, running on your own graphics card: a ring-attractor compass and a mushroom body that learns smells. Drop in a file of your own and its bytes become the colony's brains.

![The farm: a tank seen side-on, tunnels dug by the ants, trails glowing](docs/shots/02-farm.png)

- **4,096 brains, 85,327,872 synapses**, every one computed each frame, in a browser tab.
- **Real circuits**, built from 42 figures each found in its source. No ant connectome exists, and the page says so.
- **Sealed proof.** 11 of 13 rulings came out as predicted. 4 rulings did not hold (2 of them were predicted not to); all 4 are published as failures.
- **431 of 431 mutants killed** across 19 kernels, none baselined.
- **Nothing leaves your machine.** No account, no upload; it works offline after the first visit.

![Inside one ant: two cubes of Kenyon cells, the compass ring, the way home](docs/shots/05-brain.png)

## Play

| | |
| --- | --- |
| drag, wheel, W A S D | pan, zoom, move |
| click an ant, then B | follow it, then dive through its head into its brain; Esc comes back out |
| E, then A and D | seize the followed ant and steer it: it learns from what you find |
| 1 to 5 | look, food, rock, dig, queen |
| [ and ] | fold and EXPAND the cube: 1, 8, 64, 512, 4,096 brains |
| R, P, F, period, comma | rain, pause, full screen, faster, slower |

Win: raise 10 brood. Lose: 6 missed meals in a row, or the nest overrun. A rival colony arrives at frame 3,000.

## What the sealed run found

64 ants, 12,000 frames, seeds 9001 to 9008; predictions and seal committed before the first sealed number (`CLAIMS.md`, `SEAL.json`).

| measure | circuit | against | ruling | predicted |
| --- | --- | --- | --- | --- |
| `home-vector` | 0.11 | NO COMPASS 1.00 (×9.0, 8/8 seeds); RANDOM 7.98 (grasped in 5 of 8 seeds only: no pair) | **VOID** | MEASURED |
| `food` | 50.51 | RANDOM 1.75 (×29, 8/8 seeds); SCRIPTED 5.96 (×8.5, 8/8 seeds) | **MEASURED** | MEASURED |
| `food-without-compass` | 50.51 | NO COMPASS 10.46 (×4.8, 8/8 seeds) | **MEASURED** | MEASURED |
| `food-without-mushroom-body` | 50.51 | NO MUSHROOM BODY 33.99 (×1.49, 8/8 seeds) | **MEASURED** | MEASURED |
| `food-without-learning` | 50.51 | NO LEARNING 30.49 (×1.66, 8/8 seeds) | **MEASURED** | MEASURED |
| `food-without-coordinator` | 50.51 | NO COORDINATOR 49.50 (×1.02, 4/8 seeds) | **VOID** | VOID |
| `first-trail` | 219 | RANDOM 8,006 (×37, 8/8 seeds); SCRIPTED 225 (×1.03, 1/8 seeds); NO COMPASS 850 (×3.9, 8/8 seeds) | **VOID** | VOID |
| `odour-choice` | 0.93 | NO LEARNING 0.56 (×1.67, 8/8 seeds); NO MUSHROOM BODY 0.50 (×1.87, 8/8 seeds) | **MEASURED** | MEASURED |
| `compass-by-day` | 0.11 | NIGHT 0.62 (×5.6, 8/8 seeds) | **MEASURED** | MEASURED |
| `sparsity` | 6.84 | bar 5 to 10 | **MET** | MET |
| `home-vector-size` | 0.11 | bar 0 to 0.25 | **MET** | MET |
| `no-compass` | cut: NO COMPASS | broke `home-vector` ×9.0; spared `odour-choice`: NO LEARNING ×1.70, NO MUSHROOM BODY ×1.91 | **HELD** | HELD |
| `no-mushroom-body` | cut: NO MUSHROOM BODY | broke `odour-choice` ×1.87; spared `home-vector`: NO COMPASS ×8.1, RANDOM no pair | **UNSPARING** | HELD |

| arm | grain home / 1,000 frames | home-vector error (BL) | at distance (BL) | error over distance | chose rewarded smell | Kenyon cells firing | first trail (frames) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CIRCUIT | 50.51 ± 5.57 | 1.86 | 16.6 | 0.11 | 93 % | 6.84 % | 219 |
| RANDOM | 1.75 ± 2.67 | 127.03 | 16.5 | 7.98 (5 of 8 seeds) | 33 % | 7.15 % | 8,006 |
| SCRIPTED | 5.96 ± 3.76 | none | none | none (0 of 8 seeds) | none | none | 225 |
| NO COMPASS | 10.46 ± 3.32 | 15.80 | 15.8 | 1.00 | 95 % | 6.28 % | 850 |
| NO MUSHROOM BODY | 33.99 ± 5.04 | 2.04 | 16.6 | 0.12 | 50 % | none | 244 |
| NO LEARNING | 30.49 ± 5.13 | 1.99 | 16.6 | 0.12 | 56 % | 6.69 % | 256 |
| NO COORDINATOR | 49.50 ± 6.83 | 1.88 | 16.5 | 0.11 | 95 % | 6.87 % | 225 |
| NIGHT | 30.68 ± 5.38 | 10.32 | 16.6 | 0.62 | 95 % | 7.09 % | 225 |

## What did not hold

- **`home-vector` VOID** (predicted MEASURED). ×9.0, 8 of 8 seeds over NO COMPASS. RANDOM grasped nothing in 3 of 8 seeds, so the rule had no pair to rule on. Cause: the plan gave a control that never grasps no score. **Next:** Round 2 seals this rule first: a control that never grasps scores 1.0 (no vector at all), so every seed pairs.
- **`food-without-coordinator` VOID** (predicted VOID). 50.5 against 49.5 without it: ×1.02, 4 of 8 seeds. The coordinator adds nothing to foraging here. **Next:** Round 2 tests it where it should matter, a tank with decoy odours, or it is cut.
- **`first-trail` VOID** (predicted VOID). 219 frames against the scripted rule's 225: ×1.03, 1 of 8 seeds. A rule that follows smell lays a first trail as fast. **Next:** Round 2 measures the trail to food that has MOVED, where only a vector helps.
- **`no-mushroom-body` UNSPARING** (predicted HELD). Cutting it broke odour choice ×1.87. Its home vector (0.12) could not be ruled spared: the same missing RANDOM pair. **Next:** The same fix: with RANDOM scored 1.0 where it never grasps, the spared ability can be ruled on.
- **`shader-gate` RED**. 1,066 of 1,120 shader mutants caught, 46 more change not one bit; 8 are not caught: each differs only at an exact equality no scene produces. **Next:** Round 2 plants a state at each equality that has one (a tie of two dice is found by search; a drive equal to its threshold is built). π and 0.002 are not numbers f32 holds, so there the shader's comparison is first made the kernel's own.

## Frames per second

| brains | neurons | synapses | frames per second | the game's loop holds | sealed bar | ruling |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1,189 | 20,832 | **105.4** | 60.0 | 60 | **MET** |
| 8 | 9,512 | 166,656 | **97.3** | 59.9 | 60 | **MET** |
| 64 | 76,096 | 1,333,248 | **98.2** | 60.0 | 60 | **MET** |
| 512 | 608,768 | 10,665,984 | **65.4** | 59.9 | 30 | **MET** |
| 4,096 | 4,870,144 | 85,327,872 | **26.6** | 26.2 | 10 | **MET** |

Measured on an Intel Iris Xe laptop GPU (the browser reports it as "intel gen-12lp"), Chrome/159.0.0.0 headless, 1600 x 900, picture FULL.

## The papers

- White paper: [PDF](docs/white-paper.pdf) · [Markdown](docs/white-paper.md)
- For your team: [PDF](docs/brochure.pdf) · [Markdown](docs/brochure.md)
- Blueprint: [PDF](docs/blueprint.pdf) · [Markdown](docs/blueprint.md)

## Why this page is not built like our other pages

- **The house standard is suspended for the game surface**, on the owner's instruction of 2026-12-27: this is a video game. Full screen, no header, no article, no scroll.
- **Kept**: its colour tokens and three typefaces, for the panels that open over the game; its ship gate, which still passes on the built page.
- **The explainers are downloadable files**: white paper, brochure, blueprint, as PDF and Markdown, with at most eight lines of each on screen.
- **Not bent**: both credits, verbatim, and every claim stated at full confidence with its number.

## Run every claim yourself

| claim | command |
| --- | --- |
| the tests | `npm test` |
| the seal holds | `node scripts/seal.mjs --check` |
| the sealed run | `node src/run.mjs --all --jobs 4` |
| the mutation gate | `node scripts/gates.mjs` |
| the figures are in their sources | `node scripts/science.mjs` |
| the GPU equals the kernel | `node scripts/gpu-parity.mjs` |
| the shader gate | `node scripts/wgsl-gate.mjs` |
| frames per second | `node scripts/fps.mjs` |
| what the copy costs | `node scripts/copy-cost.mjs` |
| the walkthrough | `node scripts/walk.mjs` |

## Credits

- Powered by the Konomi architecture, created by Thomas Frumkin.
- DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
- Built by Kar for AI Native Solutions. MIT licence.
