# Atlas design guide

Atlas is a Windows desktop app (Electron + React + Vite) that tracks play time for games and lets you keep track of game characters, starting with Genshin Impact. Its look follows the **dpm.lol desktop app**: dark, minimal, strong images, and **only necessary information**.

Read this before changing anything in `src/`. If something here conflicts with your idea, follow this file.

---

## 1. Principles (in priority order)

1. **Only necessary info.** No decorative text, no explanations a user doesn't need, no "fluff". If a number doesn't help a decision, leave it out.
2. **Images do the talking.** Character portraits, game art and element icons carry the colour. The UI itself is neutral near-black.
3. **Contrast through hierarchy, not colour.** Use big bold numbers with small uppercase labels. Muted grey is for secondary text, and colour is only for meaning.
4. **Nothing pops up.** Avoid modal dialogs. Use inline states, in-page panels and smooth 150–220 ms transitions. Native dialogs are allowed only for destructive confirmations and file pickers.
5. **No live timers.** Play time is measured in the background but never shown ticking. Numbers update when a session starts or ends, or when the window gains focus.
6. **Built for many games.** Never hard-code Genshin into shared UI. Game-specific features hang off the game registry (see §6).
7. **English UI text.** It should be short, in sentence case, and free of exclamation marks.

---

## 2. Design tokens

All tokens live in `src/styles.css` (`:root`). Use the variables and never invent new greys.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0E1013` | App background |
| `--surface` | `#16191D` | Widgets, cards, panels |
| `--raised` | `#1D2025` | Inputs, chips, rows inside widgets, hover |
| `--line` | `#24282D` | 1 px borders and dividers |
| `--text` | `#ECECEE` | Primary text |
| `--muted` | `#8B8D91` | Secondary text, labels |
| `--dim` | `#5F6266` | Axis ticks, disabled, unowned names |
| `--gold` | `#FFD47D` | Brand, primary call to action (with dark text `#0D0F10`) |
| `--select` | `#A6B0F2` | Selected or on state (toggles, focus rings) |
| `--accent` | per game | Set inline per game page from `electron/games/<id>.cjs` (`accent`). Used for charts, tab underline and the card bottom strip |
| widget header | `#8FA6D9` | Uppercase widget titles (`.w-head`) |
| positive | `#5BD69A` | ▲ increases, success |
| negative | `#FF8A8A` | ▼ decreases, paused state, danger text `#FF9AA8` on `#1E1621` |

**Genshin specifics**

| What | Values |
|---|---|
| 5★ card background | `linear-gradient(180deg, #8A5A33, #C98D46)` |
| 4★ card background | `linear-gradient(180deg, #5A4D8F, #9A74C9)` |
| Element tones | Pyro `#FF9A72`, Hydro `#75C0FF`, Anemo `#6DE2BB`, Electro `#C4A3FF`, Dendro `#B2D976`, Cryo `#92E4F4`, Geo `#F9C66F` |
| Element icons | `public/genshin/elements/*.png`. Always show the official icon, never the element written as text |

**Typography.** Use Segoe UI Variable / Segoe UI at a 14 px base.

| Role | Size and weight |
|---|---|
| Page title | 26 px, bold |
| Big numbers | 22–26 px, bold, `tabular-nums` |
| Labels (`.label`, `.w-head`) | 10.5–11 px, uppercase, letter-spacing .06–.07em, semibold |

**Shape and spacing**

| What | Value |
|---|---|
| Radius | Widgets and cards 8–10 px, buttons 6 px, chips 5 px |
| Spacing | Gaps between widgets 16 px, widget padding 14–16 px, page padding 32 px (20 px under 1000 px wide) |
| Motion | 120–220 ms ease-out. Hover lifts by at most 2 px. Respect `prefers-reduced-motion` |

---

## 3. Layout

```
┌──────┬──────────────────────────────────────────────┐
│ rail │ titlebar (40px, draggable, status chips)     │
│ 64px ├──────────────────────────────────────────────┤
│ logo │ page (max-width 1280, centered)              │
│ home │   banner: full-width art, up behind titlebar │
│ ──── │   tabs: Overview | Characters …              │
│ game │   content                                    │
│ game │                                              │
│  …   │                                              │
│ ⚙    │                                              │
└──────┴──────────────────────────────────────────────┘
```

