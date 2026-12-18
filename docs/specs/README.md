# Build specs

An approved idea gets a short spec before anyone builds it (Mathias, 2026-12-18: "masse ideer på plass, godt utviklet og testet, før vi bruker tid og tokens på å lage dem"). The build team only starts ideas that have a spec here and show **Ready to build** («Klar til bygging») on the idea control panel.

One file per idea: `docs/specs/<number>.md`, with these sections:

Make a spec concrete enough to build straight from it, without asking (Mathias: "veldig konkret med innhold og detaljer … og bare si fiks").

1. **What it is**: one paragraph and the final mockup (project files `ideer/...`). If there are variants, say which one.
2. **Where it lives**: its place in the D structure (`src/workspace.js` template, Home, or Settings), and how a user gets there.
3. **Data**: where every number comes from (existing module, scanner, game config, manual input). Say what is unknown and how it is shown. No made-up data, nothing read from game memory or network.
4. **Behaviour and edge cases**: empty state, missing data, multi-game, reset/time-zone rules, what happens after the user acts.
5. **Files**: which files to create and change, plus function signatures for the pure module.
6. **Data model**: the stored shape (store key, validation in `electron/<x>.cjs` shared by main and renderer) and the IPC/preload calls.
7. **UI text**: the exact English strings: headings, labels, empty states, buttons.
8. **Acceptance criteria**: a checklist the PR must meet, written as things a tester can see.
9. **Tests**: concrete `test/*.test.mjs` cases for the pure logic module (AGENTS.md: logic out of components, tested with node:test).
10. **Accepted proposals**: Maya proposals marked Taken that apply, and any extension Mathias asked for.
11. **Out of scope**: what not to build now.

Keep a spec under one page. If building shows the spec is wrong, fix the spec in the same PR.

## Design rules
From the Design team review (`design/spec-review-1.md`). Every spec follows these:
- **Components:** name the shared class for each UI piece. Actions are `.btn` (`.btn.small` inside widget headers and rows, `.btn.ghost.small` for secondary header actions), with at most one `.btn.primary` per view. Picking from a set is `.chip` buttons. Stats are `.big` + `.label` in a `.kpis` row. Boxes are `.widget` + `.w-head` (+ `.w-note` on the right). Empty is `.empty` (one line plus a muted hint) with at most one `.btn`. Bars are the existing `.meter`. Tables use the RosterTable style. No new button class, grey or font size.
- **Sentence case in code:** write "Version {v} update", not "VERSION {v} UPDATE". `.label` and `.w-head` uppercase it with CSS.
- **Status chips use the existing variants only:** good, done, bought, saved = `chip up`. Something is wrong or missing and the user should act (Check, Scan again, Unreadable, Could not start) = `chip down`. A logged outcome such as Failed or Missed is a plain `chip`. Emphasis (New, Locked, Corrected, Needed) = `chip strong`. Neutral (Skip, No change, Owned, Wishlist) = plain `chip`. No new chip colours.
- **No "+" or "▲" in text.** Use words, for example "{n} more pulls".
- **No dashes inside a sentence.** Split it into two short sentences.

Every spec needs a **Components** section (after UI text) and Design team sign-off before it can say **Ready to build**. The status line then reads "Ready to build · Design OK (design/spec-review-1.md)".
- Chip colour is meaning (red only when something is wrong). Button text is words, no arrows. At most six choices in a filter row (`.seg`); group them if there are more.
