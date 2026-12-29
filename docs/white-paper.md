# Konomi Colony: the white paper

**A glass ant farm where every ant steers with two insect brain circuits. What was built, what a sealed run measured, and what did not hold.**

Konomi Colony · round 1 · sealed 2026-12-27, digest `55cabc79bde48d26` · live at https://sjgant80-hub.github.io/konomi-colony/ · code at https://github.com/sjgant80-hub/konomi-colony

## The result

- **Food.** The circuit colony brings home **50.5 grains per 1,000 frames**. The ordinary scripted rule: 6.0. Random wiring: 1.8. Ruled MEASURED: ×29 over RANDOM, 8 of 8 seeds; ×8.5 over SCRIPTED, 8 of 8 seeds.
- **Each part earns food.** Compass cut out: 10.5. Mushroom body cut out: 34.0. Learning off: 30.5. Three rulings, all MEASURED.
- **It learns.** First third of the run: 38.6 grains per 1,000 frames. The rest: **56.5**. With learning off: 32.7, then 29.4.
- **The way home.** At a grasp 16.6 body lengths from the nest, the home vector read off 16 memory columns is **1.86 body lengths** out. Compass cut out: 15.80. By night, on turns alone: 10.32.
- **What it learned.** **93 %** of rewarded ants choose the rewarded smell. Learning off: 56 %. No mushroom body: 50 %.
- **Sparse code.** 6.84 % of Kenyon cells fire; the fly's measured band is 5 to 10 % (Lin et al. 2014).
- **11 of 13 rulings came out as predicted. 4 rulings did not hold (2 of them were predicted not to).** Each is below with its numbers and its named cause.

## Every ruling

64 ants, 12,000 frames, seeds 9001 to 9008, 64 runs, 18,479 CPU seconds. A measure is MEASURED only when the circuit beats every named control by ×1.25 on the mean and in 6 of 8 seeds.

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

## Every arm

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

- RANDOM: identical ants, every synaptic weight drawn at random, no learning.
- SCRIPTED: turn toward the antenna that smells more of what you are looking for. It was allowed to win.
- NO COMPASS, NO MUSHROOM BODY: that circuit silenced, everything else intact.
- NO LEARNING: the whole circuit, plasticity off. NO COORDINATOR: the entropy coordinator replaced by a constant. NIGHT: no daylight.

## What did not hold

- **`home-vector` VOID** (predicted MEASURED). ×9.0, 8 of 8 seeds over NO COMPASS. RANDOM grasped nothing in 3 of 8 seeds, so the rule had no pair to rule on. Cause: the plan gave a control that never grasps no score. **Next:** Round 2 seals this rule first: a control that never grasps scores 1.0 (no vector at all), so every seed pairs.
- **`food-without-coordinator` VOID** (predicted VOID). 50.5 against 49.5 without it: ×1.02, 4 of 8 seeds. The coordinator adds nothing to foraging here. **Next:** Round 2 tests it where it should matter, a tank with decoy odours, or it is cut.
- **`first-trail` VOID** (predicted VOID). 219 frames against the scripted rule's 225: ×1.03, 1 of 8 seeds. A rule that follows smell lays a first trail as fast. **Next:** Round 2 measures the trail to food that has MOVED, where only a vector helps.
- **`no-mushroom-body` UNSPARING** (predicted HELD). Cutting it broke odour choice ×1.87. Its home vector (0.12) could not be ruled spared: the same missing RANDOM pair. **Next:** The same fix: with RANDOM scored 1.0 where it never grasps, the spared ability can be ruled on.
- **`shader-gate` RED**. 1,066 of 1,120 shader mutants caught, 46 more change not one bit; 8 are not caught: each differs only at an exact equality no scene produces. **Next:** Round 2 plants a state at each equality that has one (a tie of two dice is found by search; a drive equal to its threshold is built). π and 0.002 are not numbers f32 holds, so there the shader's comparison is first made the kernel's own.

## The model

