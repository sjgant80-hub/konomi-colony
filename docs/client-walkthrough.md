# Konomi Colony: the walkthrough

**A prospective client opens the page cold. What each one tried, what was missing, and what was done about it.**

Two parts. The mechanical part is `scripts/walk.mjs`: Chrome drives the page and checks every result against the
simulation's own state (`data/walkthrough.json`: 53 checks on the build, 52 on the live URL). The part below is the
read-through, role by role, on 2026-12-28, with every gap that was found and its fix.

## Player (opens it for fun)

- **Gap: an unattended colony won the game in 4,300 frames.** Fix: a brood costs three meals, the target is ten brood at any size, twice what the colony eats falls every 1,500 frames, the queen keeps two meals in reserve. Unattended it now takes 11,000 to 30,000 frames, with raids and missed meals on the way.
- **Gap: nothing said what to do after the first key.** Fix: one line after 3.6 seconds, "raise 10 brood · K shows the keys".
- **Gap: the brain of the followed ant was dark when the ant smelled nothing.** Fix: until the player picks one, the glass follows an ant that is carrying grain or has found the most.
- **Gap: trails burned out to white at 512 ants.** Fix: an odour's light rises one step per doubling, so a faint trail and a busy one both read.

## CTO

- **Asked: does 85 million synapses really run on a laptop?** Answer on the PROOF panel: 31 frames a second at 4,096 brains, measured, beside its sealed bar.
- **Gap: 41 frames a second at 64 brains, where 60 was promised.** Cause found: backdrop blurs on the HUD over a canvas that redraws every frame. Removed: 60.
- **Gap: frame rate fell on large screens.** Fix: the picture steps down one setting before the frame rate falls, unless the player chose a setting.
- **Asked: is the GPU doing what the tested code does?** Answer: held to the gated kernel on 2,638,604 values, and re-checked on 16 ants at every start.

## CISO

- **Asked: what leaves the machine?** Answer, counted: 7 requests on load, all to the page's own origin; none during play; none to anywhere else.
- **Asked: does it need the network?** Answer, tested: network cut, page reloaded, colony alive.
- **Asked: what does it store?** Answer: a cached copy of itself. No cookie, no account, no key.

## CFO and procurement

- **Asked: what does it replace?** Answer in the brochure: a rented GPU server, an upload, an install, a vendor's word.
- **Gap: no figure in currency.** Left out on purpose: no sourced cloud-GPU price was to hand, and a price is never typed.
- **Asked: who supports it and what do we own?** Answer in the brochure: AI Native Solutions through the issue tracker; the page, the code (MIT), every exported colony, run and receipt.

## Researcher (sceptical)

- **Asked: is it a real brain?** Answer on the SCIENCE panel: two circuits from measured anatomy, 42 figures each found in its source, and "No ant connectome exists."
- **Gap: "11 of 13 held; the 4 that did not" does not add up.** Fix: "11 of 13 rulings came out as predicted. 4 rulings did not hold (2 of them were predicted not to)."
- **Gap: the failures did not fit the panel.** Fix: one line each, with its numbers and its named cause; the receipts give way while they are open.
- **Asked: why is the home vector VOID when it won ×9?** Answer on the page: the random-wiring control grasped nothing on 3 of 8 seeds, so the sealed rule had no pair. Not re-ruled after the fact.

## Reader on a phone

- **Gap: three panels overflowed on a phone held sideways; the proof panel overflowed upright.** Fix: small-screen layouts, measured at six screen sizes, the failures open too.
- **Gap: the HUD sat on the credits.** Fix: the HUD keeps clear of the credit lines at every width.
- **Gap: a seized ant could not be steered without a keyboard.** Fix: hold the left or the right half of the glass.

## Reader of the proof

- **Gap: the receipt numbers ran into each other.** Fix: each receipt is a number, what it is a number of, each ruling with its controls beside it, and the record it comes from.
- **Gap: the brochure named the graphics chip "intel gen-12lp".** Fix: "an Intel Iris Xe laptop GPU", with the browser's own string beside it.
