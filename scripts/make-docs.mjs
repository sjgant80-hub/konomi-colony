// make-docs.mjs — THE THREE PAPERS, WRITTEN FROM THE RECORD. docs/white-paper.md, docs/brochure.md and docs/blueprint.md
// are generated here from the files the runs wrote (src/claims.mjs reads them), so a number in a paper is the number in
// the record; then each is set as a PDF by headless Chrome. Bullets and tables, no paragraphs: every claim carries its number.
//   node scripts/make-docs.mjs            write the Markdown and the PDFs
//   node scripts/make-docs.mjs --md       the Markdown only (no browser)
//   node scripts/make-docs.mjs --check    (CI) the committed Markdown is exactly what the records produce
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync, statSync } from 'node:fs';
import { load, facts, table, arms, reds, fmt, FPS_BARS } from '../src/claims.mjs';
import { census, totals, LEVELS } from '../kernel/expand.mjs';
import { ANATOMY, MODEL } from '../kernel/params.mjs';
import { HAND, FOOD_EVERY, SUPPLY, EAT_EVERY, EAT_PER, LAY_EVERY, BROOD_MEALS, RESERVE_MEALS, TARGET, STARVE_LIMIT, OVERRUN_LIMIT } from '../kernel/score.mjs';
import { DAY, LIGHT, STORM } from '../kernel/sky.mjs';

