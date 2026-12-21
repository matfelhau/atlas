# QA: continuous testing of Atlas

Atlas is a test-driven project. One dedicated QA agent (the "Continuously test Atlas" thread) keeps
click-testing the app like a user, fixes small problems right away and lists bigger ones here for the
next iteration. Only Mathias decides product questions; those are marked **Needs Mathias**.

## Windows QA

On pull requests and pushes to main, Windows QA runs the built Electron app on a GitHub-hosted Windows runner. It clicks Settings and Home with Playwright in separate demo and empty profiles, checks both page crawls and reports accessibility findings. See the job summary and the windows-qa artifact (7 days). The Linux job retains performance budgets and screenshot comparisons. Both jobs must pass for automatic merging. Older PRs without a Windows check need a fresh PR run after rollout.

Keep desktop checks in Actions. Only use Atlas Preview locally for checks requiring physical hardware or a real game.

## What runs, and when

| Check | Where | Blocks merge? |
|---|---|---|
| Unit tests (`npm test`) | every PR, `pr.yml` job *Build and test* | yes |
| Click-through with demo data: every page type, crashes, blank pages, `NaN`/`undefined`, sideways scrolling, text squeezed into a narrow column, panels on top of each other, content or headings cut off (layout measured at 1000, 1280 and 1600 px wide), broken local images, console errors, links that fall back to Home, and the app's own error log | every PR, job *QA* | yes |
| First run without data: fresh data folder, demo off, every page must show an empty state, not an error | every PR, job *QA* | yes |
| Almost no data: one short session per game, demo off. Short numbers and near-empty lists lay out differently from demo data; same checks in the same three widths | every PR, job *QA* | yes |
| Startup time and memory against `scripts/qa/budget.json` (a start over budget is measured three times and the median counts, so one slow outlier passes and two slow starts fail) | every PR, job *QA* | yes |
| Scanner load while playing: screenshots and OCR calls a minute in the open world (`test/scanner-loop.test.cjs`, budget 6 and 15) | every PR, job *Build and test* | yes |
| Accessibility, light: colour contrast, names on buttons/links/images, Tab focus ring (axe-core) | every PR, job *QA* | no, report only |
| Screenshots of every page compared with `main` (pixelmatch) | every PR, job *QA*; images in the `qa-screenshots` artifact, summary as a PR comment | no, report only |
| Visual review by the QA agent: looks at full-height screenshots of every page, at 1000, 1280, 1465 and 1920 px wide, with demo data and with almost no data, for overlap, cut text and odd placement | every scheduled QA run, also in saving mode | findings go to the backlog below |

Run locally (Linux needs `xvfb-run -a` in front):

```
npm run build
node scripts/qa/run.mjs                       # smoke, first run, perf, a11y
node scripts/qa/run.mjs --shots qa/after      # screenshots of every page type
node scripts/qa/diff.mjs qa/before qa/after qa/diff
```

