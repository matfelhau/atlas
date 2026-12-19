# Scanner support for Star Rail and ZZZ

**Status:** Ready to build · Design OK (2026-12-19) · No idea number · Source: `docs/IDEAS.md` build waves, "Wave G, Star Rail and ZZZ … Needs scanner support per game first (HSR/ZZZ screen layouts + parse fixtures)" · Unblocks the deferred scanner criteria in #61, #62 and #65 · Every new reader ships switched off

## What it is
The screen scanner becomes game-modular. Everything that is about one game (screen regions, anchor text, screen detection, text parsing, pixel counts, idle readers, words) moves out of the shared scanner files into one layout module per game. Genshin keeps reading exactly as today through its own layout. Honkai: Star Rail and Zenless Zone Zero get layout modules and a text-parse layer tested with synthetic OCR text, but **no reader for them runs** until real screenshots confirm the regions and wording (see Open questions). No mockup: this is plumbing with four changed UI strings.

**Hard constraints (unchanged, restated for every layout):**
- The scanner reads pixels of the game's own screen only, and only while that game's process runs. A frame without the layout's anchor is dropped unread.
- Images are never saved. Frames, crops and Review crops live in memory only. Only OCR text reaches the repo as fixtures.
- No memory reading, no injection, no network sniffing, no input automation (Atlas never clicks, types or scrolls in a game).
- Never invent game data. A value that is not read is `null` and shows "Unknown". A word, limit or region that is not confirmed is marked unconfirmed and keeps its reader off.

## Where it lives
No new page, view or menu item. Changed text only: Settings › Games › **Read character screens**, and `{game}` › Account › Scanner › Health and Activity (`src/workspace.js` page `scanner`, unchanged). Star Rail and ZZZ get the `scanner` feature in the later PR that confirms their first reader, not here.

