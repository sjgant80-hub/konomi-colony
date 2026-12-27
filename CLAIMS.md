# CLAIMS — konomi-colony, round 1

Written **before the first sealed number**. `SEAL.json` holds the SHA-256 of this file and of every file that can change
a result; `node scripts/seal.mjs --check` re-verifies them, the sealed run refuses to start if one has changed, and every
run file records the seal's digest. Nothing below is edited after a result is seen.

## The question

Does a colony whose ants steer with two insect brain circuits — a ring-attractor compass with a path integrator, and a
mushroom body that learns smells — beat the same ants with random wiring, beat the ordinary scripted rule of an
ordinary ant simulation, and lose exactly the right ability when each circuit is cut out?

## What is run

| | |
| --- | --- |
| colony | 64 ants, each with its own brain: 1,189 units, 20,832 connections (512 Kenyon cells per calyx) |
| tank | 192 x 108 cells (one cell = 2 mm), nest at the centre, packed soil the ants must dig |
| food | 4 pockets of 13 cells x 3 grains, 24 to 48 cells from the nest; when a pocket is emptied another appears elsewhere |
| run | 12,000 frames (20 minutes of ant time), daylight, no rain, no rival |
| brains from | the bytes of the string `konomi-colony` |
| seeds | **9001 to 9008**: eight seeds no code in this repository had been run on when this file was sealed |
| code | the mutation-gated kernels in `kernel/`, on the CPU. The WebGPU shader the game runs is held to these kernels value by value; it is not what produces the numbers below |

Everything in the model was tuned on seeds **1, 2, 3 and 4** only. Three numbers were SET, not found, and say so in
`kernel/params.mjs`: the P-EN gain (so the bump turns exactly as far as the ant), the APL gain (so the share of Kenyon
cells that fire lands in the fly's measured band), and the steering gain of the mushroom body (raised after the choice
assay on seed 1 showed the learned value was not reaching the legs).

## The arms — controls declared in `kernel/verdict.mjs`, not added afterwards

| arm | what it is | what it asks |
| --- | --- | --- |
| `circuit` | the whole circuit | |
| `random` | identical ants, every synaptic weight drawn at random, no learning | is the wiring doing anything at all |
| `scripted` | the ordinary rule: turn toward the antenna that smells more of what you are looking for. It also lays a home marker, because its rule finds the nest by smell | does a measured circuit beat a hand-written heuristic. **It is allowed to win.** |
| `ablate-cx` | the ring attractor silenced; everything else intact | is the compass what gets the ant home |
| `ablate-mb` | the Kenyon cells silenced; everything else intact | is the mushroom body what learns the odour |
| `frozen` | the whole circuit, plasticity off | does learning add anything to the wiring |
| `coord-off` | the entropy coordinator replaced by a constant | does the coordinator add anything |
| `night` | the circuit with no daylight | is the home vector better with the sky than on turns alone |

Every arm has the same body and the same reflexes (touch, dig, free, grasp, drop, lay, reset, bout, raid, wake: listed in
`kernel/colony.mjs`), the same tank, the same seeds and the same dice.

## The ruling — one rule, in `kernel/verdict.mjs`

The circuit **beats** a control when the ratio of the means is at least **1.25** in the right direction **and** it won in
at least **6 of the 8** seeds. A measure is **MEASURED** only when the circuit beats **every** control named for it;
otherwise it is **VOID**, and the page says VOID. A bar is **MET** or **RED**. An ablation is **HELD** when it broke the
job its circuit is for and spared the other's; **DECORATION** when it broke nothing; **UNSPARING** when it broke both.

## The measures and what is predicted