- **Units.** One cell is 2 mm, one frame is 0.1 s of ant time, one body length (BL) is 2 cells.
- **Compass.** 16 wedge units on a ring, each exciting neighbours within 3 wedges; one global inhibitory unit; two shift populations that each copy the bump one wedge over. A turn drives one harder than the other and the bump walks round exactly as far as the ant turned. By day the sky leans on it.
- **Way home.** 16 memory columns hold the home vector as a sinusoid: phase is the direction, height is the distance. Each frame a column gains the distance walked times (1 − its wedge over the ring's mean). No x, no y.
- **Way back to food.** At the grasp the 16 columns are copied. An unladen ant steers by memory minus the copy.
- **Steering.** Two populations each see the bump 4 wedges to one side, add the memory, threshold, and their difference is the turn.
- **Smell.** 5 odours × 6 glomeruli per antenna → Kenyon cells, each with 7 claws → one inhibitory neuron holds the layer to the best-driven few per cent → two output neurons.
- **Learning.** Dopamine only depresses. Reward depresses the traced synapses onto the avoid output; punishment those onto the approach output. A promise that brings no food is punished, so a smell that never pays ends up meaning nothing.
- **Coordinator.** Not insect anatomy: the cube coordinator, a reading of the Guided Entropy Principle. It measures the entropy of the left-or-right verdict against the ant's own last 200 verdicts and hands an unsure one to search.
- **Body.** Ten reflexes, the same for every arm: touch, dig, free, grasp, drop, lay, reset, bout, raid, wake.

## The cube

- **One brain is a cube.** 512 Kenyon cells per antenna sit on an 8 × 8 × 8 lattice; 8 consecutive cells are one block, 8 blocks the next, up to the whole calyx. Inhibition is local in a block, then global.
- **Eight brains are a cube.** EXPAND walks the nesting: 1, 8, 64, 512, 4,096 brains. Each brain becomes eight, born with its learned weights.

| EXPAND | brains | neurons | synapses |
| --- | --- | --- | --- |
| 0 | 1 | 1,189 | 20,832 |
| 1 | 8 | 9,512 | 166,656 |
| 2 | 64 | 76,096 | 1,333,248 |
| 3 | 512 | 608,768 | 10,665,984 |
| 4 | 4,096 | 4,870,144 | 85,327,872 |

One brain, part by part (1,189 units, 20,832 connections; every one is computed each frame):

| part | units | connections |
| --- | --- | --- |
| compass wedge units (E-PG) | 16 |  |
| shift units, left and right (P-EN) | 32 |  |
| global inhibitory unit | 1 |  |
| home-vector memory columns | 16 |  |
| steering units, left and right (PFL3) | 32 |  |
| glomeruli, two antennae | 60 |  |
| Kenyon cells, two calyces | 1,024 |  |
| APL inhibitory neurons | 2 |  |
| output neurons (MBON) | 4 |  |
| dopamine neurons | 2 |  |
| wedge to wedge excitation |  | 112 |
| wedge to inhibitory unit and back |  | 32 |
| wedge to shift unit and back |  | 64 |
| sky compass to wedge |  | 16 |
| wedge and inhibitory unit to memory column |  | 32 |
| memory, feeder copy and wedge to steering unit |  | 96 |
| claws: glomerulus to Kenyon cell |  | 7,168 |
| Kenyon cell to APL and back |  | 2,048 |
| block inhibition between Kenyon cells |  | 8,192 |
| Kenyon cell to output neuron |  | 2,048 |
| dopamine onto those synapses (the ones that learn) |  | 1,024 |

## On the graphics card

- **Four compute passes a frame**: the player's ants, the rival's ants, the tank (soil dug, grain taken, grain dropped), the fields (seven odours spread and fade, water falls and drains).
- **Order never matters.** Everything an ant writes to the tank is an atomic whole-number add; marker is laid in 1,024ths; the dice are a counter hash, the same number on the CPU and the GPU.
- **Held to the gated kernel value by value**: 20 scenes, **3,116,280 values**, worst relative gap 7.8e-6, on intel gen-12lp. 6 of 6 deliberate shader errors caught.
- **The shader has its own mutation gate**: 1,066 of 1,120 mutants of `page/sim-gpu.js` caught by that battery, every one on the same 3,116,280 checks (the record is bound to the battery's bytes). 46 more change not one bit on either implementation, each with its reason written. 8 are not caught: each differs only at an exact equality no scene produces. On intel gen-12lp + google swiftshader (software).
- **This gate's first record counted one catch too many.** It said 1,065 (commit 260e7c3). One mutant, `age > BOUT` to `>=`, changed no bit on any battery: that record had kept rulings from batteries edited while the gate ran. Now the record is bound to the battery's bytes, the gate runs whole on one battery, and a twentieth scene puts ants at exactly a bout's length, where that mutant changes a number.
- **On every start** the page runs the GPU step and the kernel side by side on the same 16 ants and refuses the GPU if they disagree.
- **No WebGPU?** The gated kernel itself runs the colony on the CPU, up to 64 brains, and WebGL2 draws the same picture.
- **GPU taken away mid-game?** (a driver reset, another program hanging it.) The colony is copied on the GPU at one instant and read back while the game goes on: no more often than every 8 seconds, no less often than once a minute, and between the two for at most one part in 100 of the time (the game times each copy: at 4,096 brains one is 47 MB and took 195 ms, so the next came 19.5 seconds later). When the device is lost the page takes a new one, holds it to the kernel and writes the copy back. In the walkthrough the colony was back in 779 ms, bit for bit the colony that never lost its device. Lost in the middle of an EXPAND, what comes back is the colony before the change or the colony after it, whole.

| brains | neurons | synapses | frames per second | the game's loop holds | sealed bar | ruling |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1,189 | 20,832 | **105.4** | 60.0 | 60 | **MET** |
| 8 | 9,512 | 166,656 | **97.3** | 59.9 | 60 | **MET** |
| 64 | 76,096 | 1,333,248 | **98.2** | 60.0 | 60 | **MET** |
| 512 | 608,768 | 10,665,984 | **65.4** | 59.9 | 30 | **MET** |
| 4,096 | 4,870,144 | 85,327,872 | **26.6** | 26.2 | 10 | **MET** |

- Measured on an Intel Iris Xe laptop GPU (the browser reports it as "intel gen-12lp"), Chrome/159.0.0.0 headless, 1600 x 900, picture FULL, the rival colony in the tank. Frames per second: 120 frames, each one whole step of the simulation and one whole picture, handed to the GPU back to back and waited for until the last is finished; the middle of three timings. Beside it, what the game's own loop holds at one frame per display refresh.

## The gate

- **431 of 431 mutants killed across 19 kernels. None baselined, none exempted.** Where a mutant changed nothing, the kernel was rewritten until no such mutant exists.
- Every function every kernel exports is also called with 20 hostile inputs in every argument position. None throws.

| kernel | mutants killed | tests |
| --- | --- | --- |
| `kernel/body.mjs` | 7 of 7 | `test/body.test.mjs` |
| `kernel/brain.mjs` | 6 of 6 | `test/brain.test.mjs` |
| `kernel/colony.mjs` | 66 of 66 | `test/colony.test.mjs` |
| `kernel/dice.mjs` | 1 of 1 | `test/dice.test.mjs` |
| `kernel/expand.mjs` | 8 of 8 | `test/expand.test.mjs` |
| `kernel/gate.mjs` | 8 of 8 | `test/gate.test.mjs` |
| `kernel/genome.mjs` | 11 of 11 | `test/genome.test.mjs` |
| `kernel/homevec.mjs` | 25 of 25 | `test/homevec.test.mjs` |
| `kernel/ladder.mjs` | 5 of 5 | `test/ladder.test.mjs` |
| `kernel/learn.mjs` | 22 of 22 | `test/learn.test.mjs` |
| `kernel/measure.mjs` | 42 of 42 | `test/measure.test.mjs` |
| `kernel/mushroom.mjs` | 43 of 43 | `test/mushroom.test.mjs` |
| `kernel/params.mjs` | 4 of 4 | `test/sky.test.mjs` |
| `kernel/ring.mjs` | 29 of 29 | `test/ring.test.mjs` |
| `kernel/save.mjs` | 10 of 10 | `test/save.test.mjs` |
| `kernel/score.mjs` | 35 of 35 | `test/score.test.mjs` |
| `kernel/sky.mjs` | 1 of 1 | `test/sky.test.mjs` |
| `kernel/verdict.mjs` | 27 of 27 | `test/verdict.test.mjs` |
| `kernel/world.mjs` | 81 of 81 | `test/world.test.mjs` |

- Not gated, with the reason: the page (canvas, pointer, sound, files: it holds no rule of the simulation), the harness (re-run from a seed, the numbers come back exactly), vendored organs (pinned by SHA-256, gated in their own repositories).

## How it was measured

- **Predictions first.** `CLAIMS.md` and `SEAL.json` were committed before the first sealed number. The seal holds the SHA-256 of 20 files: every file that can change a result.
- **The run refuses to start** if a sealed file has changed, and writes the seal's digest into every run file.
- **Fresh seeds.** Everything was tuned on seeds 1 to 4. The sealed seeds, 9001 to 9008, had never been run.
- **Controls are in the kernel**, declared before measuring: `kernel/verdict.mjs`. One rule rules every measure.
- **Three numbers were set, not found**, and say so: the shift gain, the inhibition gain, the mushroom body's steering gain.

## Every figure and its source

42 figures, each found in its source by script on 2026-12-27 (`data/science.json`). **No ant connectome exists**: a title search of Europe PMC returns none.

| figure | animal | what it says | source |
| --- | --- | --- | --- |
| 139,255 neurons | fruit fly | the complete adult fly brain, one female | Dorkenwald et al. 2024, Nature 634:124-138 |
| 5 x 10^7 chemical synapses | fruit fly | between those neurons | Dorkenwald et al. 2024, Nature 634:124-138 |
| 8,453 cell types | fruit fly | annotated in that connectome | Schlegel et al. 2024, Nature 634:139-152 |
| the whole brain run as a model | fruit fly | a leaky integrate-and-fire model built from wiring and transmitter identity predicted the feeding and grooming circuits | Shiu et al. 2024, Nature 634:210-219 |
| more than 125,000 neurons, 50 million connections | fruit fly | the size of that model | Shiu et al. 2024, Nature 634:210-219 |
| 64 cell types, 26 studies | fruit fly | a network with the measured wiring of 64 visual cell types predicted activity recorded across 26 studies | Lappalainen et al. 2024, Nature 634:1132-1140 |
| a bump of activity is the heading | fruit fly | neurons tiling the ellipsoid body carry the heading, by landmark when there is one and by self-motion in the dark | Seelig & Jayaraman 2015, Nature 521:186-191 |
| 16 wedges | fruit fly | the ellipsoid body is cut into sixteen wedges | Wolff, Iyer & Rubin 2015, J Comp Neurol 523:997-1037 |
| 18 glomeruli | fruit fly | in the protocerebral bridge, not 16 as had been believed | Wolff, Iyer & Rubin 2015, J Comp Neurol 523:997-1037 |
| local excitation, global inhibition | fruit fly | that is what holds one bump on the ring | Kim et al. 2017, Science 356:849-853 |
| heading x turning | fruit fly | a second population codes heading and angular velocity together, driven by turns one way or the other, and shifts the bump | Turner-Evans et al. 2017, eLife 6:e23496 |
| clockwise and anticlockwise shifters | fruit fly | their wiring rotates the heading estimate by the angular velocity | Green et al. 2017, Nature 546:101-106 |
| 46 E-PG, 42 P-EN, 42 Delta7, 24 PFL3, 40 PFNd | fruit fly | cells of each type in the central-complex connectome | Hulse et al. 2021, eLife 10:e66039, Table 4 |
| 20 + 22 P-EN | fruit fly | the two P-EN subtypes | Hulse et al. 2021, eLife 10:e66039, Table 4 |
| 42 Delta7 | fruit fly | the inhibitory cells of the bridge | Hulse et al. 2021, eLife 10:e66039, Table 4 |
| a vector is a sinusoid | fruit fly | a 2-D vector is carried as a sinusoid of activity across a population: amplitude is length, phase is angle | Lyu, Abbott & Maimon 2022, Nature 601:92-97 |
| velocity x heading | fruit fly | PFN cells multiply how fast the fly moves by which way it faces: the input a path integrator needs | Lu et al. 2022, Nature 601:98-104 |
| heading vs goal gives the turn | fruit fly | PFL3 cells compare the heading with a goal angle and the difference is the steering signal | Mussells Pires et al. 2024, Nature 626:808-818 |
| a path-integration circuit, cell by cell | bee | compass and speed neurons converge in the central complex; a full circuit for path integration and steering is laid out from the anatomy | Stone et al. 2017, Curr Biol 27:3069-3085 |
| turns alone drift | insects | path integration from self-motion alone accumulates error; an outside compass stops it | Heinze, Narendra & Cheung 2018, Curr Biol 28:R1043-R1058 |
| ~2,000 Kenyon cells, 21 output types, 20 dopamine types, 15 compartments | fruit fly | the mushroom body of one hemisphere | Aso et al. 2014, eLife 3:e04577 |
| 1,927 Kenyon cells | fruit fly | counted in one hemisphere of the connectome | Li et al. 2020, eLife 9:e62576 |
| 51 olfactory glomeruli | fruit fly | feed the mushroom body | Li et al. 2020, eLife 9:e62576 |
| 7 claws, 2 to 11 | fruit fly | a Kenyon cell reads on average seven glomeruli, and which seven looks random | Caron et al. 2013, Nature 497:113-117 |
| 5-10 % of Kenyon cells | fruit fly, locust | answer any one odour | Lin et al. 2014, Nat Neurosci 17:559-568 |
| one inhibitory neuron sets the sparseness | fruit fly | break the Kenyon cell - APL loop and the code is denser, odours blur, and similar odours cannot be told apart | Lin et al. 2014, Nat Neurosci 17:559-568 |
| inhibition is local | fruit fly | APL's activity and its inhibition stay near where they start | Amin et al. 2020, eLife 9:e56954 |
| sparseness does not move with odour strength | fruit fly | and neighbouring cells are not tuned alike | Honegger, Campbell & Turner 2011, J Neurosci 31:11772-11785 |
| dopamine depresses the synapse | fruit fly | odour paired with dopamine depresses that odour's output synapse, and only in that order | Hige et al. 2015, Neuron 88:985-998 |
| a broken promise is a second memory | fruit fly | an expectation that is not met is learned as its opposite, by the opposing dopamine neurons | Felsenberg et al. 2018, Cell 175:709-722 |
| ~500 glomeruli | clonal raider ant | in the antennal lobe; ants without odorant-receptor function lose most of them | Trible et al. 2017, Cell 170:727-735 |
| 6 glomeruli at most | clonal raider ant | an alarm pheromone lights no more than six of those ~500 | Hart et al. 2023, Cell 186:3079-3094 |
| up to ~460 glomeruli | carpenter ant | in seven clusters | Zube et al. 2008, J Comp Neurol 506:425-441 |
| out winding, home straight | desert ant | a desert ant integrates a tortuous outbound path and returns in a straight line, with small systematic errors | Mueller & Wehner 1988, PNAS 85:5287-5290 |
| it counts steps | desert ant | on stilts it overshoots home, on stumps it stops short | Wittlinger, Wehner & Wolf 2006, Science 312:1965-1967 |
| the vector resets inside the nest | desert ant | and nowhere else; then the ant reloads the vector to the food it last found | Knaden & Wehner 2006, J Exp Biol 209:26-31 |
| lays no trail | desert ant | the path-integrating desert ant forages alone and lays no pheromone trail: no one species does everything this colony does | Buehlmann et al. 2014, Curr Biol 24:960-964 |
| 9 min on plastic, 3 min on paper | Pharaoh's ant | the half-life of a trail | Jeanson, Ratnieks & Deneubourg 2003, Physiol Entomol 28:192-198 |
| 33 neuropils, 30 tracts | desert ant | the mapped brain of a desert ant | Habenstein et al. 2020, J Comp Neurol 528:3479-3506 |
| ants have small brains | 32 Hymenoptera | by mass and by cell number, against bees and wasps | Godfrey, Swartzlander & Gronenberg 2021, Proc R Soc B 288:20210199 |
| one rewarded odour, then a choice of two | carpenter ant | an ant given a scented reward once then chooses that scent over a new one: the test the mushroom body is held to here | Provecho & Josens 2009, J Exp Biol 212:3221-3227 |

## Smaller than asked, and why

- **The sealed run is 64 ants on the CPU kernel**, not hundreds on the GPU. Eight arms × eight seeds × 12,000 frames took 18,479 CPU seconds at 64 ants; at 512 it is sixteen hours. No sealed claim is made at 4,096.
- **The export is gzip, not twelve-faces.** A saved colony must load back bit for bit (it does: the walkthrough checks the hash); twelve-faces is a lossy 12-byte code for vectors.
- **world-engine gave its dice, not its planner.** An ant here plans nothing: it steers by a vector and a smell. The latent rollout loop is not used.
- **The feeder-vector copy is this model's choice.** Reloading a learned vector is measured in desert ants (Knaden & Wehner 2006); how the insect stores it is not known.
- **No single ant does all of this.** The desert ant that path-integrates lays no trail (Buehlmann et al. 2014); the trail's half-life is the Pharaoh's ant's (Jeanson et al. 2003).

## Credits

- Powered by the Konomi architecture, created by Thomas Frumkin.
- DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
- Built by Kar for AI Native Solutions. MIT licence.