## Data
- **Layout per game:** new folder `electron/scan/`. `index.cjs` has `LIST = ['genshin', 'hsr', 'zzz']`, `layoutFor(gameId)`, `validate(layout)` and `active(layout)` (the confirmed reader ids). One file per game:
```js
module.exports = {
  id: 'hsr',
  measured: null,      // { size: [2560, 1440], version: '4.8', date: '2026-12-20' } once measured on real screenshots
  confirmed: [],       // reader ids that are switched on. Empty means the game is never captured
  unmeasured: [],      // only the first layout may list readers here (see Open question 4)
  regions: { head: [x0, y0, x1, y1], panel: [x0, y0, x1, y1] },   // fractions of the 16:9 area, as rect() takes them
  ocr: { head: ['warm', '6'], panel: [['bright', '6'], ['warm', '3']] },   // binarize mode and tesseract psm per pass
  screens: ['attributes', 'weapon', 'piece', 'rank'],   // reader ids, also the scanlog screen ids
  sink: 'emit',        // 'record': kept per character in scans.json (the first layout). 'emit': handed to handlers.result
  WORDS: [],           // every on-screen word the parser matches that is not in the game file, each with a source comment
  anchor(headText, data),          // -> { id, name } | null: the character named at the top of a character screen
  detect(text, ctx),               // -> reader id | null
  parse(screen, passes, ctx),      // -> patch | null. ctx: { data, char, game, words, pixels }
  pixels(frame),                   // optional -> object | null: values counted from pixels (unlocked rank nodes)
  idle: [],                        // optional [{ id, handler, run(scanner, frames, now) }]: readers used when no character screen is open
  summary(result, name),           // -> short text for the last read
};
```
- **Words:** slot labels and stat labels come from `game.gear` in `electron/games/<id>.cjs` (#61, HoYoWiki sources named there), the rank word from `game.ranks`, character names from `src/data/hsr-characters.json`. Anything else (level label, piece level format, the Light Cone and W-Engine rank words) is `null` in the layout until read off a real screenshot. A `null` word makes its field `null`.
- **ZZZ data gap:** `electron/games/zzz.cjs` has no `gear` schema and there is no agent list (`src/games/zzz.js` comes with #62). The ZZZ layout ships with the interface, guessed regions and `confirmed: []`. Its parsers are the shared ones, tested with a made-up schema.
- **Patch shape for `emit` layouts**, one key per read: `{ attributes: { level, levelMax, stats: { [propId]: number } } }`, `{ weapon: { name, id, level, rank } }`, `{ piece: { slot, set, level, rarity: null, main: { prop, value }, subs: [{ prop, value, rolls: null }] } }` (the `cleanWorn` shape in `electron/gear.cjs`), `{ rank: n }`.
- **Confidence:** lowest tesseract word `conf` among the words holding the read digits, `null` when none (`fieldConfidence` rule in `electron/scan-confidence.cjs`).

## Behaviour and edge cases
- One `Scanner` per layout, sharing one `capture` and one OCR worker. A scanner is enabled when `settings.scanner` is on, its game runs (`tracker.running.has(id)`), `preview.yieldsScanner` is false and `active(layout)` is not empty. With `confirmed: []` the screen is never captured for that game.
- `validate` throws (app start and tests) when: a `confirmed` or `unmeasured` id is not in `screens` or `idle`, a layout other than the first uses `unmeasured`, a layout has confirmed readers but `measured` is `null`, a region is not four fractions with `x0 < x1` and `y0 < y1`, or a confirmed reader has no entry with `source: 'screenshot'` in `test/fixtures/scan-<id>.json`.
- The tick is the same for every layout: capture, OCR `regions.head`, `anchor`, wait until `regions.panel` stood still for two checks, read the passes in `ocr.panel`, `pixels`, `detect`, `parse`. A detected reader that is not active is skipped silently: nothing saved, nothing logged.
- `sink: 'record'`: today's flow (Review hold, `applyScan`, `scans.json`, value history), unchanged.
- `sink: 'emit'`: the scanner calls `handlers.result(gameId, { char, screen, patch, conf }, now)`, which returns `'saved'`, `'unchanged'`, `'unsure'` or `null`. The status is logged in `scanlog`. `null` logs nothing.
- Routing in `electron/main.cjs`: `piece` goes to `Gear.recordWorn`, `rank` to `Ranks.recordScan`, `attributes` and `weapon` to `Scanned.applyRead`.
- Unsure rule for `emit`: confidence under `UNSURE` (70) and the value differs from the stored one gives `'unsure'` and stores nothing. Equal to stored gives `'unchanged'`. There is no Review queue for these games yet.
- `Gear.recordWorn`: the character must be in the game's character list and the slot in `game.gear.slots`. Same main stat and same substats as the stored piece: keep the stored `rolls` and `src`, update `level` and `at`. A different piece replaces it with `src: 'scan'`.
- `Ranks.recordScan`: saves `{ rank, at, src: 'scan' }` when there is no entry, the entry is `scan`, or the read rank is at or above a `manual` rank. A read below a manual rank gives `'unsure'`.
- `parsePiece`: the slot is the first line matching a slot label (`similar`). No slot or no main stat gives `null`. At most four substats, never the main stat again. A percent value on a flat stat maps to the stat with id `{id}-percent` when the schema has it, otherwise the line is dropped. A set is kept as text from the screen (1 to 60 characters) only when it matches `schema.sets` or the layout names the set line. Otherwise `null`.
- `parseEquip`: the name is matched with `findName` against the list. No list or no match: `id: null` and the name as read. No readable name: `null`.
- Old log entries have no `game`. Migration stamps them (see Data model). Multi-game: Health, Activity and "Clear log" count only the open game's entries.

## Files
- New `electron/scan/index.cjs`, `genshin.cjs`, `hsr.cjs`, `zzz.cjs` (shape above), and `electron/scan/genshin-hud.cjs` (the whole of today's `electron/scan-hud.cjs`, which is deleted).
- `electron/scan/genshin.cjs` takes over, with no change in behaviour: `REGIONS`, `CONS_NODES` and `consUnlocked` from `scan-image.cjs`. `STAT_LABELS`, `PROP_LABELS`, `SLOTS`, `readHead`, `detectScreen`, `parseAttributes`, `readFriendship`, `parseWeapon`, `parseArtifact`, `parseSets`, `parseTalents`, the screen switch of `parseScan`, `summary` and `scanCoverage` from `scan-parse.cjs`. `namesFrom`, `mergeBuilds`, `cleanManual`, `ascensionFor`, `show`, and the bodies of `realm`, `bag` and `readHud` (as `idle` entries with handlers `realm`, `bag`, `resin`) from `scanner.cjs`.
- `electron/scan-parse.cjs` keeps `norm`, `similar`, `findName`, `fixDigits`, `lineHas`, `splitUnsure`, `applyScan(record, patch, now, slots)` and gains the shared text layer:
  - `readLevel(text, label = /Lv\.?|Level/)` returns `{ level, max } | null` (today's `levelOf`).
  - `readStats(text, labels, skip)` with `labels: [[label, key, flat]]` returns `{ [key]: number }`.
  - `readProp(line, props)` with `props: [{ id, label, percent }]` returns `{ prop, value } | null`.
  - `parsePiece(text, schema, words)` and `parseEquip(text, list, words)` as described above.
  - `parseScan(scan, data, layout)` returns `{ screen, char, patch } | { char?, error }`.
- `electron/scan-image.cjs` keeps `frame`, `rect`, `at`, `binarize`, `signature`, `same`, `darkShare` (now exported) and `selectedCell`.
- `electron/scanner.cjs`: constructor `new Scanner(dir, { layout, game, capture, encode, ocr, data, enabled, handlers, review, onReview, onValues, onRead, onChange })`. `handlers` replaces `onRelic`, `onRealm`, `onResin`, `onBag`. `emit(event, ...args)` and `has(event)` (an idle reader runs only when its handler exists). `dir: null` reads and writes no file. Probe texts use `game.short`.
- `electron/scan-confidence.cjs`: add `lowest(words, values)` returning the lowest `conf` or `null`.
- `electron/scanlog.cjs`: entries get `game`. `SCREENS` and `SLOTS` are removed: a screen is valid when it matches `/^[a-z][a-z-]{1,23}$/`, and `changedFields` takes the slots found in the two records. Add `forGame(log, gameId)`.
- New `electron/scanned.cjs`: `cleanScanned(value, games)`, `read(all, games)`, `applyRead(all, games, gameId, charId, patch, conf, now)` returning `{ all, status } | null`.
- `electron/gear.cjs`: `recordWorn(all, games, gameId, { char, slot, piece }, conf, now)` returning `{ all, status } | null`. `electron/ranks.cjs`: `recordScan(all, games, gameId, charId, rank, conf, now)`, same return.
- `electron/main.cjs`: `startScanners()` builds `scanners[id]` for each layout whose game is installed. `scanner` stays the first layout's instance for the manual, review and backup IPC. `state.scanner[id]` for each game with active readers. `state.scanned`. `scan-test` and `clear-scanlog` take `gameId`. `electron/preload.cjs`: `scanTest(gameId)`, `clearScanlog(gameId)`. `electron/builds.cjs`, `electron/demo.cjs`, `electron/gear.cjs`, `electron/progress-text.cjs`, `src/roster.js`, `src/scanRoster.js`: new import paths only. `electron/migrate.cjs`: see Data model.
- New `src/games/genshin-scan.js` exporting `SCAN = { screens: { [id]: label }, fields: { [field]: label }, slots: { [id]: label } }` (today's `SCREEN_LABEL`, `FIELD` and `SLOT` from `src/scannerHealth.js`), as `scan` in `MODULES.genshin` in `src/games/index.js`.
- `src/scannerHealth.js`: `checks(log, ctx)` row `{ id: 'game', label: ctx.gameName }`. `accuracy(log, now, screens)`, `fieldLabel(f, scan)`, `emptyLog(name)`, `noTest(name)`, `canTest(ctx)` use `ctx.gameName`. `src/scanFeed.js`, `src/pages/ScannerHealth.jsx`, `ScannerActivity.jsx`, `ScanStatus.jsx`: take `game.short` and `mod.scan`. `src/pages/Settings.jsx`: the row text and links are built from the games with active readers (new `state.scanner` keys).
- New `scripts/scan-fixture.cjs`, run as `npx electron scripts/scan-fixture.cjs <gameId> <screenshot.png>`: crops the layout's regions with `rect`, runs `binarize` and the same tesseract passes, and prints `{ source: 'screenshot', size, head, passes }` as JSON. It writes no file and never copies the image.
- Fixtures: `test/fixtures/scan-hsr.json` and `scan-zzz.json`, each `{ [reader]: [{ source: 'synthetic', head, passes, expect }] }`. Tests: see Tests.

## Data model
- New store key `scanned`: `{ [gameId]: { [charId]: { level, levelMax, stats: { [propId]: number }, weapon: { name, id, level, rank } | null, at } } }`. `level` and `levelMax` integers 1 to 100 or `null`. `stats` keys must be ids in `game.gear.props`, values finite and at least 0. `weapon.name` a string of 1 to 60 characters, `id` a positive integer or `null`, `level` 1 to 100 or `null`, `rank` 1 to 9 or `null`. `at` ms. Unknown games, characters not in the game's list and invalid entries are dropped on read. Cleaner `cleanScanned` in `electron/scanned.cjs`, shared by main and the renderer. IPC: none for writing. It is pushed as `state.scanned`. Only the scanner writes it.
- `scanlog.entries[].game`: a game id string of 1 to 40 characters, required. Migration in `electron/migrate.cjs`: an entry without `game` gets `'genshin'` (every old entry is a Genshin read). `0.1.16-scanlog.json` keeps loading.
- `gear[gameId].worn` and `ranks[gameId]` keep their shapes. Scanner writes use `src: 'scan'`, which both cleaners already accept.
- `scans.json` is unchanged and stays Genshin only, so backup format 1 and export files are untouched.
- **Backup.** `scanned` is added to `GAME_SECTIONS` in `electron/backup.cjs`, so it is in every backup, in the restore preview (#155) and in per-game compare. A backup whose only content for a game is `scanned.hsr` lists Star Rail as a game with data.
- `EMPTY` in `electron/migrate.cjs` gets `scanned: {}` on its own line in alphabetical order. New fixtures `test/fixtures/data/<next version>-scanned.json` and `<next version>-scanlog-game.json`. Old fixtures are not edited.

## UI text
- Health row label: "{game.short}" with "Running" or "Not running" (was "Genshin").
- Empty log and Activity hint: "No reads yet. Open a character screen in {game.short} while it is running."
- Test a read with nothing found: "Nothing to read. Open a character screen in {game.short}." Tooltip when the game is closed: "{game.short} is not running."
- Whole roster card: "Start {game.short} to scan."
- Settings row "Read character screens", description: "{names} builds. {scan text}", where `{names}` are the `short` names of the games with active readers joined with ", ". With none: "No game can be read yet."
- Screen and field labels come from `mod.scan`. A screen id without a label shows "Unknown screen".

## Components
- Nothing new. Health rows stay `.kv-row` in a `.widget` with `.w-head`, with `chip up` for "Running" and plain `chip` for "Not running". Empty states stay `.empty` (one line plus a muted hint). The Settings row stays `.set-row` with the existing `.toggle` and `.text-btn` links.
- No new class, colour, grey, font size or button. No `.btn.primary` is added.

## Acceptance criteria
- [ ] With Genshin running and the scanner on, every Genshin screen read before this change is still read, saved and logged the same way. `test/scan.test.cjs`, `test/scan-hud.test.cjs`, `test/scanner-loop.test.cjs` and `test/scan-review.test.cjs` pass with only import paths, constructor options and the added `game` field changed, and no expected value edited.
- [ ] `electron/scanner.cjs`, `scan-parse.cjs`, `scan-image.cjs`, `scan-confidence.cjs`, `scanlog.cjs`, `scanned.cjs`, `src/scannerHealth.js`, `src/scanFeed.js` and `src/pages/Scanner.jsx`, `ScannerHealth.jsx`, `ScannerActivity.jsx` contain no game word, comments included. Game words are, as whole words: every game `id` (any case), and case-sensitive every game's `name`, `short`, `ranks.word`, `ranks.plural`, `stamina.name`, `pulls.currency`, `gear.piece`, `gear.pieces` and every string in a layout's `WORDS`.
- [ ] `electron/scan-hud.cjs` no longer exists. `REGIONS` and `CONS_NODES` are not exported from `electron/scan-image.cjs`.
- [ ] `electron/scan/hsr.cjs` and `electron/scan/zzz.cjs` have `confirmed: []` and `measured: null`. With Star Rail or ZZZ running and the scanner on, `capture` is not called for that game and nothing is written to `scanned`, `gear`, `ranks` or `scanlog`.
- [ ] Setting `confirmed: ['piece']` in a layout without a `source: 'screenshot'` fixture makes `validate` throw, and `npm test` fails.
- [ ] `parsePiece` with the Star Rail schema reads every `source: 'synthetic'` fixture in `test/fixtures/scan-hsr.json` into its `expect` value, and the result passes `cleanWorn` with that schema.
- [ ] Scanner › Health for Genshin shows the row label "Genshin", and the same component rendered with a game whose `short` is "Alpha" shows "Alpha" and "Open a character screen in Alpha" with no "Genshin" in the HTML.
- [ ] A screen id with no label in `mod.scan` shows "Unknown screen". An empty log shows `.empty` with one line and one muted hint.
- [ ] Settings › Games shows "Genshin builds." in the Read character screens row. With no active reader in any layout it shows "No game can be read yet."
- [ ] A data file from before this change loads, and its scanner log entries show under Genshin › Account › Scanner › Activity.
- [ ] No file under `test/fixtures/` or `scripts/` is an image, and `scripts/scan-fixture.cjs` contains no call that writes a file.
- [ ] (Deferred until Mathias supplies the Star Rail screenshots) `measured` is set, each confirmed reader has a `source: 'screenshot'` fixture, Star Rail gets the `scanner` feature, opening a relic fills `gear.hsr.worn` with `src: 'scan'` (#61) and the Eidolon screen updates `ranks.hsr` with `src: 'scan'` (#65).
- [ ] `scanned` is in `Backup.GAME_SECTIONS`. A backup with only Star Rail scan reads shows Star Rail in the restore preview, and restoring it gives back the same `scanned.hsr`.
- [ ] (Deferred until #62 data tasks and the ZZZ screenshots) The ZZZ layout uses the real schema and agent list, and an equipped W-Engine is stored in `scanned.zzz` (#62 "Used by").

## Tests
- `test/scan-layouts.test.cjs` (new): `validate` passes for the three layouts. Each throw case above. `active` returns `confirmed` plus `unmeasured`. `hsr` and `zzz` have no active reader. The game-word check over the listed files, with the word list built from `electron/games/*.cjs` and the layouts.
- `test/scan-text.test.cjs` (new, made-up schema with slot "Alpha" and stats "Zed" and "Zed-percent"): `readLevel` with both labels, "7" read for "/", level above max gives `null`. `readStats` longest label first, skip pattern, flat rounding. `readProp` flat, percent mapped to `{id}-percent`, percent with no such stat dropped, unknown label `null`. `parsePiece`: full piece, no slot, no main stat, five substat lines keeps four, main stat repeated as substat dropped, set from `schema.sets`, unknown set `null`, level word `null` gives `level: null`. `parseEquip`: list match, no list keeps the name with `id: null`, no name `null`, rank word `null` gives `rank: null`. `lowest`: several words, no words `null`.
- `test/scan-hsr.test.cjs` (new): every synthetic fixture parses to its `expect` and passes `cleanWorn`. `anchor` finds a character from `hsr-characters.json` and returns `null` for other text. `detect` returns `null` for text of a reader with a `null` word.
- `test/scanner-loop.test.cjs` (extend, fake layout): inactive layout never calls `capture`. Active `emit` layout calls `handlers.result` once per still picture. A detected but inactive reader logs nothing. Handler status `saved`, `unchanged`, `unsure` each logged with `game`, and `null` not logged. An idle reader without its handler does not run. `dir: null` writes no file.
- `test/backup.test.cjs` (extend): `GAME_SECTIONS` includes `scanned`. A backup holding only `scanned: { hsr: { … } }` shows Star Rail in `compare` and the restore preview, and restore brings the section back unchanged.
- `test/scanned.test.cjs` (new): `cleanScanned` valid, unknown game, unknown character, stat key outside the schema, level 0 and 101, name of 61 characters. `applyRead` saved, unchanged, unsure and different (nothing stored), unsure and equal (unchanged), attributes then weapon merge into one entry.
- `test/gear-store.test.cjs` (extend): `recordWorn` new piece, same piece keeps typed `rolls`, different piece replaces, unknown slot or character `null`, unsure and different stores nothing. `test/ranks-store.test.cjs` (extend): `recordScan` no entry, over a scan, at or above manual, below manual gives `'unsure'`, rank above `max` gives `null`.
- `test/scanlog.test.cjs` (extend): entry without `game` dropped by `cleanEntry`, `forGame`, screen id pattern, `changedFields` with slots from the records. `test/migrate.test.cjs`: both new fixtures, and old entries get `game`.
- `test/scanner-render.test.mjs` and `test/scanner-activity-render.test.mjs` (extend): game named "Alpha" with a made-up `scan` label map: row label, both empty texts, "Unknown screen", `.empty`, `.kv-row`, `chip up` and plain `chip`, no "Genshin" in the HTML. `test/scanner-health.test.mjs`: `checks`, `canTest`, `emptyLog`, `noTest` with a game name. A Settings render test for both row descriptions.

## Demo data
None. No page is added and nothing new is shown for Star Rail or ZZZ, so `electron/demo.cjs` is not changed. Synthetic fixtures are test input only and are never used as demo data.

## Accepted proposals
None. No Maya proposal covers the scanner.

## Out of scope
Any Star Rail or ZZZ reader actually running. Scanner pages for Star Rail and ZZZ. A Review queue, manual edit, value history or whole roster view for `emit` layouts. Renaming the stored field names of the Genshin record (`talents`, `cons`, `relics`). `src/scanRoster.js` and `src/scanReview.js`. Endgame, Simulated Universe, bag and Bangboo readers (#63, #64, #66, #62 Bangboo). Window capture in place of display capture. A per-game scanner setting.

## Open questions
1. **Screenshots Mathias must provide** before any reader is switched on. Full, uncropped PNG screenshots (the game's own screenshot key or Win+PrtSc), game language English, default UI scale, HDR off, 16:9 fullscreen or borderless. Every screen at **2560×1440** (the size Genshin was measured at), plus the first screen of each list again at **1920×1080** to check scaling. Two characters per screen, one with a long name. Put them in the project files under `scanner/hsr/` and `scanner/zzz/`, never in the repo.
   - Star Rail: (a) the character details screen with level and the full stat list, (b) the Light Cone detail of an equipped Light Cone, (c) the relic detail of one piece in each of the six slots, one of them below max level, (d) the Eidolon screen at E0, at a rank between E1 and E5, and at E6, (e) the Traces screen.
   - ZZZ: (a) the agent stats screen with level and the full stat list, (b) the W-Engine detail of an equipped W-Engine, (c) the Drive Disc detail of one disc in each slot, one below max level, (d) the agent's duplicate rank screen at rank 0, a middle rank and the maximum, (e) the skills screen.
   Default: build everything in this spec now and keep `confirmed: []` until the screenshots arrive.
2. The brief says the scanner reads only the game window. Today `captureScreens` in `electron/main.cjs` grabs each display while the game runs and drops frames without the anchor. Default: keep that, crop to the layout's regions before OCR, and treat true window capture as its own change, because window capture of an exclusive fullscreen game can come back black and needs testing on Mathias's machine.
3. ZZZ has no `gear` schema, agent list or rank word in the repo. Default: the ZZZ layout stays an interface with guessed regions until #62's data tasks are merged. Nothing is filled from memory.
4. Genshin's `hud`, `teapot`, `shop`, `bagDetail`, `bagGrid` and profile readers run today on regions never measured on screenshots. Default: leave them on, listed in `unmeasured` in the Genshin layout so the test names them, and allow `unmeasured` in no other layout.
5. `scanned` has no screen that shows it yet. Default: add the store now so #62 ("Used by") and later stat features read one place, and show nothing until those are built.

## Design sign-off
Design OK 2026-12-19, as written.
