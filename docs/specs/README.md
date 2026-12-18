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
