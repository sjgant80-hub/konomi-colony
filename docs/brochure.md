# Konomi Colony: for your team

**A learning system your people can watch think, on a laptop they already own. No server, no account, no upload.**

Konomi Colony · round 1 · sealed 2026-12-27, digest `55cabc79bde48d26` · live at https://sjgant80-hub.github.io/konomi-colony/ · code at https://github.com/sjgant80-hub/konomi-colony

## What it is

- **A glass ant farm you play.** Up to 4,096 ants, each with its own brain of 1,189 units and 20,832 connections: 85,327,872 connections computed every frame.
- **Real circuits, not particles.** A ring-attractor compass and a mushroom body, built from 42 sourced figures from the fly, bee and ant literature.
- **Yours.** Drop in any file: its bytes become the colony's starting synapses. Export the colony and load it anywhere.
- **Proved before it was shown.** 11 of 13 rulings came out as predicted. 4 rulings did not hold (2 of them were predicted not to); all 4 are on the page as failures.

## What each role gets

- **CEO.** A working picture of machine learning that needs no explanation: the colony gets better while you watch (38.6 → 56.5 grains per 1,000 frames).
- **CFO.** Nothing to rent: no server, no seat, no usage meter. The compute is the graphics chip already in the laptop.
- **COO.** Nothing to install or maintain: one web page, 266 KB, served from any static host or opened from a disk.
- **CTO.** 85,327,872 simulated synapses at 27 frames a second on an Intel Iris Xe laptop GPU (the browser reports it as "intel gen-12lp"). WebGPU compute, held to a mutation-gated CPU kernel value by value.
- **CISO.** The page was driven through 56 checks in Chrome: every request it makes goes to its own origin, none to anywhere else, and it runs with the network cut.
- **Research and teaching.** Cut the compass: the way home goes 1.86 → 15.80 BL, the smell memory stays (93 → 95 %). Cut the mushroom body: the smell memory goes 93 → 50 %, the way home stays (1.86 → 2.04 BL).

## What it replaces

| the usual way | here |
| --- | --- |
| a rented GPU server and an account to reach it | the graphics chip in the laptop |
| data uploaded to be processed | data read in the browser tab, sent nowhere |
| a build to install and keep patched | one static file |
| a vendor's word that it works | sealed predictions, named controls, a mutation gate you can re-run |

## The numbers behind it

| | |
| --- | --- |
| grain home per 1,000 frames | circuit 50.5 · scripted rule 6.0 · random wiring 1.8 |
| home-vector error | 1.86 BL at 16.6 BL from the nest · without the compass 15.80 |
| chose the rewarded smell | 93 % · learning off 56 % |
| mutation gate | 431 of 431 mutants killed, 19 kernels, none baselined |
| GPU held to the kernel | 3,116,280 values, worst gap 7.8e-6 |
| 1 brain | 105.4 frames a second (bar 60: MET) |
| 8 brains | 97.3 frames a second (bar 60: MET) |
| 64 brains | 98.2 frames a second (bar 60: MET) |
| 512 brains | 65.4 frames a second (bar 30: MET) |
| 4,096 brains | 26.6 frames a second (bar 10: MET) |

## Security and data

- **No account, no key, no cookie, no analytics.**
- **Nothing is uploaded.** A dropped file is read by the page and by nothing else.
- **Works offline** after the first visit: the page caches itself.
- **Open code**, MIT licence. Every vendored part is pinned by SHA-256.

## Roll-out

- **Day 1.** Send the link. That is the whole installation.
- **Air-gapped.** Copy the repository folder to any static web server or intranet share.
- **Needs** a browser with WebGPU for the large colonies (Chrome, Edge, recent Safari). Without it the same kernel runs 64 brains on the CPU.

## Ownership and exit

- **You hold everything**: the page, the code, your exported colonies (`.colony`), your run (CSV) and its receipt (JSON).
- **Support.** AI Native Solutions, through the repository's issue tracker; and the code itself: 431 gated decisions you can read.
- **No lock-in.** There is nothing to cancel.

## Straight answers

- **"Is it a real brain?"** Two real circuits, built from measured anatomy, with every figure sourced. No ant connectome exists, and the page says so.
- **"Does the proof hold?"** 11 of 13 rulings as predicted. `home-vector` VOID, `food-without-coordinator` VOID, `first-trail` VOID, `no-mushroom-body` UNSPARING, `shader-gate` RED: on the page, with causes.
- **"What if the GPU drops out mid-run?"** The colony is copied every 8 seconds, less often at the largest sizes: the game times each copy and gives it at most one part in 100 of the time, a minute apart at the most. In the walkthrough a destroyed device was replaced and the colony was back in 779 ms, bit for bit.
- **"Will it run on our machines?"** On an integrated laptop GPU: 1 brain 105 fps, 8 brains 97 fps, 64 brains 98 fps, 512 brains 65 fps, 4,096 brains 27 fps.

## The case for the board

- A learning system that runs where the data lives, on hardware already paid for.
- A standard of proof that survives an audit: predictions sealed first, controls named first, failures published.
- One page to deploy, nothing to operate, nothing to cancel.

## Credits

- Powered by the Konomi architecture, created by Thomas Frumkin.
- DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
- Built by Kar for AI Native Solutions. MIT licence.
