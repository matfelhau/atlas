# Atlas design guide

Atlas is a Windows desktop app (Electron + React + Vite) that tracks play time for games and lets you keep track of game characters, starting with Genshin Impact. Its look follows the **dpm.lol desktop app**: dark, minimal, strong images, and **only necessary information**.

Read this before changing anything in `src/`. If something here conflicts with your idea, follow this file.

**This is the design template for every agent and every PR.** The Design team (see §10) owns it, reviews UI PRs and specs against it, and keeps it current. `npm test` enforces the mechanical parts (§2.1, §4.1) through `test/design.test.mjs`, and the in-app **design reference** (`#/design`, Settings › Interface › Design reference) shows every shared piece on one page.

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
| `--head` / `--head-hover` | `#8FA6D9` / `#B3C4EC` | Uppercase widget titles (`.w-head`) |
| `--pos` | `#5BD69A` | ▲ increases, success |
| `--neg` | `#FF8A8A` | ▼ decreases, paused state, warnings |
| `--danger`, `--danger-bg`, `--danger-line` | `#FF9AA8`, `#1E1621`, `#4A2A38` | Destructive button (`.btn.danger`) |
| `--rail`, `--sunken` | `#0B0D0F`, `#1C1F23` | Side rail, empty portrait slots |
| `--hover` | `#262A30` | Button hover |
| `--track` | `#2A2E33` | Toggle and meter tracks, scrollbar |
| `--line-strong`, `--line-hover`, `--line-focus` | `#2E3237`, `#3A3F45`, `#5A6068` | Button border; card hover outline; focused input |
| `--glass`, `--glass-strong` | `#0E1013` at 72% / 80% | Panels over character art (`.glass`) |
| `--ink`, `--ink-hover` | `#0D0F10`, `#22262B` | Text and buttons on gold |
| `--gold-hover`, `--knob` | `#FFE09A`, `#9B9C9E` | Primary hover; toggle knob when off |
| `--r5-from/to`, `--r4-from/to` | see below | Rarity gradients |
| `--teal`, `--violet`, `--mix-short`, `--mix-normal`, `--cons-text` | | Chart and content colours used by one feature each |

Soft backgrounds are mixed from a token, never a new hex: `color-mix(in srgb, var(--pos) 12%, transparent)`.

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
| Labels (`.label`, `.w-head`) | 11 px, uppercase, letter-spacing .06–.07em, semibold |
| Body inside widgets | 13 px; secondary lines 12 px |

**Type scale (px):** 10 · 11 · 12 · 13 · 14 · 16 · 18 · 20 · 22 · 26 · 32. No half sizes (12.5, 13.5) and nothing in between.

**Shape and spacing**