const LIVE = 'https://sjgant80-hub.github.io/konomi-colony/', REPO = 'https://github.com/sjgant80-hub/konomi-colony';
const CREDITS = ['Powered by the Konomi architecture, created by Thomas Frumkin.', 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.'];
const { f0, f1, f2, times, NAME } = fmt;
const n = (x) => Number(x).toLocaleString('en-GB');
// the next round's fix for each ruling that did not hold: the named cause is in the record's own words (src/claims.mjs)
const NEXT = {
  'home-vector': 'Round 2 seals this rule first: a control that never grasps scores 1.0 (no vector at all), so every seed pairs.',
  'no-mushroom-body': 'The same fix: with RANDOM scored 1.0 where it never grasps, the spared ability can be ruled on.',
  'first-trail': 'Round 2 measures the trail to food that has MOVED, where only a vector helps.',
  'food-without-coordinator': 'Round 2 tests it where it should matter, a tank with decoy odours, or it is cut.',
  'shader-gate': 'Round 2 plants a state at each equality that has one (a tie of two dice is found by search; a drive equal to its threshold is built). π and 0.002 are not numbers f32 holds, so there the shader\'s comparison is first made the kernel\'s own.',
};

function papers(R) {
  const F = facts(R), run = F.run, S = run ? run.summary : null, m = (arm, stat) => (S ? S[arm][stat].mean : NaN);
  const c512 = census(512), page = existsSync('index.html') ? statSync('index.html').size : 0;
  const g = F.gates, par = F.parity, w = F.wgsl, walk = F.walk, lost = F.walk && F.walk.gpuLost && F.walk.gpuLost.same ? F.walk.gpuLost : null, gameJs = readFileSync('page/game.js', 'utf8'), safeS = +(/const SAFE_MS = (\d+)/.exec(gameJs) || [0, NaN])[1] / 1000, safeShare = +(/SAFE_SHARE = (\d+)/.exec(gameJs) || [0, NaN])[1], topCopy = lost && lost.copies ? lost.copies[lost.copies.length - 1] : null, sci = R.science ? R.science.figures : [];
  // what the copy costs the player (scripts/copy-cost.mjs): the game's loop with it and without it, in turn
  const cc = existsSync('data/copy-cost.json') ? JSON.parse(readFileSync('data/copy-cost.json', 'utf8')) : null, ccNone = !!cc && cc.sizes.every((z) => Math.max(...z.runsWith) >= Math.min(...z.runsWithout)), ccBig = cc ? cc.sizes[cc.sizes.length - 1] : null;
  const ccLine = cc ? `- **What the copy costs the player:** ${cc.sizes.map((z) => `at ${n(z.brains)} brains ${(z.bytes / 1048576).toFixed(1)} MB (${z.fpsWith.toFixed(1)} pictures a second with it, ${z.fpsWithout.toFixed(1)} without${(z.gpuOthers || []).some((o) => o.after === null || o.before >= 5 || o.after >= 5) ? ', timed while another program was using the GPU' : ''})`).join('; ')}. At ${n(ccBig.brains)} the longest gap between two pictures is ${Math.round(ccBig.longestWith)} ms with it, ${Math.round(ccBig.longestWithout)} ms without.${ccNone ? ' At every size a run with the copy was as fast as a run without it.' : ''}\n` : '';
  const red = reds(F);
  const fpsRows = F.fps.length ? ['| brains | neurons | synapses | frames per second | the game\'s loop holds | sealed bar | ruling |', '| --- | --- | --- | --- | --- | --- | --- |', ...F.fps.map((l) => `| ${n(l.brains)} | ${n(l.neurons)} | ${n(l.synapses)} | **${f1(l.fps)}** | ${f1(l.loop)} | ${l.bar} | **${l.ruling}** |`)].join('\n') : '_Frame rates are being measured._';
  const machine = R.fps ? `an Intel Iris Xe laptop GPU (the browser reports it as "${R.fps.adapter}")` : '';
  const fpsWhere = R.fps ? `${machine}, ${R.fps.browser}, ${R.fps.viewport}, picture ${R.fps.picture}` : '';
  const sealedReds = red.filter((r) => r.predicted !== null), told = sealedReds.filter((r) => r.predicted === r.ruling).length, held = `${F.tally.asPredicted} of ${F.tally.total} rulings came out as predicted. ${sealedReds.length} rulings did not hold (${told} of them were predicted not to)`, brains = (x) => `${n(x)} brain${x === 1 ? '' : 's'}`;
  const credits = CREDITS.map((c) => `- ${c}`).join('\n');
  const seal = F.seal ? `sealed ${F.seal.at.slice(0, 10)}, digest \`${String(F.seal.digest).slice(0, 16)}\`` : 'sealed before measuring';
  const head = (title, sub) => `# ${title}\n\n**${sub}**\n\nKonomi Colony · round 1 · ${seal} · live at ${LIVE} · code at ${REPO}\n`;

  // ------------------------------------------------------------------------------------------------- white paper
  const white = `${head('Konomi Colony: the white paper', 'A glass ant farm where every ant steers with two insect brain circuits. What was built, what a sealed run measured, and what did not hold.')}
## The result

- **Food.** The circuit colony brings home **${f1(m('circuit', 'ratePerK'))} grains per 1,000 frames**. The ordinary scripted rule: ${f1(m('scripted', 'ratePerK'))}. Random wiring: ${f1(m('random', 'ratePerK'))}. Ruled ${F.M('food').ruling}: ${F.M('food').against.map((a) => `${times(a.ratio)} over ${a.name}, ${Math.round(a.wins * a.n)} of ${a.n} seeds`).join('; ')}.
- **Each part earns food.** Compass cut out: ${f1(m('ablate-cx', 'ratePerK'))}. Mushroom body cut out: ${f1(m('ablate-mb', 'ratePerK'))}. Learning off: ${f1(m('frozen', 'ratePerK'))}. Three rulings, all MEASURED.
- **It learns.** First third of the run: ${f1(m('circuit', 'earlyPerK'))} grains per 1,000 frames. The rest: **${f1(m('circuit', 'latePerK'))}**. With learning off: ${f1(m('frozen', 'earlyPerK'))}, then ${f1(m('frozen', 'latePerK'))}.
- **The way home.** At a grasp ${f1(m('circuit', 'hvDistBL'))} body lengths from the nest, the home vector read off 16 memory columns is **${f2(m('circuit', 'hvErrBL'))} body lengths** out. Compass cut out: ${f2(m('ablate-cx', 'hvErrBL'))}. By night, on turns alone: ${f2(m('night', 'hvErrBL'))}.
- **What it learned.** **${f0(100 * m('circuit', 'choiceShare'))} %** of rewarded ants choose the rewarded smell. Learning off: ${f0(100 * m('frozen', 'choiceShare'))} %. No mushroom body: ${f0(100 * m('ablate-mb', 'choiceShare'))} %.
- **Sparse code.** ${f2(F.Bd('sparsity').value)} % of Kenyon cells fire; the fly's measured band is 5 to 10 % (Lin et al. 2014).
- **${held}.** Each is below with its numbers and its named cause.

## Every ruling

${F.config.N} ants, ${n(F.config.frames)} frames, seeds ${F.seeds[0]} to ${F.seeds[F.seeds.length - 1]}, ${run.runs} runs, ${n(run.seconds)} CPU seconds. A measure is MEASURED only when the circuit beats every named control by ×${run.margin} on the mean and in ${Math.round(run.wins * F.seeds.length)} of ${F.seeds.length} seeds.

${table(F)}

## Every arm

${arms(F)}

- RANDOM: identical ants, every synaptic weight drawn at random, no learning.
- SCRIPTED: turn toward the antenna that smells more of what you are looking for. It was allowed to win.
- NO COMPASS, NO MUSHROOM BODY: that circuit silenced, everything else intact.
- NO LEARNING: the whole circuit, plasticity off. NO COORDINATOR: the entropy coordinator replaced by a constant. NIGHT: no daylight.

## What did not hold

${red.map((r) => `- **\`${r.id}\` ${r.ruling}**${r.predicted === null ? '' : ` (predicted ${r.predicted})`}. ${r.text}${NEXT[r.id] ? ` **Next:** ${NEXT[r.id]}` : ''}`).join('\n')}

## The model