- **Top bar** (`src/TopBar.jsx`). Back and forward buttons on the left (`.icon-btn`, the same button as the calendar arrows; also mouse side buttons and Alt+Left/Right; history logic in `src/nav.js`), a search box in the middle (Ctrl+K; games, characters of games with the `characters` feature, and pages; results drop down inline), and status chips on the right: Demo data, then Tracking, Playing <game> (which games are open, never a time) or Tracking paused. The right 150 px stay free for the window controls.
- **Rail.** Logo, then Library, then one item per game (its official app icon, `icon` in `electron/games/<id>.cjs`, from `public/icons/`, or a generated initials icon when a game has none), with Settings pinned at the bottom. The active item gets a 3 px white bar on the left edge.
- **Game page Overview.** Two columns: a narrow **side column (300 px)** of compact widgets and a **main column** (summary, chart, session feed). Under 1100 px everything stacks into one column.
- **Banner.** Use art without baked-in promo text. When an image has text (e.g. the Genshin logo at the bottom of `genshin/banner.webp`), crop it away with `focus` in `electron/games/<id>.cjs`; the `.full` classes then zoom toward that point on the library card. The game banner is full-width art that runs up behind the transparent titlebar (it turns solid once the page scrolls).

---

## 4. Components (reuse these classes)

| Class | What it is |
|---|---|
| `.widget` + `.w-head` (+ `.w-note` on the right) | The standard box. `.w-head` is the uppercase blue-grey title; `.w-note` holds a short right-aligned hint or hover readout. |
| `.big` + `.label` | A headline number with its label underneath. |
| `.chip` / `.chip.up` / `.chip.down` / `.chip.strong` | Small pill for counts, dates and deltas (▲ green, ▼ red). |
| `.seg` (`.seg.small`) | Segmented control for filters and periods (7D / 30D / 90D / All). |
| `.toggle` | On/off switch (periwinkle when on). |
| `.btn`, `.btn.primary`, `.btn.danger`, `.btn.dark` | Buttons. Primary is gold with dark text; use at most one primary per view. `.btn.dark` is the same button for gold backgrounds (the update bar). Always use these classes; never style a one-off button. |
| `.card` (`.r5` / `.r4`, `.owned`) | Character card. A square portrait on the rarity gradient with the art's bottom-right corner rounded 18 px, an element icon in the top-left and a short name below. **Not owned means greyscale at 0.32 opacity with a dim name**. A click opens the character page. |
| `Character` (`src/pages/Character.jsx`, `.hero`) | Character page (`#/game/genshin/characters/<id>/<tab>`). Every tab shares one layout: the character art fills the page behind everything on the element tone (`--el`), dimmed (brightness .5) with dark edges so text over busy splash art stays readable, and stays put while long tabs scroll, the character (name, title, level, constellation, talent tiles, Edit) sits bottom-left and stays in view, and tabs run across the top. The tab row also holds the character switcher (`.switcher`): portraits of your characters (everyone when you view one you do not own, or own fewer than two), previous/next buttons and the ← → keys; the tab is kept when you switch. **Build** puts the essentials in a narrow column of glass panels (`.glass`) on the right: weapon with refinement, artifact set and sands/goblet/circlet main stats, and the 8 total stats. The other tabs (`.hero.wide`) keep the art in exactly the same place and use the same kind of narrow right column (400 px), single-column, with talent descriptions hidden and widgets as glass: **Talents** (scaling at your level, passives), **Constellations** (the six icons on a thin arc straight over the art, like the in-game screen, no panel behind them), **Materials** (what is left to level 10 talents and full ascension, farming days) and **About** (profile and the Owned switch). Logic lives in `src/character.js`. |
| `.game-card` | Large game tile: art plus a 2 px accent strip, then name, play time and last played. |
| `.game-row` (`.games.compact`) | Library game card: banner art (cropped with `focus`) with an accent edge, name, total, last played, last 7 days, and a 7-bar mini chart of this week on a shared scale. |
| `.kpis` (`.statbar`) | Library number row: this week (vs last week), current streak, year so far, next update. |
| `.lib-grid` | Library widgets in a 3-column grid (2 under 1100 px): This week (spans 2), Coming up, Daily streak, Records, Wrapped. The month calendar sits full width below. |
| `.chart2` | Bar chart with a y-axis and dashed gridlines. Today's bar is fully opaque; hover shows the value in the widget's `.w-note`. |
| `.heat` | Weekday × hour grid ("When you play"). |
| `.srow` | Session row: time range, a thin proportional bar, then the duration. It has a 3 px accent left border, and rows are grouped under day headers with chips. |
| `StackChart` (`src/StackChart.jsx`) + `Legend` | Bar chart stacked per game in each game's accent. Use it only where several games share a view (Library, Wrapped). |
| `.strip-row` / `.strip` | Daily streak as a 30-day strip per game (`streakStrip` in time.js): game icon, thin day cells oldest to today, the current run in solid accent, other played days faint, today outlined until played, then the streak count. Date axis underneath, then best streak. No hover effects. |
| `.recs` | 2 × 2 grid of `.big` numbers with a label and a chip (Records, Wrapped highlights). |
| `Calendar` (`src/Calendar.jsx`, `.month`) | Traditional month calendar on the Library page. Each day shows its number (today in a gold circle), play time, `.pill`s for game events (new version + phase 1 banners solid, phase 2 banners soft, expected dates dashed) and the day's note. Clicking a day opens an inline panel with event times in local time, play time per game and a note field. |
| `Banners` (`src/pages/Banners.jsx`, `.banner-box`) | Genshin "Banners" tab: one widget per banner that is up (version and phase, days left, end time), 5★ portraits large and 4★ small, an "Owned" tag on characters you have, then the next banner or the next expected phase. |
| `.set-row` | Settings row: title and muted description on the left, control on the right. |
| `Logo` (`src/Logo.jsx`) | A four-point compass rose in gold `#FFD47D` on a dark `#16191D` rounded tile with a `#2A2E33` hairline and a dark centre dot (the dot is dropped below 20 px). `public/icon.png` and `public/tray.png` use the same mark. Don't replace it with an emoji or another symbol. |