Code: `scripts/qa/run.mjs` (drives the built app with Playwright's Electron support),
`scripts/qa/lib.mjs` (pure checks, tested in `test/qa.test.mjs`), `scripts/qa/diff.mjs`.
New page types are found automatically by following the links in the app, so a new page is covered
as soon as something links to it.

## Testers

- **Main tester** (the QA thread): tests the whole flow on every scheduled run, every 4 hours.
- **Niche testers**: sub-agents with one focus each. Each run takes the next one in the rotation
  (state in the project's `qa/rotation.json`) and reports its findings to the main tester, who fixes
  small ones and adds the rest to the backlog with the tester's name. Listed in `docs/TEAMS.json`.

| Niche tester | Focus | How |
|---|---|---|
| Time and resets (`test-tid`) | time zones, day boundaries, "Day starts at", resets per game, daylight saving | run the app with `TZ=` set to Tokyo, New York and Oslo near midnight and the reset hour; read `src/time.js`, `checklist.js`, `today.js` and their tests for missing edge cases |
| Game data (`test-spilldata`) | patch dates, banners, characters and icons per game; the same layout across games | compare every game's pages side by side; check `electron/games/*.cjs` dates against the calendar |
| Scanner (`test-skanner`) | screen reading of builds and talents, manual values, misreads, character pages with data | scanner tests and fixtures, manual entry flows, characters with and without builds |
| Accessibility (`test-tilgjengelighet`) | keyboard, contrast, 200% zoom, compact density, narrow window (900 px) | `run.mjs --a11y`, plus screenshots at 900 px, zoom 2 and compact |
| Data and upgrades (`test-data`) | old data files, export/import, backup and restore, demo on/off, corrupt files | `test/fixtures/data/`, start the app on an old or broken data file, round-trip export/import |

At budget level `spar` no niche tester runs (docs/ROUTINES.md section 5).

## Testing against the plan

When an idea is merged, the main tester tests it against its spec, `docs/specs/<nr>.md`: every
acceptance criterion and every case in its test plan, in the built app (and the unit tests the spec
asks for). The result goes in the run's report. A mismatch between the spec and what was built is not
fixed silently: it is reported to the Plan team's thread and logged in `docs/HANDOFFS.md` (date, idea,
criterion, what the app does, who it went to). Ideas without a spec are tested as before.

## Error and crash log (routine 4)

Atlas keeps a local log of errors and crashes in `errors.json` in the data folder
(`electron/errorlog.cjs`). Nothing leaves the PC. It records errors in the main process, errors and
unhandled promises in the window, pages that fail to render (they now show "Something went wrong on
this page" instead of a black window) and crashed processes. The same error within a minute is
counted, not repeated; the newest 200 are kept. **Settings › Data › Error log** shows the count and
the latest one, with Copy and Clear.

Every QA run reads the log (`window.atlas.errors()`), and any entry fails the click-through.

## Scheduled QA run

Each run: read `/mnt/project-files/rutiner/budsjett.json` first (docs/ROUTINES.md section 5),
build latest `main`, run `scripts/qa/run.mjs --shots`, look through the screenshots, then fix small
problems in a PR (with tests for any logic) and add the rest below. One short message in Norwegian
to Mathias only when something needs him.

## Backlog

Status: **open**, **fixed (#PR)**, **Needs Mathias** (product decision).

### Round 1 (2026-12-18)

| # | Where | Problem | Size | Status |
|---|---|---|---|---|
| Q1 | Settings › Notifications | Page crashed (black window) because rows without a data source had no default | small | fixed (#106) |
| Q2 | Settings › Notifications | "Quiet hours" text wraps one letter per line next to its two selects and toggle; content starts 32px further right than other Settings pages | small | fixed (#115) |
| Q3 | Game › Journal | "Where the time went" says "Nothing to show yet" while the list next to it has many sessions (untagged time is not shown); label "30 DAYS" vs filter "30D" | small | fixed (#115): explains that demo sessions are not counted |
| Q4 | Insights › Timeline, past years | "No play time recorded in 2022" but the "One month ago" panel still shows a 2026 session | small | fixed (#115) |
| Q5 | Character › Materials | Every material row has an empty grey square instead of an icon | small | not a bug: icons load from the internet; the test machine was offline |
| Q6 | Home › Next 24 hours | All rows show "Fri 18 Dec · 03:00", same as today's date, so they read as past; Overview says "Today 03:00" | small | fixed (#115): now "Today 03:00", like Overview |
| Q7 | Home streak | "keep your 2 days streak" should be "2-day streak" | small | fixed (#115) |
| Q8 | Overview › All time | "Last 30d ▲36h" uses an up-arrow for a plain total; use words | small | fixed (#115) |
| Q9 | Game › Pulls › Luck | Empty state ends with "Sample size: 0." | small | fixed (#115) |
| Q10 | ZZZ Overview | "New version ~Wed 03:00" has a stray "~"; HSR says "Version 4.8 Wed 03:00" | small | by design: "~" marks an expected date, used everywhere |
| Q11 | Game names | Compact labels use registry short names, headings and tooltips use full names. Short September dates use "Sep". | small | fixed (issue #209) |
| Q12 | Character list | Unowned card names failed colour contrast (axe: 22 cards) | small | fixed (#205) |
| Q13 | Search box | No visible focus ring when tabbing to it | small | fixed (#115, #205) with an outline on the input itself |
| Q14 | Settings › Games | Every game is listed twice (tracking, then favourite) and Home has a third place for favourites | big | Needs Mathias |
| Q15 | Pulls | Genshin has 5 views, HSR/ZZZ only Pity/Luck; Insights › Pulls repeats the same cards per game | big | Needs Mathias |
| Q16 | Collection | 11 of 12 characters are under "Unknown date", each with "Set date" | big | Needs Mathias |
| Q17 | Settings › General/Privacy | Sign-in "Coming soon" and full privacy controls for a sign-in that does not exist yet | big | decided: keep, sign-in is a planned feature |
| Q18 | Home › Event rewards | Event names wrapped one word per line and "Add event" broke over two lines in the narrow panel (found by the new squeezed-text check) | small | fixed (#115) |
| Q19 | Import (Settings › Data) | `import-apply` puts the merged file into the store with `Object.assign` without running it through `electron/migrate.cjs`, so an export with odd shapes could leave a key with the wrong type (found by the daily security review) | small | fixed (#204) |

### Round 2 (2026-12-18)

QA scripts: 0 problems on 80 pages (demo) and 78 pages (first run). Niche tester: time and resets (`test-tid`).
Merged ideas 111, 117 and 107 were tested against their specs; the mismatches are in `docs/HANDOFFS.md`.

| # | Where | Problem | Size | Status |
|---|---|---|---|---|
| Q20 | Streaks (`src/time.js` `nextDay`) | A streak broke on the daylight-saving day in time zones where midnight is skipped (Santiago, Cairo) | small | fixed (#137) |
| Q21 | Days played, "days" goals (`activeDays`) | A session over midnight on the 25-hour night counted as one day, not two | small | fixed (#137) |
| Q22 | Sessions timeline (`dayBlocks`) | Sessions were placed as if every day has 24 hours; a late session on the 25-hour day was invisible | small | fixed (#137) |
| Q23 | Export file name | Used the UTC date, so an export just after midnight got yesterday's date | small | fixed (#137) |
| Q24 | Goal deadlines | "3 months" from 30 Nov gave 2 March instead of 28 Feb | small | fixed (#137) |
| Q25 | Settings › Tracking › Day starts at | The setting is saved but nothing uses it yet: streaks and day views still change at midnight (the row says so) | big | open: ordinary bug for the Build team (Plan, 2026-12-18), no spec needed |
| Q26 | Demo data | No upgrade plan or wishlist in the demo data, so Shared farming, Weekly bosses and Pull odds only show empty states in screenshots | small | open: Build adds it with the 111/117/107 fixes |
| Q27 | Weekly bosses (117) | No boss rows can appear yet: the data has no material-to-boss links (waiting for the Drift team's data script) | big | open, with Drift (see HANDOFFS) |

### Round 3 (2026-12-18)

QA scripts: 0 problems on 117 pages (demo) and 115 pages (first run). Niche tester: data per game (`test-spilldata`).
20 merged PRs (#138–#160) were tested against their specs; mismatches are in `docs/HANDOFFS.md`.
The crawler now also visits pages reached by a button (Home › Week, Characters › Friendship).

| # | Where | Problem | Size | Status |
|---|---|---|---|---|
| Q28 | HSR Pulls, Insights › Pulls | "Star Rail Special Passs" (plural built by adding "s") | small | fixed (#163) |
| Q29 | Game Overview › Next up, Home | Dates more than six days away showed only a weekday ("Wed 03:00" for 13 Jan) | small | fixed (#163) |
| Q30 | Versions › Update day | Headline said "Tue 22 Dec" but the chip said "5 days away" on 18 Dec (counted to the server date) | small | fixed (#163) |
| Q31 | Versions › Recap and other pages | `.kv-row` had no shared style, so name and date ran together ("Hour of Ruin15 Dec") | small | fixed (#163) |
| Q32 | Pulls › Spending (empty) | "Add purchase" stretched across the whole page; a button directly in `.empty` now keeps its normal width | small | fixed (#163) |
| Q33 | Genshin config | Welkin pass had two names ("Blessing of the Welkin" / "... Moon") | small | fixed (#163) |
| Q34 | CI screenshots | Compared with the newest `main`, so other PRs' changes showed up as differences (81 false changes on #137); now compares with the base the run was merged with | small | fixed (#163) |
| Q35 | HSR Pulls › Odds | Look up the next patch independently of the savings model so both tracks show the upcoming version and use available pulls. | small | fixed (issue #206) |
| Q36 | Genshin Savings | Spiral Abyss income is counted twice a month (`on: [1, 16]`) but the reset is monthly (`monthly: 16`); amount needs checking against the game | small | open, with Drift (data) |
| Q37 | ZZZ Pulls | Pages say "5★" although ZZZ uses S-Rank (hard-coded in `Pulls.jsx`, `Luck.jsx`); needs a label in the pulls config | small | fixed (#207) |
| Q38 | Weekly bosses | Each row has an empty grey icon square (`Endgame.jsx:49`); "resets Monday 04:00" is server time while Home shows 03:00 local | small | open, with Build |
| Q39 | Demo data | Still no teams, scans, artifacts or spending in the demo data, so Next upgrade (M3), Who should wear this (130) and all scanner pages have only been seen as empty states | small | done (PR 169) |
| Q40 | Character pages (screenshots) | Remote character art loads or not depending on the network, which makes screenshot comparisons flicker | small | open |
| Q41 | ZZZ, NTE, HSR | ZZZ has pity numbers but no Odds tab; NTE is a gacha game with no pulls, stamina, checklist or resets behind it; HSR/ZZZ have stamina but no "wasted" view; NTE's maintenance window is a generic 5 h guess | big | Needs Mathias: how complete should each game be? |
| Q42 | Value history (77) | Nothing stops a manual entry in demo mode from being recorded as a "You" row; the spec says nothing is recorded for demo data, and no test covers it | small | open, with Build |

### Round 4 (2026-12-18)

Click-through: 0 problems on 111 pages with demo data and 110 on first run; start 2.1 s, memory 601 MB. Niche tester: scanner (`test-skanner`). Ideas 31, 98, 124 and 126 tested against their specs: 31, 98 and 126 match, 124 has one difference (see `docs/HANDOFFS.md`).

| # | Where | What | Size | Status |
|---|---|---|---|---|
| Q43 | Scanner › Review | A typed "38,041" was saved as 38.041 | small | done (PR 186) |
| Q44 | Scanner › Activity | "Read n times, no change" merged reads across a failed read and moved the older read above it | small | done (PR 186) |
| Q45 | QA crawl | Characters › Roster and Patch changes were taken for a character id, so the character pages dropped out of the click-through | small | done (PR 186 and the follow-up) |
| Q46 | Scanner › Activity, roster | A read that changes nothing never updates "last read" (`scanner.cjs` `apply` only saves on a change), so a character read every day still shows up under "Not read in 14 days" and as stale on the roster. Needs a last-read stamp that does not write the file on every tick | medium | open, with Build |
| Q47 | Settings › Games | Every game is listed twice with the same look: the tracking switch, then "<Game> favourite" (idea 46). Group them into one row per game | small | open, with Design |
| Q48 | Scanner notifications | Stats-only saves were announced as "Level saved". Notifications now distinguish level, ascension and stats. | small | fixed (#208) |
| Q49 | Scanner, two apps | Atlas and Atlas Preview both took screenshots and ran OCR while Genshin was running. Preview now rests its scanner while Atlas is open; the HUD is left alone for a minute after resin is saved; Scanner › Health shows how long a check takes on this PC | small | done |
| Q50 | Scanner load on Windows | Not measured on a real Windows PC yet: full-resolution capture of every display every 2.5 to 10 s (`captureScreens` in `main.cjs`) and `tasklist` every 20 s. Use the new "Check time" row on Scanner › Health to read the real cost; if capture is slow, capture only the display the game is on | medium | open |
| Q51 | Home journal screenshots, Gallery folders | Paths may be network (UNC) paths like `\\host\share\x.png`. Reading one makes Windows contact that server and can leak the user's Windows login hash. Such a path could arrive through an imported export file. Consider refusing UNC paths in `validShotPath` (electron/homejournal.cjs) and Gallery folders, or asking before reading them (found by the daily security review) | small | Needs a decision: network shares would stop working |

### Round 7 (2026-12-19)

Click-through: 0 problems on 161 pages with demo data and 156 on first run; start 5.3 s, memory 620 MB; contrast and keyboard report clean. Niche tester: accessibility (`test-tilgjengelighet`): 900 px wide and 500 px high windows are fine on 14 pages, icon buttons have names, Tab order is sane. Ideas 65, 148, 71, 152, 80, 150, 138 and 137 tested against their specs: all match except the wording on 71 (see `docs/HANDOFFS.md`).

| # | Where | What | Size | Status |
|---|---|---|---|---|
| Q52 | Search fields | The top search, Characters search and the team picker search had only a placeholder, no name for screen readers | small | done |
| Q53 | Bell, Edit layout | Esc closed the bell panel but dropped keyboard focus to the top of the page; Edit layout dropped focus the same way. The bell now takes focus back and says if it is open; Done gets focus in Edit layout | small | done |
| Q54 | Zoom 200 % (640 px wide) | Home: "Edit layout" and the row buttons are pushed off screen, the date wraps to three lines; the title bar keeps 150 px of padding at any width (`styles.css` title bar, only one narrow rule at 1000 px). Other pages only overflow in the title bar | medium | open |
| Q55 | Ctrl+K search | The result list has no list or dialog role, and Esc leaves focus on the page body. Arrow keys and Enter work | small | open |
| Q56 | Settings | Tab goes through the settings content before the left rail (DOM order) | small | open |

### Click-through of Atlas Preview with demo data (2026-12-21)

Found by a person-style click-through of 0.1.8-preview on a real PC with demo data on. Fixed the same day: Q57, Q58, Q59, Q65. The rest is open; rows marked "look" belong to the page-by-page look work.

| # | Where | What | Size | Status |
|---|---|---|---|---|
| Q57 | Plan › Upgrades | "done by" took the date of the last row, not the latest date (a weekday-locked step can finish after a later row) | small | done |
| Q58 | Insights › Compare | Late nights was 0 for a session started 00:16: only 23:00 to midnight counted. Now 23:00 to 05:00 | small | done |
| Q59 | Hall of fame | Empty text read "Crit value value yet" | small | done |
| Q60 | Pulls: Savings, Pity, Odds, Patch prep | With demo data on and the player's own wishlist, Savings and Home hide the sample wallet (`walletForView` in `src/savings.js`), but Pity, Odds and Patch prep still show sample pity 47 and 24 pulls. Savings also shows pity as 0 at the top and "Unknown" further down. One rule should cover all four pages | medium | open |
| Q61 | Overview, Sessions › Journal | Session counts differ (1 today and 6 in all against 3 and 17), likely because Overview merges short breaks and Journal does not. One day reads 8h 6m in one place and 8h 4m in another. Pick one count or name the difference on the page | medium | open |
| Q62 | Overview, Versions, Settings › Tracking | Days played is 5 on Overview and 4 on the other two: a session at 00:16 lands on different days. Same root as Q25 (day boundary) | medium | open |
| Q63 | Home, Overview, Today | Daily commissions: Games on Home says 3/4, the Today list says 0 of 4 with nothing ticked; Overview says "2 dailies left", Today "1 left" (demo data) | medium | open |
| Q64 | Overview | Characters by element sums to 124, the top says 125 | small | open |
| Q65 | Home › Games | The note says "Favourites come first in the rail", but Main games come before Side games whatever the star (spec 31 against the text in spec 217). Plan kept the rail rule; the note now says "main games before side games" (#614) | small | done |
| Q66 | Overview | "Mostly Thursdays, 16:00 to 19:00" sits right above "Mon 20:00 most common start" | small | open |
| Q67 | Home › Games | "Nothing tracked yet" for a game with hours played and timers in Next 24 hours | small | open |
| Q68 | Versions › Livestream, Update day | Livestream says "Not announced yet" for a version that is already out; Update day says no date is announced while Savings, Patch prep and Home show the expected date | small | open |
| Q69 | Livestream codes | A code marked "Redeemed" still has the button "Mark redeemed" | small | open |
| Q70 | Scanner › Review | Asks to check a value read as 16032 and offers only 76032, 10032 and 15032; there is no choice to accept the value as read | small | open |
| Q71 | Achievements | "9 new since 7 Dec" beside "Last read 21 Dec"; the page says screen reading is off but that the numbers were read from the screen | small | open |
| Q72 | Characters › Story | A quest marked "Done" has a button "Not unlocked" that reads like a status | small | open |
| Q73 | Showcase, Gaps | Showcase says "No builds yet" while Gaps shows 1 built character | small | open |
| Q74 | Home stamina strip | Trailblaze Power shows "Full at Tomorrow 06:20" and "Fill time unknown" (the second is about the reserve, but does not say so); "Full at Tomorrow" reads badly | small | open |
| Q75 | All pages | The page keeps its scroll position on navigation: from the bottom of Overview, Today opens past its title | small | open |
| Q76 | Small texts | "Level 41" above "LEVEL" on Today; "Worst case 43 of 24 plus 31 est." in Patch prep; ISO date "2026-11-21" in Timeline; "2.8h" and "2h 21m" mixed; "Typical session" and "Median session" are the same number | small | open |
| Q77 | Look (several pages) | Home: empty area under Games in the main column; calendar chips cut to "Im…" and the today mark covers the hours. Insights: heading twice on Compare, Timeline, Pulls, Attention shift; Compare draws bars for one game only. Roster order follows the full name but shows the short name. Pull runway on Home › Week is hard to read. Spending has uneven panels. A never-played game says "No sessions yet" twice and offers "Jump back in". Light Windows scrollbar on Teams and Timeline. Gallery card heights differ. Achievements percent and count do not line up. Collection uses a dash as heading for characters without a date. Window buttons sit on a black box over the banner. Constellations first row touches the filters | medium | open, look |

## Screenshot gallery

Automated merges using GITHUB_TOKEN do not trigger a push workflow. The gallery also refreshes from main after the explicitly dispatched Preview finishes, using the same per-view cache.

Each run checks every linked view. A matching route, width, rendered markup, geometry, control values and shared asset fingerprint allow reuse of a checksum-verified JPEG. The header identifies the checked commit. Each link identifies the original capture commit. Shared CSS, fonts, artwork or runtime changes can refresh all images. Missing caches, broken images and unsupported dynamic content force fresh captures. Only the current crawl enters the ZIP, so removed pages disappear. Cached images are an optimization, never a substitute for PR visual regression tests.

Open [Screenshot gallery](https://github.com/matfelhau/atlas/actions/workflows/screenshots.yml), select the latest successful main run and download `atlas-gallery-<sha>`. Extract the whole ZIP and open `index.html`. Select any image for its original size. Compare the SHA with the change under review. If a newer run failed or is pending, the last successful gallery can be out of date.

One isolated Linux demo crawl captures each linked page type at 1000, 1280 and 1600 × 800. It shows the viewport, not every scroll position or game variant. The archive uses JPEG for size. Use the existing PR PNGs for pixel comparisons. No real profile or release credentials are used.

Changes to the app, assets, dependency files and QA scripts on main refresh the gallery. Documentation alone does not. Artifacts last 14 days. A Monday refresh keeps a recent set available during quiet periods. Use Run workflow on main for a manual refresh.