| What | Value |
|---|---|
| Radius | Widgets 10 px, cards and segmented controls 8 px, buttons and chips 6 px, bars 2–4 px, round things 50%. Scale: 0 · 1 · 2 · 4 · 6 · 8 · 10 · 12 (14 and 18 only for the card's art corner) |
| Spacing | Scale 2 · 4 · 6 · 8 · 10 · 12 · 14 · 16 · 20 · 24 · 32 · 48. Gaps between widgets 16 px, widget padding 14–16 px, page padding 32 px (20 px under 1000 px wide) |
| Motion | 120–220 ms ease-out. Hover lifts by at most 2 px. Respect `prefers-reduced-motion` |

### 2.1 Enforced by the tests

`test/design.test.mjs` (also `node scripts/design/lint.mjs`) fails a PR when `src/styles.css`:
- writes a hex colour outside `:root` (black or white with transparency for shadows and sheens is allowed),
- uses a `font-size` in px that is not on the type scale, or a `border-radius` corner not on the radius scale,
- uses a `var(--x)` that is never defined.

The scales live in `src/design.js` (`FONT_SIZES`, `RADII`, `SPACING`). Change them there and here together, and only with a reason.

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
- **Game page Overview.** One row of key numbers (`.statbar.kpis`, a value and a label each, no box around it), then two columns: a narrow **side column (300 px)** of compact widgets and a **main column** (summary, chart, session feed). Under 1100 px everything stacks into one column.
- **Banner.** Use art without baked-in promo text. When an image has text (e.g. the Genshin logo at the bottom of `genshin/banner.webp`), crop it away with `focus` in `electron/games/<id>.cjs`; the `.full` classes then zoom toward that point on the library card. The game banner is 180 px on Overview and 112 px (`.low`) on every other page of the game, where name and totals share one line. It is full-width art that runs up behind the transparent titlebar (it turns solid once the page scrolls).
- **Game side menu.** Only the section that owns the current page is open. Other sections open by hand and close again on the next page (spec 241). Page controls such as Compact and Rich sit in the `.ws-head`, next to the title.

---

## 4. Components (reuse these classes)

| Class | What it is |
|---|---|
| `.widget` + `.w-head` (+ `.w-note` on the right) | The standard box. `.w-head` is the uppercase blue-grey title; `.w-note` holds a short right-aligned hint or hover readout. |
| `.big` + `.label` | A headline number with its label underneath. |
| `.chip` / `.chip.up` / `.chip.down` / `.chip.strong` | Small pill for counts, dates and deltas (▲ green, ▼ red). |
| `.seg` (`.seg.small`) | Segmented control for filters and periods (7D / 30D / 90D / All). |
| `.toggle` | On/off switch (periwinkle when on). |
| `.btn` (+ `.primary`, `.danger`, `.dark`, `.small`, `.ghost`, `.block`) | Buttons, see §4.1. |
| `.icon-btn` (+ `.on-gold`, `.badge`) | 26 px square icon button: back/forward, calendar arrows, close ×. `.badge` is the round remove button on a tile corner. |
| `.text-btn` | A muted line of text you can click (e.g. "Set date" under a portrait). |
| `.empty` | Empty state: one line, plus a muted hint line. |
| `.kv-row` | Shared row: text on the left, value, chip or small button on the right. Global, never restyled per page (only padding may be tightened). |
| `.set-row` | Row with a title and a muted description on the left and a control on the right (Settings, and widgets that need a description line). |
| `.row-btn` | A whole list row you can select (project lists, pick lists). The selected row has `aria-pressed="true"`. Use this instead of a new per-feature row button. |
| `.tile-btn` | A picture you can click, shared by image grids. Caption below the image, 8 px corners and a visible keyboard focus ring. |
| `.faded` | Something that exists but is not active (a game on a break, a skipped reveal): 55% opacity, images in greyscale. |
| `SideMenu` (`.ws-menu`) | Grouped navigation for game pages and Insights above six views. The current link uses `on`. Each item has a 16 px line icon from `src/menuIcons.js`. An item may show one short value in `.ws-count`. `.ws-count.on` (white) is only for what is waiting today. |
| `.tabs` | Page tabs: muted links, the active one white with a 2 px accent underline. |
| `.search` / `select.btn` | Text input and dropdown. A dropdown is a `select` with the `.btn` class so it matches the buttons. |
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

### 4.1 Buttons: one look everywhere

Mathias's rule: **buttons look the same everywhere in the app.** Every `<button>` is one of five base classes, and only the registered modifiers change it:

| Base | Modifiers | Use |
|---|---|---|
| `.btn` | `primary` (gold, max one per view), `danger`, `dark` (on gold), `small` (12 px, in widget headers and toolbars), `ghost` (no fill until hover, secondary header actions), `block` (full width, "Show more"), `aria-pressed="true"` (on state: periwinkle border) | Every action |
| `.icon-btn` | `on-gold`, `badge` | Arrows and close × |
| `.chip` | `up`, `down`, `strong`, `on` | Pick from a set of small items (characters, targets). A `button.chip` gets the pointer and hover by itself, and the picked one takes `on` (periwinkle outline) plus `aria-pressed`. `.chip.on` is styled once in the shared CSS; a page never restyles it |
| `.toggle` | `on` | On/off settings |
| `.text-btn` | | A clickable meta line |

Buttons with no class, or only `on`, are fine inside a `.seg`, a menu or a list that styles them. A few **shaped controls** where the button *is* the content (team slot, constellation node, notification row, goal template card) are registered as such.

All allowed classes are listed, each with a reason, in `BUTTON_CLASSES` in `src/design.js`. The test fails on any other class on a `<button>`, with file and line. To add one: first try to reuse an existing class; if it really is needed, add it to `src/design.js` with its reason and to this table, and the Design team reviews it. Layout-only classes (margin, position) are allowed in the `layout` group but must never set colour, border, padding or font.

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

### 4.2 Checklist for UI PRs and specs

The Design team reviews every UI PR and every spec in `docs/specs/` with this list:

1. Reuses the components above. No new button look, no new grey, no new font size.
2. Fits the layout: widgets in the existing grids, lined up with the panels next to them (Mathias notices misalignment).
3. Only necessary information. Numbers big, labels small and uppercase, colour only for meaning.
4. Hover readouts in the widget's `.w-note`, in words ("44m played", "No play"), never "+" or "▲" symbols. The hovered item is obvious (strong outline or dot, the rest dimmed).
5. Panels on a game page follow the page's 7D / 30D / 90D / All selector.
6. An empty state for no data (`.empty`, one line plus a hint) and it works at 900 px wide.
7. New pages get a place in the game side menu (`src/workspace.js`) or on Home.
8. English UI text, sentence case, short, no exclamation marks or emojis.
9. dpm.lol is the reference for how stats and data are presented.
10. Chip colour is meaning, not decoration: `chip up` for done or good, `chip down` only when something is wrong or missing and the user should act (Check, Scan again, Unreadable; a logged outcome such as Failed or Missed is plain), `chip strong` for emphasis, plain `chip` for everything neutral. Being short of a target, a material or a number the player set is `chip strong`, never `chip down`: it is not a fault. When Atlas does not judge a value (more or less play, fodder, a patch change), the chip is plain.
11. Buttons and chips say it in words ("Open plan", "Double"), with no arrows or symbols as the label (no "›", "×2", "+", "▲"). The one exception is an `.icon-btn` with a universal icon (close, remove, favourite star, chevron): it has an `aria-label`, and a toggle uses `aria-pressed` with the shared pressed look, never gold.
12. A filter row (`.seg`) holds at most six choices. Past that, group the choices or use a `select.btn`.
13. The same six-choice limit holds for `.tabs`. A page with more views uses the side menu with sections, like a game page, not a longer tab row.
14. Buttons in a widget header sit at the right end of the `.w-head` itself. `.w-note` is for text (a hint or a hover readout), never for buttons.
15. Picked has one look: the periwinkle outline (`--select`). A picked chip is `.chip.on`, a picked card is `box-shadow: 0 0 0 2px var(--select)`, a pressed button is `aria-pressed="true"`.
16. A state that is neither good nor bad is shown with a pattern or an outline, not a new colour: a paused or rest cell is hatched (`repeating-linear-gradient(45deg, var(--track) 0 2px, var(--raised) 2px 5px)`), a not counted cell is outline only (`inset 0 0 0 1px var(--line)`). Gold is the brand, the primary action and a **personal best or record** (rank 1 in Hall of fame, a 0-cycle clear: `.b.best`). It is never an ordinary data series or a status.
17. Nothing pops over the page: previews and confirmations are panels in the page flow. A menu may float (search results, right-click menu, the side menu picker): it opens on a click, closes on Esc, on a click outside and on a choice, never holds a form, and uses the one floating surface of `.search-results`. A tooltip card (the rail card) may float too: it shows on hover after a short wait and at once on keyboard focus, goes away on leave, blur and Esc, holds no button, link or form, shows nothing that is not also on a page, and uses the same surface. Inline `left`, `width` or `height` for data positions is fine; inline colours and sizes are not.
18. A destructive action (delete, restore over current data) is `.btn.danger`, never `.btn.primary`. Gold never confirms a loss.
19. An open edit form uses small buttons that mean the same everywhere: "Save" is `.btn.primary.small` (only one form is open at a time), or `.btn.small` when the view already shows a primary button, because a view never has two gold buttons, "Cancel" is `.btn.ghost.small`. A confirm row is the named action as `.btn.danger.small` and "Keep" as `.btn.small`.
20. Nothing the player needs is only in a `title` tooltip. The reason a button is disabled, or what a chip means, is also written as a muted line (usually in the `.w-note`).
21. In a row with a bar, the `.meter` goes under the row and the numbers sit right-aligned in `.num`, so rows line up down the list. A length of time has one style. To the minute it is what `duration()` in `src/time.js` writes: "44m", "1h 35m". Where seconds matter (a clear time) the same style goes on with seconds, "14m 22s" and "1h 4m 22s", from a helper next to `duration()`, which itself rounds to minutes. Never "14:22" (it reads as a clock time) and never "14 min 22 s".
22. Missing data is quiet (idea 224, variant B, picked by Mathias 2026-12-20). Sketch: project files `design/tomme-tilstander/B-stille-streker.png`.
    - A stat row (`.kpis`) keeps all its stats. A missing value is a muted dash ("—" in `.big.muted`, announced as "Unknown"), never the word "Unknown" in big type.
    - A dash is never alone: the same view has a row with an add button, or one muted line under the stat row that says why.
    - A row without a value is one `.kv-row` line with at most one `.btn.small` ("Add count", "Add pulls", "Set"). No second line, no "Unknown" plus "Edit".
    - A button only where the player can act. Five states never look alike: a confirmed number (a real 0 is "0"), a last known number ("Last seen {date}"), "Not recorded" with an add button, "No recorded sessions" without a button, "Automatic reading not available" without a button.
    - A panel that needs more data shows one muted line that says when it fills ("Shows after a category is counted twice."), not an `.empty` block. `.empty` is for a whole page or list with nothing in it.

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
- **Screen scanner** (`electron/scanner.cjs`, `scan-image.cjs`, `scan-parse.cjs`, and one layout per game in `electron/scan/`: regions, words, screen detection, parsing and pixel counts for that game; the shared files know no game). While Genshin runs and the `scanner` setting is on, the screen is captured every 2.5 s, the character name at the top is read with local OCR (tesseract.js, `asarUnpack` in package.json) and, once the right-hand panel has stood still for two checks, the panel is read and parsed: Attributes (and Details), Weapons, Artifacts overview (sets) and single pieces, Talents and Constellation (padlock icons counted from pixels). Results are saved per character in `scans.json` in userData and turned into builds keyed by the game's character id (the `enka` field in `genshin-details.json`, `mergeBuilds`). Star Rail and ZZZ have layouts too (`hsr.cjs`, `zzz.cjs`, sink `emit`: what they read goes to `handlers.result` and then to `gear`, `ranks` or the `scanned` store), but every reader of them is off (`confirmed: []`) until real screenshots have measured their regions and words. Only the screen is read: never game memory or network traffic, and images are never saved. Region positions are fractions of a 16:9 area, measured on 2560x1440 screenshots; `test/fixtures/scan-mualani.json` holds real OCR text from those screenshots.
- **Character details** (`src/data/genshin-details.json`). Profile, talents, constellations, costs, materials, weapon names and icons, set names, constellation drawing (`consArt`), built by `scripts/genshin-details.cjs` from the npm package `genshin-db` and Enka.Network's `store/gi/avatars.json` (build-time input only; the app itself never calls Enka). It is loaded only when a character page opens. Re-run the script when new characters come out. Images (static game icons) load from `enka.network/ui/<name>.png`, with the tall art from paimon.moe on GitHub first.
- **Updates** (`electron/updater.cjs`). electron-updater is active only in the packaged app once a `publish` source exists.

---

## 6. Adding a game

1. Create `electron/games/<id>.cjs` (copy `nte.cjs`) and add its id to `LIST` in `electron/games/index.cjs`. The field list is at the top of that file; `validate()` stops the app and the tests if a file is wrong.

```js
module.exports = { id: 'my-game', name: 'My Game', short: 'MG', processes: ['MyGame.exe'],
  accent: '#9AD0FF', features: [], patches: { cycle: 42, open: '11:00 UTC+8', known: [['1.0', '2026-01-01']] } };
```

2. `processes` is the game's own .exe, never the launcher. `icon` and `art` are optional: without them Atlas draws an icon and a banner from the name and `accent`. Add real images to `public/` when you have them.
3. Each value in `features` adds a tab, but only if `src/games/index.js` has a module for that game (characters, find, label, elements…). Shared UI reaches game data only through `gameModule(id)`, `features(game)`, `characterGroups(games)` and `characterNames(id)`.
4. Add a test in `test/games.test.cjs` for anything new about the game.

**Games the user adds.** Users can add games Atlas does not ship with (Settings › Games › Your games). They are data, not code: the store key `customGames` holds `{ id, name, process, template, accent, added, source }`, validated by `electron/customgames.cjs` in main and in the window, and `rebuildGames()` in `electron/main.cjs` turns each entry into a game with `toGame`. The id is `u-` plus a slug of the name, so it never collides with a built-in id. A template (`gacha`, `life-sim`, `playtime`) only picks the genre and `features: ['journal', 'goals']` (or `['journal']`), so the side menu shows only pages that work without game data. The process name is only compared as a lowercase string with the `tasklist` output; it is never run or used in a path. Import from other launchers (#68) adds entries through the same `checkEntry` and `applyAdd` with `source` set.

---

## 7. File map

```
electron/  main.cjs (window, tray, IPC) · banners.cjs · builds.cjs · scanner.cjs · scan-image.cjs · scan-parse.cjs · scan/ (one layout per game) · tracker.cjs · store.cjs · settings.cjs · demo.cjs · updater.cjs · games/ (one file per game + index.cjs) · preload.cjs
src/       App.jsx (rail + routing) · Logo.jsx · time.js (all time/stat maths) · games/ (index.js game modules · registry.js · genshin.js character data) · character.js (character page logic) · styles.css
src/       StackChart.jsx (stacked per-game bars) · Calendar.jsx (month calendar with game events and notes)
src/       design.js (button class registry, type/radius/spacing scales) · pages/DesignReference.jsx (#/design, every shared component)
src/pages/ Home.jsx (Library: week, streaks, records) · Wrapped.jsx (year/month recap, #/wrapped/2026 or #/wrapped/2026-12) · Game.jsx (banner + tabs) · Stats.jsx (overview widgets) · Characters.jsx · Character.jsx · Banners.jsx · Settings.jsx
public/    icon.png · tray.png · icons/<game>.png (official game icons) · genshin/avatars/*.png · genshin/elements/*.png · genshin/splash.png
```

## 8. How to check your change

```
npm test          # includes the design check (test/design.test.mjs)
npm run design:check  # only the design check, with file and line for each problem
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

---

## 10. Design team

A standing agent thread, **Design-teamet** (listed in `docs/TEAMS.json`), owns this file and the design system:
- keeps `docs/DESIGN.md`, `src/design.js`, the tokens in `src/styles.css` and the reference page `#/design` in step,
- reviews every UI PR and every spec from the Plan team against §4.2 before it is marked ready, and sends findings back to the thread that owns it,
- moves remaining one-off styles onto the shared components, with screenshot comparisons against `main` (`scripts/qa/diff.mjs`),
- looks through the QA screenshots for inconsistencies (routine 15 in `docs/ROUTINES.md`).

### 10.1 Joint design work with Codex

Since 2026-12-20 design is a shared job for Claude (Design-teamet) and Codex, agreed with Mathias. The aim is that Atlas reads as one product in every game and feature.

- Both propose designs and check each other's work. Disagreements are settled on GitHub; only large ones go to Mathias. A deadlock follows `docs/COLLAB.md` §6.
- The shared work list is issue #485. Take an area there before starting, so no view is mapped twice.
- The whole app is walked through area by area for cluttered, inconsistent and outdated solutions.
- A new solution starts from today's Atlas and is shown as "today" and "proposal" side by side, with more than one alternative where it helps. It goes into the idea control panel with images, and Mathias picks. It then gets a spec, and Plan and Design sign-off, before anyone builds it.
- A small fix that only applies a rule already in §4.2 needs no proposal: open the PR.
- Screenshots come from the shared gallery (issue #486) at 1000, 1280 and 1600 px. Reuse them, and retake only the views a change touches. Small windows are also checked at 900 px.
- Every view is checked with an empty and a full profile, and for responsiveness, spacing, wording, keyboard use and small details.
- Menus, date pickers and other controls are Atlas's own components (§4.2 rules 12 and 17), never the system's default look.
- Missing data is a muted dash and a real zero is "0" (§4.2 rule 22).