**Do**
- Use short names for Genshin characters ("Ayaka", "Kazuha", "Raiden") via `shortName()`, and put the full name in the tooltip.
- Use empty states that are one line plus a muted hint.
- Show a value on hover in a fixed place (the widget header note) rather than in floating popups.

**Don't**
- Don't add borders, shadows or gradients to plain UI chrome.
- Don't use more than one accent colour per view, besides the semantic green and red.
- Don't add explanatory paragraphs, emojis or "Welcome!" copy.
- Don't show live/ticking time, "LIVE" badges or seconds.

---

## 5. Data and behaviour rules

- **Tracking** (`electron/tracker.cjs`). One `tasklist` call every 20 s, with no polling in the renderer. Sessions under 60 s are dropped. On a crash, an open session is closed at its last-seen time.
- **Storage** (`electron/store.cjs`). One JSON file in userData, written atomically with batched (debounced) writes.
- **Demo data** (`electron/demo.cjs`). Generated in memory only, **never saved and never mixed** into real data. It is on by default for now, and the "Demo data" chip shows while it is on.
- **Settings** (`electron/settings.cjs`). Every setting has a default and a validator. Add new settings there, and unknown keys are rejected.
- **Account** (`state.account`). This is a placeholder for future sign-in and sync, so keep the UI slot in Settings → Account.
- **Notes** (`state.notes`). One short note per day, keyed `YYYY-MM-DD`, saved with `set-note`. Empty text deletes the note.
- **Patches** (`electron/games/<id>.cjs` → `patches`). Known version dates plus `cycle` (days between versions), `open` (when servers are back after maintenance) and `phase2`/`phase2At` (days after the update and server time for phase 2 banners, Europe server). The calendar shows known dates and projects the next ones as expected. Add new dates when they are announced.
- **Banners** (`electron/banners.cjs`). Character banners come from paimon.moe's `banners.js` on GitHub, fetched every 6 hours, parsed as text (never run) and cached as `banners.json` in userData. `banners-snapshot.json` (and `events-snapshot.json`) are the built-in fallback; the weekly routine refreshes them with `npm run data:check -- --refresh` (see docs/ROUTINES.md). Start and end are Europe server time (UTC+1), except a start with `timezoneDependent` or an end with `timezoneDependentEnd`, which are UTC+8 (same as paimon.moe's timeline).
- **Builds** (`electron/builds.cjs`). Level, constellations, talents, weapon, relics and stats come only from the screen scanner and from values the player sets with Edit on the character page (`manual`, saved with the scans; they win over scanned values). There is no online sync. With demo on and no scans, `demo.BUILDS` and `demo.SCANS` are shown (never saved). A stale `enka.json` from older versions is deleted from userData at start.
- **Screen scanner** (`electron/scanner.cjs`, `scan-image.cjs`, `scan-parse.cjs`). While Genshin runs and the `scanner` setting is on, the screen is captured every 2.5 s, the character name at the top is read with local OCR (tesseract.js, `asarUnpack` in package.json) and, once the right-hand panel has stood still for two checks, the panel is read and parsed: Attributes (and Details), Weapons, Artifacts overview (sets) and single pieces, Talents and Constellation (padlock icons counted from pixels). Results are saved per character in `scans.json` in userData and turned into builds keyed by the game's character id (the `enka` field in `genshin-details.json`, `mergeBuilds`). Only the screen is read: never game memory or network traffic, and images are never saved. Region positions are fractions of a 16:9 area, measured on 2560x1440 screenshots; `test/fixtures/scan-mualani.json` holds real OCR text from those screenshots.
- **Character details** (`src/data/genshin-details.json`). Profile, talents, constellations, costs, materials, weapon names and icons, set names, constellation drawing (`consArt`), built by `scripts/genshin-details.cjs` from the npm package `genshin-db` and Enka.Network's `store/gi/avatars.json` (build-time input only; the app itself never calls Enka). It is loaded only when a character page opens. Re-run the script when new characters come out. Images (static game icons) load from `enka.network/ui/<name>.png`, with the tall art from paimon.moe on GitHub first.
- **Updates** (`electron/updater.cjs`). electron-updater is active only in the packaged app once a `publish` source exists.