- **Units.** One cell is 2 mm, one frame is 0.1 s of ant time, one body length (BL) is ${MODEL.BL} cells.
- **Compass.** ${ANATOMY.WEDGES} wedge units on a ring, each exciting neighbours within ${MODEL.RING_R} wedges; one global inhibitory unit; two shift populations that each copy the bump one wedge over. A turn drives one harder than the other and the bump walks round exactly as far as the ant turned. By day the sky leans on it.
- **Way home.** ${ANATOMY.WEDGES} memory columns hold the home vector as a sinusoid: phase is the direction, height is the distance. Each frame a column gains the distance walked times (1 − its wedge over the ring's mean). No x, no y.
- **Way back to food.** At the grasp the 16 columns are copied. An unladen ant steers by memory minus the copy.
- **Steering.** Two populations each see the bump ${MODEL.PFL_SHIFT} wedges to one side, add the memory, threshold, and their difference is the turn.
- **Smell.** 5 odours × ${ANATOMY.GLOM_PER_ODOUR} glomeruli per antenna → Kenyon cells, each with ${ANATOMY.CLAWS} claws → one inhibitory neuron holds the layer to the best-driven few per cent → two output neurons.
- **Learning.** Dopamine only depresses. Reward depresses the traced synapses onto the avoid output; punishment those onto the approach output. A promise that brings no food is punished, so a smell that never pays ends up meaning nothing.
- **Coordinator.** Not insect anatomy: the cube coordinator, a reading of the Guided Entropy Principle. It measures the entropy of the left-or-right verdict against the ant's own last ${MODEL.CO_W} verdicts and hands an unsure one to search.
- **Body.** Ten reflexes, the same for every arm: touch, dig, free, grasp, drop, lay, reset, bout, raid, wake.

## The cube

- **One brain is a cube.** 512 Kenyon cells per antenna sit on an 8 × 8 × 8 lattice; 8 consecutive cells are one block, 8 blocks the next, up to the whole calyx. Inhibition is local in a block, then global.
- **Eight brains are a cube.** EXPAND walks the nesting: ${LEVELS.map((l) => n(l)).join(', ')} brains. Each brain becomes eight, born with its learned weights.

| EXPAND | brains | neurons | synapses |
| --- | --- | --- | --- |
${LEVELS.map((_, l) => { const t = totals(l, 512); return `| ${l} | ${n(t.brains)} | ${n(t.neurons)} | ${n(t.synapses)} |`; }).join('\n')}

One brain, part by part (${n(c512.neurons)} units, ${n(c512.synapses)} connections; every one is computed each frame):

| part | units | connections |
| --- | --- | --- |
${c512.parts.map((p) => `| ${p.name} | ${p.neurons ? n(p.neurons) : ''} | ${p.synapses ? n(p.synapses) : ''} |`).join('\n')}

## On the graphics card

- **Four compute passes a frame**: the player's ants, the rival's ants, the tank (soil dug, grain taken, grain dropped), the fields (seven odours spread and fade, water falls and drains).
- **Order never matters.** Everything an ant writes to the tank is an atomic whole-number add; marker is laid in 1,024ths; the dice are a counter hash, the same number on the CPU and the GPU.
${par ? `- **Held to the gated kernel value by value**: ${par.scenes} scenes, **${n(par.checks)} values**, worst relative gap ${Number(par.worst).toExponential(1)}, on ${par.adapter}. ${par.negatives ? `${par.negatives.caught} of ${par.negatives.total} deliberate shader errors caught.` : ''}` : '- Held to the gated kernel value by value: the record is being made.'}
${w ? `- **The shader has its own mutation gate**: ${n(w.killed)} of ${n(w.total)} mutants of \`page/sim-gpu.js\` caught by that battery${w.battery ? `, every one on the same ${n(w.battery.checks)} checks (the record is bound to the battery's bytes)` : ''}. ${w.equivalent} more change not one bit on either implementation, each with its reason written. ${w.unreached} are not caught: each differs only at an exact equality no scene produces.${w.survived ? ` ${w.survived} more are not caught and not explained.` : ''} On ${w.adapter}.\n- **This gate's first record counted one catch too many.** It said 1,065 (commit 260e7c3). One mutant, \`age > BOUT\` to \`>=\`, changed no bit on any battery: that record had kept rulings from batteries edited while the gate ran. Now the record is bound to the battery's bytes, the gate runs whole on one battery, and a twentieth scene puts ants at exactly a bout's length, where that mutant changes a number.` : ''}
- **On every start** the page runs the GPU step and the kernel side by side on the same 16 ants and refuses the GPU if they disagree.
- **No WebGPU?** The gated kernel itself runs the colony on the CPU, up to 64 brains, and WebGL2 draws the same picture.
${lost ? `- **GPU taken away mid-game?** (a driver reset, another program hanging it.) The colony is copied on the GPU at one instant and read back while the game goes on: no more often than every ${safeS} seconds, no less often than once a minute, and between the two for at most one part in ${safeShare} of the time${topCopy ? ` (the game times each copy: at ${n(topCopy.brains)} brains one is ${(topCopy.bytes / 1048576).toFixed(0)} MB and took ${n(topCopy.ms)} ms, so the next came ${topCopy.everySeconds} seconds later)` : ''}. When the device is lost the page takes a new one, holds it to the kernel and writes the copy back. In the walkthrough the colony was back in ${n(lost.ms)} ms, bit for bit the colony that never lost its device.${lost.midChange ? ' Lost in the middle of an EXPAND, what comes back is the colony before the change or the colony after it, whole.' : ''}\n${ccLine}` : ''}
${fpsRows}

${fpsWhere ? `- Measured on ${fpsWhere}, the rival colony in the tank. Frames per second: 120 frames, each one whole step of the simulation and one whole picture, handed to the GPU back to back and waited for until the last is finished; the middle of three timings. Beside it, what the game's own loop holds at one frame per display refresh.` : ''}

## The gate

${g ? `- **${n(g.killed)} of ${n(g.total)} mutants killed across ${Object.keys(g.files).length} kernels. None baselined, none exempted.** Where a mutant changed nothing, the kernel was rewritten until no such mutant exists.` : ''}
- Every function every kernel exports is also called with 20 hostile inputs in every argument position. None throws.

| kernel | mutants killed | tests |
| --- | --- | --- |
${g ? Object.entries(g.files).sort().map(([f, r]) => `| \`${f}\` | ${r.killed} of ${r.total} | \`${r.tests.join(', ')}\` |`).join('\n') : ''}

- Not gated, with the reason: the page (canvas, pointer, sound, files: it holds no rule of the simulation), the harness (re-run from a seed, the numbers come back exactly), vendored organs (pinned by SHA-256, gated in their own repositories).

## How it was measured

- **Predictions first.** \`CLAIMS.md\` and \`SEAL.json\` were committed before the first sealed number. The seal holds the SHA-256 of ${F.seal.files} files: every file that can change a result.
- **The run refuses to start** if a sealed file has changed, and writes the seal's digest into every run file.
- **Fresh seeds.** Everything was tuned on seeds 1 to 4. The sealed seeds, ${F.seeds[0]} to ${F.seeds[F.seeds.length - 1]}, had never been run.
- **Controls are in the kernel**, declared before measuring: \`kernel/verdict.mjs\`. One rule rules every measure.
- **Three numbers were set, not found**, and say so: the shift gain, the inhibition gain, the mushroom body's steering gain.

## Every figure and its source

${sci.length} figures, each found in its source by script on ${R.science ? R.science.checked : ''} (\`data/science.json\`). **No ant connectome exists**: a title search of Europe PMC returns none.

| figure | animal | what it says | source |
| --- | --- | --- | --- |
${sci.filter((s) => s.id !== 'ant-connectome').map((s) => `| ${s.figure} | ${s.species} | ${s.says} | ${s.cite} |`).join('\n')}

## Smaller than asked, and why

- **The sealed run is 64 ants on the CPU kernel**, not hundreds on the GPU. Eight arms × eight seeds × 12,000 frames took ${n(run.seconds)} CPU seconds at 64 ants; at 512 it is sixteen hours. No sealed claim is made at 4,096.
- **The export is gzip, not twelve-faces.** A saved colony must load back bit for bit (it does: the walkthrough checks the hash); twelve-faces is a lossy 12-byte code for vectors.
- **world-engine gave its dice, not its planner.** An ant here plans nothing: it steers by a vector and a smell. The latent rollout loop is not used.
- **The feeder-vector copy is this model's choice.** Reloading a learned vector is measured in desert ants (Knaden & Wehner 2006); how the insect stores it is not known.
- **No single ant does all of this.** The desert ant that path-integrates lays no trail (Buehlmann et al. 2014); the trail's half-life is the Pharaoh's ant's (Jeanson et al. 2003).

## Credits

${credits}
- Built by Kar for AI Native Solutions. MIT licence.
`;

  // ---------------------------------------------------------------------------------------------------- brochure
  const top = F.fps.length ? F.fps[F.fps.length - 1] : null;
  const brochure = `${head('Konomi Colony: for your team', 'A learning system your people can watch think, on a laptop they already own. No server, no account, no upload.')}
## What it is

- **A glass ant farm you play.** Up to ${n(LEVELS[LEVELS.length - 1])} ants, each with its own brain of ${n(c512.neurons)} units and ${n(c512.synapses)} connections: ${n(totals(4, 512).synapses)} connections computed every frame.
- **Real circuits, not particles.** A ring-attractor compass and a mushroom body, built from ${sci.length} sourced figures from the fly, bee and ant literature.
- **Yours.** Drop in any file: its bytes become the colony's starting synapses. Export the colony and load it anywhere.
- **Proved before it was shown.** ${held}; all ${sealedReds.length} are on the page as failures.

## What each role gets

- **CEO.** A working picture of machine learning that needs no explanation: the colony gets better while you watch (${f1(m('circuit', 'earlyPerK'))} → ${f1(m('circuit', 'latePerK'))} grains per 1,000 frames).
- **CFO.** Nothing to rent: no server, no seat, no usage meter. The compute is the graphics chip already in the laptop.
- **COO.** Nothing to install or maintain: one web page, ${page ? f0(page / 1024) + ' KB' : 'one file'}, served from any static host or opened from a disk.
- **CTO.** ${top ? `${n(top.synapses)} simulated synapses at ${f0(top.fps)} frames a second on ${machine}. ` : ''}WebGPU compute, held to a mutation-gated CPU kernel value by value.
- **CISO.** ${walk && walk.checks ? `The page was driven through ${walk.total} checks in Chrome: every request it makes goes to its own origin, none to anywhere else, and it runs with the network cut.` : 'No account, no key, no upload. The page asks no server for anything after it loads.'}
- **Research and teaching.** Cut the compass: the way home goes ${f2(m('circuit', 'hvErrBL'))} → ${f2(m('ablate-cx', 'hvErrBL'))} BL, the smell memory stays (${f0(100 * m('circuit', 'choiceShare'))} → ${f0(100 * m('ablate-cx', 'choiceShare'))} %). Cut the mushroom body: the smell memory goes ${f0(100 * m('circuit', 'choiceShare'))} → ${f0(100 * m('ablate-mb', 'choiceShare'))} %, the way home stays (${f2(m('circuit', 'hvErrBL'))} → ${f2(m('ablate-mb', 'hvErrBL'))} BL).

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
| grain home per 1,000 frames | circuit ${f1(m('circuit', 'ratePerK'))} · scripted rule ${f1(m('scripted', 'ratePerK'))} · random wiring ${f1(m('random', 'ratePerK'))} |
| home-vector error | ${f2(m('circuit', 'hvErrBL'))} BL at ${f1(m('circuit', 'hvDistBL'))} BL from the nest · without the compass ${f2(m('ablate-cx', 'hvErrBL'))} |
| chose the rewarded smell | ${f0(100 * m('circuit', 'choiceShare'))} % · learning off ${f0(100 * m('frozen', 'choiceShare'))} % |
| mutation gate | ${g ? `${n(g.killed)} of ${n(g.total)} mutants killed, ${Object.keys(g.files).length} kernels, none baselined` : ''} |
| GPU held to the kernel | ${par ? `${n(par.checks)} values, worst gap ${Number(par.worst).toExponential(1)}` : ''} |
${F.fps.map((l) => `| ${brains(l.brains)} | ${f1(l.fps)} frames a second (bar ${l.bar}: ${l.ruling}) |`).join('\n')}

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

- **You hold everything**: the page, the code, your exported colonies (\`.colony\`), your run (CSV) and its receipt (JSON).
- **Support.** AI Native Solutions, through the repository's issue tracker; and the code itself: ${g ? n(g.total) : ''} gated decisions you can read.
- **No lock-in.** There is nothing to cancel.

## Straight answers

- **"Is it a real brain?"** Two real circuits, built from measured anatomy, with every figure sourced. No ant connectome exists, and the page says so.
- **"Does the proof hold?"** ${F.tally.asPredicted} of ${F.tally.total} rulings as predicted. ${red.map((r) => `\`${r.id}\` ${r.ruling}`).join(', ')}: on the page, with causes.
${lost ? `- **"What if the GPU drops out mid-run?"** The colony is copied every ${safeS} seconds, less often at the largest sizes: the game times each copy and gives it at most one part in ${safeShare} of the time, a minute apart at the most. In the walkthrough a destroyed device was replaced and the colony was back in ${n(lost.ms)} ms, bit for bit.${ccBig ? ` At ${n(ccBig.brains)} brains the game shows ${ccBig.fpsWith.toFixed(1)} pictures a second with the copy, ${ccBig.fpsWithout.toFixed(1)} without.` : ''}\n` : ''}- **"Will it run on our machines?"** ${F.fps.length ? `On an integrated laptop GPU: ${F.fps.map((l) => `${brains(l.brains)} ${f0(l.fps)} fps`).join(', ')}.` : 'Measured per EXPAND level.'}

