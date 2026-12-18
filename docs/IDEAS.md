# Atlas idea register

All brainstormed feature ideas with their status. Numbers match the ideas page (claude.ai artifact "Atlas – 90 nye ideer") and the mockups in the project files folder `ideer/`.

**Keep this file updated**: when a PR builds an idea, set its status to `Built (#PR)` in the same PR. When Mathias picks, drops or changes an idea, update the row and add the note.

**Rule:** only Mathias decides what gets built. Suggestions from Maya or anyone else are added as proposals (M1, M2, …, see the section below) and never start building work.

Statuses: `Built (#PR)` · `Picked` (wanted, not built) · `Later` · `Dropped` · `Not picked` (shown, not chosen yet).

## Open decision: app structure

Atlas is getting many features, so it needs a clear structure before the next waves. Three concepts with mockups (project files `ideer/struktur-A|B|C/`, each with a `plassering.md` mapping every idea to a place):

- **A, by what you do**: global sections Today, Plan, Collection, Insights; game pages keep game-specific depth in four grouped tabs.
- **B, game workspaces**: each game gets a left sub-nav (Play, Account, Pulls, Progress) chosen by a genre template; Library becomes a short widget dashboard.
- **C, small rail + hubs**: Home with Today/Week/Year tabs, hub pages (Planner, Records, Data) as tile grids, rare things via Ctrl+K, notification centre in the titlebar.

Not picked yet. Build the chosen structure as its own wave before Wave E layout work.