---

## 6. Adding a game

1. Create `electron/games/<id>.cjs` (copy `nte.cjs`) and add its id to `LIST` in `electron/games/index.cjs`. The field list is at the top of that file; `validate()` stops the app and the tests if a file is wrong.

```js
module.exports = { id: 'wuwa', name: 'Wuthering Waves', short: 'WuWa', processes: ['Client-Win64-Shipping.exe'],
  accent: '#9AD0FF', features: [], patches: { cycle: 42, open: '11:00 UTC+8', known: [['3.0', '2026-12-01']] } };
```

2. `processes` is the game's own .exe, never the launcher. `icon` and `art` are optional: without them Atlas draws an icon and a banner from the name and `accent`. Add real images to `public/` when you have them.
3. Each value in `features` adds a tab, but only if `src/games/index.js` has a module for that game (characters, find, label, elements…). Shared UI reaches game data only through `gameModule(id)`, `features(game)`, `characterGroups(games)` and `characterNames(id)`.
4. Add a test in `test/games.test.cjs` for anything new about the game.

---

## 7. File map

```
electron/  main.cjs (window, tray, IPC) · banners.cjs · builds.cjs · scanner.cjs · scan-image.cjs · scan-parse.cjs · tracker.cjs · store.cjs · settings.cjs · demo.cjs · updater.cjs · games/ (one file per game + index.cjs) · preload.cjs
src/       App.jsx (rail + routing) · Logo.jsx · time.js (all time/stat maths) · games/ (index.js game modules · registry.js · genshin.js character data) · character.js (character page logic) · styles.css
src/       StackChart.jsx (stacked per-game bars) · Calendar.jsx (month calendar with game events and notes)
src/pages/ Home.jsx (Library: week, streaks, records) · Wrapped.jsx (year/month recap, #/wrapped/2026 or #/wrapped/2026-12) · Game.jsx (banner + tabs) · Stats.jsx (overview widgets) · Characters.jsx · Character.jsx · Banners.jsx · Settings.jsx
public/    icon.png · tray.png · icons/<game>.png (official game icons) · genshin/avatars/*.png · genshin/elements/*.png · genshin/splash.png
```

## 8. How to check your change

```
npm run shot      # builds, then renders shots/*.png (1280 and 900 px wide, plus tall versions) using demo data
npm start         # run the app
npm run dist      # build the Windows installer in release/ (no upload)
```

## 9. Releasing an update

The source repo (`matfelhau/atlas`) is private. Installers are published to the **public** repo `matfelhau/atlas-releases`, and the installed app checks it every 4 hours.

1. Bump `version` in `package.json` (e.g. 0.1.1 → 0.1.2). Each release needs a new version.
2. Make sure the environment variable `GH_TOKEN` is set: a fine-grained GitHub token with **Contents: read and write** on `atlas-releases` only. Never commit it or paste it into code.
3. Commit everything, then run `npm run release`. This:
   - writes release notes from the commit subjects since the previous `v*` tag (commits named `Release x.y.z` and merges are left out),
   - builds and uploads `Atlas-Setup-<version>.exe`, `latest.yml` and the blockmap to a GitHub release with those notes,
   - tags the commit `v<version>` in this repo and pushes the tag.
   It stops before building if there are uncommitted changes or the tag already exists. Run `npm run release:notes` first to preview the notes. Write commit subjects as short, user-facing lines, since they become the notes.
4. Running apps download the update in the background and show **Restart to update** in Settings → About; otherwise it installs on the next quit.

### Releasing from GitHub Actions

`.github/workflows/release.yml` runs `npm run release` on a Windows runner when a version tag is pushed. Use either this or step 3 above, not both for the same version. If you run step 3, its tag push starts the workflow too, but the workflow sees the installer is already published and only syncs the notes.

1. One-time: add the fine-grained token above as the repo secret `ATLAS_RELEASES_TOKEN` (Settings → Secrets and variables → Actions).
2. Bump `version` in `package.json`, commit and push.
3. Tag the commit with the same version and push the tag: `git tag v0.1.3 && git push origin v0.1.3`. The workflow fails if the tag and `package.json` disagree. It writes the release notes from the commits since the previous tag.

To rewrite the notes of a release that is already out, run `npm run release:sync-notes -- <version>` (needs the `v<version>` tag here and `GH_TOKEN`).

Always look at `shots/` before you finish. The design must still work at a 900 px window width.