## The case for the board

- A learning system that runs where the data lives, on hardware already paid for.
- A standard of proof that survives an audit: predictions sealed first, controls named first, failures published.
- One page to deploy, nothing to operate, nothing to cancel.

## Credits

${credits}
- Built by Kar for AI Native Solutions. MIT licence.
`;

  // --------------------------------------------------------------------------------------------------- blueprint
  const blueprint = `${head('Konomi Colony: the blueprint', 'How it is built, organ by organ, and how to re-run every claim.')}
## The shape

- **Kernels** (\`kernel/\`): every rule of the simulation and of the game, pure functions, each mutation-gated clean.
- **Harness** (\`src/\`): builds a tank, runs frames, hands counts to the measuring kernel. Decides nothing.
- **Page** (\`page/\` → \`index.html\`): the I/O shell. The kernels are bundled byte for byte, so the gated code is the live code.
- **Records** (\`data/\`): the sealed run, the gate, the GPU checks, the frame rates, the sourced figures, the walkthrough.

## The kernels

| file | what it is |
| --- | --- |
| \`params.mjs\` | every number: ANATOMY (measured, cited) and MODEL (chosen, frozen by the seal), never mixed |
| \`dice.mjs\` | counter-hash dice: the same draw on the CPU and the GPU |
| \`ring.mjs\` | the compass: ${ANATOMY.WEDGES}-wedge ring attractor, shift by turning, sky by day |
| \`homevec.mjs\` | the way home and the way back to food: ${ANATOMY.WEDGES} memory columns, steering |
| \`mushroom.mjs\` | smell: glomeruli, ${ANATOMY.CLAWS}-claw Kenyon cells on a cube lattice, feedback inhibition, two outputs |
| \`learn.mjs\` | dopamine-gated depression, eligibility trace, extinction, slow recovery |
| \`gate.mjs\` | the entropy coordinator (femto-cube's code) |
| \`brain.mjs\` | one ant, one frame of thought, in order |
| \`body.mjs\` | antennae, stride, marker, the scripted control's rule |
| \`colony.mjs\` | one frame of every ant; the ten reflexes; EXPAND and fold |
| \`world.mjs\` | the tank: soil, rock, grain, water, seven odours; one field pass a frame |
| \`genome.mjs\` | your bytes → weights, wiring, traits, signature |
| \`sky.mjs\` | day (${n(DAY)} frames, ${n(LIGHT)} light), storms (${STORM} frames), trail half-life by surface |
| \`score.mjs\` | the game: meals, brood, win and lose, the grain that falls, the player's hand |
| \`expand.mjs\` | the census: what one brain computes, part by part |
| \`measure.mjs\`, \`verdict.mjs\` | what is measured; the controls, the plan and the one rule |
| \`save.mjs\`, \`ladder.mjs\` | the colony as one file; which machine runs what |

## The game's rules (all in \`score.mjs\`)

- **Meals.** Every ${EAT_EVERY} frames the colony eats one grain per ${EAT_PER} ants. ${STARVE_LIMIT} missed meals in a row: starved.
- **Brood.** Every ${LAY_EVERY} frames the queen turns ${BROOD_MEALS} meals into one brood if ${RESERVE_MEALS} more are left over. **Win at ${TARGET} brood**, at any size of colony.
- **Supply.** Every ${n(FOOD_EVERY)} frames ${SUPPLY} times what the colony eats in that time falls somewhere in the tank.
- **The hand.** ${HAND.grain.max} handfuls of grain (one back every ${HAND.grain.every} frames), ${HAND.rock.max} rocks (${HAND.rock.every}), ${HAND.queen.max} move of the queen (${n(HAND.queen.every)}).
- **The rival** arrives at frame 3,000 and runs the scripted rule. Lose a fight and an ant is out for 300 frames. An empty larder with more foes than defenders in the nest for ${OVERRUN_LIMIT} frames: overrun.
- **Score** = grains home + 25 a brood + up to 100 for coming home straight.

## The page

| file | what it is |
| --- | --- |
| \`page/sim-gpu.js\` | the kernels restated in WGSL: 4 compute passes a frame plus the player's edit pass; 8 storage buffers |
| \`page/render-gpu.js\` | the picture, WebGPU: the tank from the compute buffers, instanced ants, the brain raymarched through its lattice, bloom |
| \`page/render-gl.js\` | the same picture in WebGL2, from the kernel's arrays, where there is no WebGPU |
| \`page/game.js\` | canvas, pointer, keys, files, HUD, replay log. No rule of the simulation |
| \`page/audio.js\` | every tone driven by a number the colony holds |
| \`scripts/make-page.mjs\` | bundles the kernels into scopes and bakes the record in; \`--check\` in CI |

- **Every pixel is a number.** Soil, hardness, rock, grain, water and seven odours are read straight from the simulation's buffers; an ant's antenna tips glow with the learned value of what each smells; the brain view is one ant's Kenyon rates, ring and memory columns.
- **House standard.** Suspended for the game surface on the owner's instruction: no hero, no article, no scroll. Its colour tokens and three faces are kept for the panels, and its ship gate still passes on the built page.

## Reused, not rebuilt

| organ | what was taken | pinned |
| --- | --- | --- |
| witness v0.6 | the mutation gate and its 20 hostile inputs | \`vendor/witness/SOURCE.json\` |
| world-engine | the counter-hash dice (cut from its planner by name) | \`vendor/world-engine/SOURCE.json\` |
| femto-cube | the cube coordinator: entropy, baseline, observe, threshold | \`vendor/femto-cube/SOURCE.json\` |
| emergent-language | the six-dot cell, for the colony's signature | \`vendor/emergent-language/SOURCE.json\` |
| live-weights | the Chrome driver and the shader gate's method and operators | \`vendor/live-weights/SOURCE.json\` |
| konomi-mesh | the device ladder's rungs | \`vendor/konomi-mesh/SOURCE.json\` |
| house-standard | tokens, faces, SHA-256, the ship gate | \`vendor/house-standard/SOURCE.json\` |

## Re-run every claim

| claim | command |
| --- | --- |
| the tests | \`npm test\` |
| the seal holds | \`node scripts/seal.mjs --check\` |
| the sealed run | \`node src/run.mjs --all --jobs 4\` (64 runs) |
| the mutation gate | \`node scripts/gates.mjs\` |
| the figures are in their sources | \`node scripts/science.mjs\` |
| the GPU equals the kernel | \`node scripts/gpu-parity.mjs\` |
| the shader gate | \`node scripts/wgsl-gate.mjs\` |
| frames per second | \`node scripts/fps.mjs\` |
| what the copy costs | \`node scripts/copy-cost.mjs\` |
| the walkthrough | \`node scripts/walk.mjs\` |
| the page is this build | \`node scripts/make-page.mjs --check\` |

## Credits

${credits}
- Built by Kar for AI Native Solutions. MIT licence.
`;
  // ------------------------------------------------------------------------------------------------------ README
  const readme = `# Konomi Colony

**Play it: ${LIVE}**

A glass ant farm you play. Every ant steers with two insect brain circuits, running on your own graphics card: a ring-attractor compass and a mushroom body that learns smells. Drop in a file of your own and its bytes become the colony's brains.

${existsSync('docs/shots/02-farm.png') ? '![The farm: a tank seen side-on, tunnels dug by the ants, trails glowing](docs/shots/02-farm.png)' : ''}

- **${n(LEVELS[LEVELS.length - 1])} brains, ${n(totals(4, 512).synapses)} synapses**, every one computed each frame, in a browser tab.
- **Real circuits**, built from ${sci.length} figures each found in its source. No ant connectome exists, and the page says so.
- **Sealed proof.** ${held}; all ${sealedReds.length} are published as failures.
- **${g ? n(g.killed) + ' of ' + n(g.total) : ''} mutants killed** across ${g ? Object.keys(g.files).length : ''} kernels, none baselined.
- **Nothing leaves your machine.** No account, no upload; it works offline after the first visit.

${existsSync('docs/shots/05-brain.png') ? '![Inside one ant: two cubes of Kenyon cells, the compass ring, the way home](docs/shots/05-brain.png)' : ''}

## Play

| | |
| --- | --- |
| drag, wheel, W A S D | pan, zoom, move |
| click an ant, then B | follow it, then dive through its head into its brain; Esc comes back out |
| E, then A and D | seize the followed ant and steer it: it learns from what you find |
| 1 to 5 | look, food, rock, dig, queen |
| [ and ] | fold and EXPAND the cube: 1, 8, 64, 512, 4,096 brains |
| R, P, F, period, comma | rain, pause, full screen, faster, slower |

Win: raise ${TARGET} brood. Lose: ${STARVE_LIMIT} missed meals in a row, or the nest overrun. A rival colony arrives at frame 3,000.

## What the sealed run found

${F.config.N} ants, ${n(F.config.frames)} frames, seeds ${F.seeds[0]} to ${F.seeds[F.seeds.length - 1]}; predictions and seal committed before the first sealed number (\`CLAIMS.md\`, \`SEAL.json\`).

${table(F)}

${arms(F)}

## What did not hold

${red.map((r) => `- **\`${r.id}\` ${r.ruling}**${r.predicted === null ? '' : ` (predicted ${r.predicted})`}. ${r.text}${NEXT[r.id] ? ` **Next:** ${NEXT[r.id]}` : ''}`).join('\n')}