Input from Maya (2026-12-18, on Mathias's behalf, not a choice): use B's game workspaces for the details, but compare that with one global Today entry point. Prototype one journey before deciding: open Atlas → see what is urgent → open the right place → mark it done → the row disappears.

## Proposed improvements to existing ideas (not approved for building)

**Fixed rule (Mathias, 2026-12-18):** Maya regularly checks Atlas against this register and sends suggestions. If an idea already exists, she sends a concrete improvement with its idea number. Each suggestion is added here as the next proposal number (M4, M5, …), marked "not approved", and the affected idea rows get a note pointing to it. Suggestions never start building work: only Mathias picks what gets built.


- **M1, Today (44) + Reset lanes (35):** show at most three actions drawn from the checklist (4), event rewards (6) and the upgrade plan (16), each with game icon, one reason and a link to the right place. Hide finished items. If nothing is urgent, keep the page calm. Reuse the reset logic; no new countdowns.
- **M2, Patch prep (5) + Savings (1) + Upgrade plan (16):** show the bottleneck, e.g. "Pulls: on track · Materials: farm Thursday". Keep resources you have apart from estimated income. Show "Unknown" when the data is missing, and never count the same reward twice.
- **M3, Team builder (13) → Build targets (14) → Upgrade plan (16):** from a team, pick one character and add its next concrete upgrade to the existing queue. Explain the priority, avoid duplicates, never change the team automatically.

## Planlegging og trekk

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 1 | Pull savings | Built (#67) | medium | Proposed improvement M2 (not approved). |
| 2 | Pity across games | Built (#60) | large |  |
| 3 | Stamina and resin plan | Built (#59) | medium |  |
| 4 | Daily and weekly checklist | Built (#62) | medium |  |
| 5 | Patch prep | Picked | large | Needs 1 and 16. Proposed improvement M2 (not approved). |
| 6 | Event rewards | Built (#61) | medium |  |

## Spilletid og vaner

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 7 | Play budget | Dropped | medium | Dropped by Mathias. |
| 8 | Versions tab | Built (#66) | medium |  |
| 9 | Session journal | Built (#65) | medium |  |
| 10 | Wind-down | Not picked | small |  |
| 11 | How you play | Built (#63) | small |  |
| 12 | Compare | Picked | medium |  |

## Samling, karakterer og lag

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 13 | Team builder | Built (#57) | medium | Most important group (13–18). Proposed improvement M3 (not approved). |
| 14 | Build targets | Built (#55) | medium | Proposed improvement M3 (not approved). |
| 15 | Roster table | Built (#53) | small |  |
| 16 | Upgrade plan | Built (#58) | large | Proposed improvements M2 and M3 (not approved). |
| 17 | Compare builds | Built (#56) | medium |  |
| 18 | Collection timeline | Built (#54) | medium |  |

## Appen rundt spillene

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 19 | Tray panel | Picked | medium |  |
| 20 | Windows notifications | Picked | medium | Combine with 73: in-app notification centre + Windows toasts. |
| 21 | Share cards | Later | medium | Later. |
| 22 | Profile and devices | Picked | large |  |
| 23 | Command mode | Not picked | small |  |
| 24 | Appearance | Not picked | small |  |

## Nye retninger

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 25 | Moments | Not picked | medium |  |
| 26 | Redeem codes | Not picked | small |  |
| 27 | What to play now | Not picked | medium |  |
| 28 | Game news | Not picked | medium |  |
| 29 | Atlas achievements | Built (#68) | medium |  |
| 30 | Timeline | Picked | medium | Build after 29 and 18. |

## Runde 2 · Mange spill

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 31 | Game shelf | Not picked | medium |  |
| 32 | Attention shift | Not picked | small |  |
| 33 | First 30 days | Not picked | medium |  |
| 34 | Welcome back | Not picked | medium |  |
| 35 | Reset lanes | Picked | medium | Proposed improvement M1 (not approved). |
| 36 | Played log | Not picked | small |  |

## Runde 2 · Dypere innsikt

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 37 | Worth knowing | Not picked | medium |  |
| 38 | Monthly report | Picked | medium |  |
| 39 | Luck report | Picked | medium | Needs pull data from 2. |
| 40 | Rerun forecast | Picked | medium |  |
| 41 | Roster dust | Not picked | small |  |
| 42 | Explore | Not picked | medium |  |

## Runde 2 · Hverdagsbruk

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 43 | Edit Library layout | Picked | medium |  |
| 44 | Today view | Picked | medium | Proposed improvement M1 (not approved). |
| 45 | Game overview redesign | Picked | medium |  |
| 46 | Pins and recents | Picked | small |  |
| 47 | Notes and to-dos | Not picked | medium |  |
| 48 | Settings with sections | Picked | small |  |

## Runde 2 · Venner (når innlogging kommer)

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 49 | Friends list | Picked | large | Needs sign-in backend. |
| 50 | Friend leaderboard | Picked | medium | Needs sign-in backend. |
| 51 | Co-op roster match | Not picked | medium |  |
| 52 | Shared build file | Not picked | small |  |
| 53 | Group goals | Not picked | large |  |
| 54 | Sharing and privacy | Picked | medium | Local privacy model can come first; sharing needs sign-in. |

## Runde 2 · Moro og stemning

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 55 | Birthdays and anniversaries | Not picked | small |  |
| 56 | Today's reading | Not picked | medium |  |
| 57 | Atlas cards | Not picked | medium |  |
| 58 | Hall of fame | Picked | medium | Develop further: see 58A/58B/58C. |
| 59 | Character of the day | Not picked | small |  |
| 60 | Codex and soundtrack | Picked | large |  |

## Utdyping av 58 · Hall of fame

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 58A | Hall of fame per game | Picked | medium |  |
| 58B | Across games | Picked | large |  |
| 58C | Records on character pages | Picked | small |  |

## Runde 3 · Star Rail og Zenless

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 61 | Relics and planar ornaments | Picked | large | Mathias: the dots were unclear. Pick between 61A ("+N" rolls column) and 61B (roll matrix). |
| 62 | W-engines and Bangboo | Picked | medium |  |
| 63 | Universe progress | Picked | medium |  |
| 64 | Star Rail endgame history | Picked | medium | Add a special effect for zero-cycle clears (see 64A: quiet gold accent, 0-cycle count). |
| 65 | Eidolon tracker | Picked | small |  |
| 66 | ZZZ endgame and Hollow Zero | Picked | medium |  |

## Runde 3 · Nye spill og sjangre

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 67 | Add game from template | Picked | medium | Mathias is keen: users must be able to add games. |
| 68 | Import installed games | Picked | large | Mathias: "veldig bra", more games. |
| 69 | Season board | Picked | medium |  |
| 70 | Collections | Picked | medium | Best approach (researched): OCR the Omnidex home page totals when the user opens it; manual +/- fallback. See project files ideer/detaljer/70-omnidex.md. |
| 71 | Exploration progress | Picked | large | Mathias was lukewarm but wants it included. |
| 72 | Home journal | Not picked | medium |  |

## Runde 3 · Skanneren og dataene dine

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 73 | Scanner activity feed | Picked | small | Add a notification system (shared with 20). |
| 74 | Review misreads | Picked | medium |  |
| 75 | Scan my whole roster | Picked | medium | Doubles as a status overview of which characters are scanned. |
| 76 | Scanner health | Picked | medium |  |
| 77 | Value history and conflicts | Picked | medium |  |
| 78 | Export and import | Picked | medium |  |

## Runde 3 · Langsiktige mål

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 79 | Goals | Picked | medium |  |
| 80 | Roadmap | Picked | medium |  |
| 81 | Yearly resolutions | Picked | medium |  |
| 82 | Seasons | Picked | medium |  |
| 83 | Goal pace | Picked | large |  |
| 84 | Goal templates | Picked | small |  |

## Runde 3 · Små ting som føles bra

| # | Idea | Status | Size | Notes |
|---|---|---|---|---|
| 85 | Keyboard shortcuts page | Picked | small |  |
| 86 | What's new in Atlas | Picked | small |  |
| 87 | Right-click menus | Picked | small |  |
| 88 | Multi-select on characters | Picked | medium |  |
| 89 | Accessibility | Picked | medium |  |
| 90 | Startup and running status | Picked | small |  |

## Build plan for picked ideas

Rules for every wave: one parallel agent per idea, each its own PR; new behaviour comes with new tests in `test/` (AGENTS.md); logic in testable modules; no Genshin in shared UI; follow the mockup PNG; screen-only data.

- **Waves 0, A, B (partly), C (11)**: built, see statuses above. Remaining from B: 5 Patch prep (after 1 and 16).
- **Wave C, play time**: 8 Versions tab, 9 Session journal, 12 Compare. Pure functions in `src/time.js` with tests per function.
- **Wave D, app**: 19 Tray panel, 20 + 73 notifications (pure scheduler module, quiet while a game runs), 22 Profile, 29 Achievements (one test per rule), 30 Timeline (after 29, 18).
- **Wave S, structure**: build the chosen concept (A/B/C): navigation, Library/Home, game page grouping. Tests for route/nav helpers in `src/nav.js`.
- **Wave E, round 2 picks**: 35 Reset lanes, 38 Monthly report, 40 Rerun forecast, 39 Luck report, 43 Edit layout (layout store first), 44 Today, 45 Game overview, 46 Pins and recents, 48 Settings sections, 60 Codex. 49/50/54 wait for sign-in (54 local model first).
- **Wave F, Hall of fame**: 58A page per game, 58B across games, 58C records on character pages. Shared `src/records.js` (record log, per-game score) with tests.
- **Wave G, Star Rail and ZZZ**: 61 Relics, 62 W-engines and Bangboo, 63 Universe, 64 HSR endgame (+ zero-cycle), 65 Eidolons, 66 ZZZ endgame. Needs scanner support per game first (one agent: HSR/ZZZ screen layouts + parse fixtures), then one agent per idea. Tests: parse fixtures, roll counting, zero-cycle flag.
- **Wave H, games**: 67 Game templates, 68 Import installed games (local files only; parser tests with sample vdf/manifests), 69 Season board, 70 Collections (Omnidex OCR), 71 Exploration.
- **Wave I, scanner and data**: 73 Activity feed, 74 Review misreads, 75 Scan whole roster, 76 Scanner health, 77 Value history + conflicts, 78 Export/import (round-trip and merge tests).
- **Wave J, goals and polish**: 79–84 goals, roadmap, resolutions, seasons, pace, templates (shared `src/goals.js`); 85–90 shortcuts, what's new, right-click, multi-select, accessibility, startup/running status.