| id | the number, per seed | better | against | predicted |
| --- | --- | --- | --- | --- |
| `home-vector` | at every grasp, the distance between the home vector the ant holds (read off its 16 memory columns) and the true one, divided by the true distance. 1.0 is an ant with no vector at all | lower | `ablate-cx`, `random` | **MEASURED** |
| `food` | grains delivered to the nest per 1,000 frames | higher | `random`, `scripted` | **MEASURED** |
| `food-without-compass` | the same | higher | `ablate-cx` | **MEASURED** |
| `food-without-mushroom-body` | the same | higher | `ablate-mb` | **MEASURED** |
| `food-without-learning` | the same | higher | `frozen` | **MEASURED** |
| `food-without-coordinator` | the same | higher | `coord-off` | **VOID** — in development it added 0 to 6 per cent |
| `first-trail` | frames until trail marker joins a pocket to the nest along a path no longer than 1.5 x the straight line; the length of the run when it never does | lower | `random`, `scripted`, `ablate-cx` | **VOID** — in development the scripted rule tied it |
| `odour-choice` | after the run, every ant that had grasped at least one grain is put, alone and with learning off, between food odour and an odour it never met, 8 times; the share that reach the food odour first | higher | `frozen`, `ablate-mb` | **MEASURED** |
| `compass-by-day` | `home-vector` again | lower | `night` | **MEASURED** |

| bar | the number | must be | predicted |
| --- | --- | --- | --- |
| `sparsity` | share of Kenyon cells firing on an antenna that smells something, over the run, mean of 8 seeds | 5 to 10 % (the fly's and locust's measured figure, Lin et al. 2014) | **MET** |
| `home-vector-size` | `home-vector`, mean of 8 seeds | at most 0.25 | **MET** |

| ablation | must break | must spare | predicted |
| --- | --- | --- | --- |
| `no-compass` (`ablate-cx`) | `home-vector` | `odour-choice` | **HELD** |
| `no-mushroom-body` (`ablate-mb`) | `odour-choice` | `home-vector` | **HELD** |

### Frames per second — measured in Chrome on this laptop, not by the kernels

Measured by `scripts/fps.mjs` on the built page, WebGPU, an Intel Iris Xe (12th Gen i7-1255U), one bar per EXPAND level:

| brains | 1 | 8 | 64 | 512 | 4,096 |
| --- | --- | --- | --- | --- | --- |
| at least (frames per second) | 60 | 60 | 60 | 30 | 10 |

These bars were written before the shader existed. Each is MET or RED on its own.

## The kill conditions, in these words

- If `random` forages as well as the circuit, **the wiring is doing nothing**, and the page says so.
- If `scripted` forages as well as the circuit, **a measured circuit did not beat a hand-written rule**, and the page says so.
- If an ablation changes nothing, **that circuit is decoration**, and the page says DECORATION.
- If the Kenyon cells are not sparse on fresh seeds, the bar is RED: the gain was set on development seeds and did not hold.

## What is smaller than the brief asked, and why

- **64 ants, not hundreds, in the sealed run.** Eight arms x eight seeds x 12,000 frames on the CPU kernel is 64 runs of
  about two minutes each; at 512 ants it would be sixteen hours. The game runs 4,096 on the GPU; nothing here is claimed at that size.
- **The sealed numbers are the CPU kernel's.** The GPU shader is held to the kernel one frame at a time (`scripts/wgsl-gate.mjs`),
  and its long runs drift from the CPU's the way any two floating-point machines do.

## What the model is, said once

- The compass (16 wedges, local excitation, one global inhibitory unit, two shift populations) and the mushroom body
  (glomeruli, seven claws a cell, feedback inhibition, dopamine that only depresses) follow anatomy measured in the
  **fruit fly**; the path-integration layout follows the **bee** (Stone et al. 2017). Counts in the model are stated in
  `kernel/expand.mjs` next to nothing but what the kernel computes. **No ant connectome exists.**
- No single ant does everything this colony does: the desert ant that path-integrates lays no trail (Buehlmann et al. 2014);
  the trail's half-life is the Pharaoh's ant's (Jeanson et al. 2003).
- A desert ant reloading a learned feeder vector at the nest is measured (Knaden & Wehner 2006). How the insect stores it
  is not known: here the 16 memory columns are copied at the moment of grasp. That copy is this model's choice.
- The coordinator is not insect anatomy. It is the estate's cube coordinator (femto-cube), a reading of Gary W. Floyd's
  Guided Entropy Principle, and it is under test here like everything else.