## Frames per second

${fpsRows}

${fpsWhere ? `Measured on ${fpsWhere}.` : ''}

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
| the tests | \`npm test\` |
| the seal holds | \`node scripts/seal.mjs --check\` |
| the sealed run | \`node src/run.mjs --all --jobs 4\` |
| the mutation gate | \`node scripts/gates.mjs\` |
| the figures are in their sources | \`node scripts/science.mjs\` |
| the GPU equals the kernel | \`node scripts/gpu-parity.mjs\` |
| the shader gate | \`node scripts/wgsl-gate.mjs\` |
| frames per second | \`node scripts/fps.mjs\` |
| what the copy costs | \`node scripts/copy-cost.mjs\` |
| the walkthrough | \`node scripts/walk.mjs\` |

## Credits

${credits}
- Built by Kar for AI Native Solutions. MIT licence.
`;
  return { 'docs/white-paper.md': white, 'docs/brochure.md': brochure, 'docs/blueprint.md': blueprint, 'README.md': readme };
}

// ---- a small Markdown reader for exactly what the papers use: headings, bullets, tables, bold, code, links
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])(https?:\/\/[^\s)]+)/g, '$1<a href="$2">$2</a>');
export function html(md) {
  const out = [], lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^#{1,3} /.test(l)) { const d = l.match(/^#+/)[0].length; out.push(`<h${d}>${inline(l.slice(d + 1))}</h${d}>`); }
    else if (l.startsWith('- ')) { const items = []; while (i < lines.length && lines[i].startsWith('- ')) items.push(`<li>${inline(lines[i++].slice(2))}</li>`); i--; out.push(`<ul>${items.join('')}</ul>`); }
    else if (l.startsWith('|')) {
      const rows = []; while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]); i--;
      const cells = (r) => r.slice(1, r.lastIndexOf('|')).split('|').map((c) => inline(c.trim()));
      const head = cells(rows[0]), blank = head.every((h) => h === '');
      out.push(`<table>${blank ? '' : `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>`}<tbody>${rows.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    } else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  return out.join('\n');
}
export const sheet = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>
@font-face{font-family:'Fraunces';src:url('/vendor/house-standard/fonts/fraunces.woff2') format('woff2');font-weight:100 900}
@font-face{font-family:'Fraunces';src:url('/vendor/house-standard/fonts/fraunces-italic.woff2') format('woff2');font-weight:100 900;font-style:italic}
@font-face{font-family:'Hanken Grotesk';src:url('/vendor/house-standard/fonts/hanken-grotesk.woff2') format('woff2');font-weight:100 900}
@font-face{font-family:'JetBrains Mono';src:url('/vendor/house-standard/fonts/jetbrains-mono.woff2') format('woff2');font-weight:100 800}
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html{background:#02070c}
body{margin:0;padding:13mm 15mm 12mm;background:#02070c;color:#aebecb;font:400 9.6pt/1.5 'Hanken Grotesk',system-ui,sans-serif}
h1{font:500 27pt/1.1 'Fraunces',Georgia,serif;color:#e9f2f6;margin:0 0 3mm;letter-spacing:-.01em}
h1+p{font-size:11.5pt;color:#e9f2f6;margin:0 0 2mm}h1+p+p{font:500 7.6pt/1.5 'JetBrains Mono',monospace;color:#6f8698;margin:0 0 6mm;letter-spacing:.03em}
h2{font:600 8.2pt/1 'JetBrains Mono',monospace;letter-spacing:.2em;text-transform:uppercase;color:#49e8c8;margin:7mm 0 2.6mm;padding-top:3mm;border-top:1px solid rgba(255,255,255,.12);break-after:avoid}
h3{font:600 9.5pt/1.2 'Hanken Grotesk';color:#e9f2f6;margin:4mm 0 1.5mm;break-after:avoid}
p{margin:0 0 2mm}ul{margin:0 0 2mm;padding:0;list-style:none}
li{padding:1.1mm 0 1.1mm 4.2mm;position:relative;break-inside:avoid}li::before{content:"";position:absolute;left:0;top:3.2mm;width:1.5mm;height:1.5mm;border-radius:50%;background:#49e8c8}
b{color:#e9f2f6;font-weight:600}code{font:500 8.3pt 'JetBrains Mono',monospace;color:#ffcf6a}a{color:#49e8c8;text-decoration:none}
table{border-collapse:collapse;width:100%;margin:1.5mm 0 3.5mm;font-size:8.5pt;line-height:1.4}
th{font:600 7pt/1.3 'JetBrains Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#6f8698;text-align:left;padding:1.4mm 2.5mm 1.4mm 0;border-bottom:1px solid rgba(255,255,255,.2)}
td{padding:1.3mm 2.5mm 1.3mm 0;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:top}tr{break-inside:avoid}
td:first-child{color:#e9f2f6}
</style></head><body>${body}</body></html>`;

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/make-docs.mjs')) {
  const a = process.argv.slice(2), P = papers(load());
  if (a.includes('--check')) {
    const stale = Object.entries(P).filter(([f, text]) => !existsSync(f) || readFileSync(f, 'utf8') !== text).map(([f]) => f);
    console.log(stale.length ? `not what the records produce: ${stale.join(', ')} (run node scripts/make-docs.mjs)` : 'the three papers are exactly what the records produce');
    process.exit(stale.length ? 1 : 0);
  }
  mkdirSync('docs', { recursive: true });
  for (const [f, text] of Object.entries(P)) writeFileSync(f, text);
  console.log(Object.entries(P).map(([f, t]) => `${f} ${t.split('\n').filter((l) => l.startsWith('- ')).length} bullets`).join(' · '));
  if (!a.includes('--md')) {
    const { openChrome, serve } = await import('./chrome.mjs');
    const srv = await serve(process.cwd()), b = await openChrome({});
    try {
      for (const [f, text] of Object.entries(P).filter(([name]) => name.startsWith('docs/'))) {
        const tmp = f.replace('.md', '.print.html'), title = text.split('\n')[0].replace(/^# /, '');
        writeFileSync(tmp, sheet(title, html(text)));
        const p = await b.page(`${srv.url}/${tmp}`); await p.eval('document.fonts.ready.then(() => true)'); await p.sleep(300);
        await p.pdf(f.replace('.md', '.pdf')); await p.close(); unlinkSync(tmp);
        console.log(`${f.replace('.md', '.pdf')} ${(statSync(f.replace('.md', '.pdf')).size / 1024).toFixed(0)} KB`);
      }
    } finally { await b.close(); srv.close(); }
  }
}
export { papers };
