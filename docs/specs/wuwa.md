# wuwa Add Wuthering Waves as a game

**Status:** Ready to build · Design OK (2026-12-19) · Asked for by Mathias 2026-12-19 · Needed by #139, #145 and #161 · No game value in this spec is confirmed

## What it is
Wuthering Waves (Kuro Games) becomes a built-in game, added the way Petit Planet and Neverness to Everness were: one file `electron/games/wuwa.cjs`, validated by `electron/games/index.cjs`, and one line in `LIST`. It gets a rail icon, play-time tracking and the gacha side menu. Every game value (process name, dates, reset hours, Waveplates, pity) is a **data task**: it goes into the file only after someone has read it from the source named below. Until then the block is left out, like `cycle` in `petit-planet.cjs`, and the app shows nothing guessed.
Mockup: none of its own. `ideer/side/img/r14-runde14-2A-tower-of-adversity.jpg` shows the "WW" icon and the menu once the later ideas are built.

## Where it lives
Rail, Library and Home like every built-in game, then `#/game/wuwa` with the `gacha` template in `src/workspace.js`. No new page, view or menu item. First menu: Play (Overview, Sessions) and Progress (Plan › Goals). Versions, Pulls › Pity, Pulls › Luck and Pulls › Spending appear by themselves when their block is confirmed and added.

## Data
**Hard rule:** nothing in the "Best known" column may be typed into the file as it stands. It is unconfirmed and the builder must verify it against the source. A block ships only when every value in it is confirmed (one exception: `soft`, see below), because `validate()` rejects half-filled blocks.

| Block in `wuwa.cjs` | Source to read it from | Best known (unconfirmed, builder must verify against the source) | While the block is missing |
|---|---|---|---|
| `processes` | Task Manager › Details on a PC while the game itself runs (not the launcher) | `Client-Win64-Shipping.exe` (also the example in `docs/DESIGN.md` §6) | The file cannot ship. `validate()` needs a process. This is the one blocking task |
| `patches.known` | Version notices on https://wutheringwaves.kurogames.com/en/main/news | None given | `versions` hides itself (`GAME_ONLY.versions` in `src/games/registry.js`). No date in Library, Calendar or Coming up |
| `patches.cycle` | Two or more confirmed version dates from the same news page | 42 days | Left out. Only known dates show, no expected dates (same as Petit Planet today) |
| `patches.open` | The maintenance notice for a version on the news page (end of maintenance, with its UTC offset) | None given | Left out. Events show on the date with no clock time |
| `checklist.reset` | In-game: the daily activity screen states the reset time. Server: Europe, as for the other games | hour 4, utcOffset 1, weekly reset Monday | No `checklist`. The game is not in the checklist, and Busy day and weekly caps skip it |
| `checklist.daily`, `checklist.weekly` | In-game activity and weekly screens, labels copied as written there | None given | Same as above |
| `stamina` | In-game Waveplate screen (tap the counter): name, cap and refill time per point | `{ name: 'Waveplates', max: 240, minutes: 6 }` | No row in Home › Stamina. `waste` stays hidden |
| `pulls.currency`, `item`, `rate` | In-game Convene screen and its shop exchange | `Astrite`, `Radiant Tide`, 160 | No `pulls`. The whole Pulls section is hidden (`needs: 'pulls'`) |
| `pulls.banners[].hard`, `guarantee`, `name` | In-game Convene › Details of each banner | Character: hard 80, guarantee true. Weapon: hard 80, guarantee false | Same as above |
| `pulls.banners[].soft` | No official source publishes a soft pity start | None. Never typed | `soft: null`. Pity shows "Soft pity: Unknown" |
| `resets` (endgame) | Belongs to #161 | See `docs/specs/161.md` | No reset events |
| `icon`, `art` | Official key art and app icon from wutheringwaves.kurogames.com (or the Steam library hero, as for NTE) | Not applicable | Atlas draws the "WW" icon and banner from the name and `accent` (`fallbackIcon`, `fallbackArt`) |

Not game facts, decided here: `id: 'wuwa'`, `name: 'Wuthering Waves'`, `short: 'WuWa'`, `genre: 'gacha'`, `features: ['journal', 'versions', 'goals']`, `accent: '#9AD0FF'` (from DESIGN.md §6, the Design team may change it), and no `tags` (the generic list in `electron/journal.cjs` is used).

### Data task (Drift team, routine 2 data check, with screenshots from Mathias for the in-game values)
For each block: read the source, add the block, and add one entry to the new `sources` field: `sources: { stamina: { from: 'In-game Waveplate screen, screenshot from Mathias', read: '2026-12-20' } }`. The PR description quotes the source text or attaches the screenshot. Each block can be its own small PR.

## Behaviour and edge cases
- **First PR:** ships with `processes` confirmed and whatever else is confirmed by then. A file with only `id`, `name`, `short`, `processes`, `accent`, `genre`, `features` and `sources` is valid and complete for this spec.
- **Order:** `wuwa` is last in `LIST`, so it comes after NTE everywhere.
- **Generic process name:** if the confirmed name is a shared Unreal Engine name, another game with the same .exe would count as Wuthering Waves. The tracker only compares names. The file comment says so (see Open questions).
- **`soft: null`:** `validate()` accepts `soft: null` on a pulls banner. `pityStatus` then returns `soft: null`, `inSoft: false`, `softPct: null`. Pulls shows "Soft pity: Unknown" and draws no soft marker on the bar. `luckReport` returns `verdict: null` and `softHits: null`, and Luck shows "Soft pity unknown · hard {n}" with no verdict chip. `needFor` returns `best: null`. Games with a number are unchanged.
- **`sources`:** for a game that has the field, every one of `processes`, `patches`, `checklist`, `stamina`, `pulls` and `resets` present in the file must have a `sources` entry, or `validate()` throws. Games without `sources` (the five existing ones) are not checked.
- **No module:** `gameModule('wuwa')` is `null`. Characters, Teams, Gear and Collection stay hidden until #139 and #145 add `src/games/wuwa*.js`.
- **Demo:** with Demo data on, Wuthering Waves has demo sessions so its Overview is filled. Demo never adds pulls, stamina or dates for it.
- **Old data:** no store change. A data file from before this PR has no `wuwa` sessions and loads unchanged.

## Files
- New `electron/games/wuwa.cjs`. The top comment lists every source and the date it was read, like `nte.cjs`.
- `electron/games/index.cjs`: `'wuwa'` last in `LIST`. `validate`: `soft` may be `null` (`hard` still a whole number of 2 or more). New optional `sources: { [block]: { from: string of 1 to 200 characters, read: 'YYYY-MM-DD' } }` with the rule above. Field list comment updated.
- `src/pulls.js` (`pityStatus`), `src/luck.js` (`luckReport`), `src/savings.js` (`needFor`): the `soft: null` branches above.
- `src/pages/Pulls.jsx`, `src/pages/Luck.jsx`: the two strings below, no marker when `softPct` is `null`.
- `electron/demo.cjs`: `wuwaStart()` next to `nteStart()`: 6 sessions of 1 to 2 hours in the last 14 days, `demo: true`, none in the future.
- `electron/main.cjs`: add `['wuwa', '#/game/wuwa']` to the screenshot `routes`.
- `public/icons/wuwa.png` and `public/wuwa-hero.jpg` only when taken from the official source. Until then `icon` and `art` are left out.
- `docs/DESIGN.md` §6: change the example to an invented game (`id: 'my-game'`), so nobody copies its made-up version date into the real file.
- `docs/ROUTINES.md` (weekly data check): add the Wuthering Waves news page as the source for `patches`.
- `src/changelogData.js`: "Wuthering Waves is now a game in Atlas."

## Data model
No new store key, IPC call or migration. Sessions, journal and goals key on the game id `wuwa`, which must never change. Game config only: `sources` and nullable `soft`, both validated in `electron/games/index.cjs`, which main and the tests share.

## UI text
- Pulls, when `soft` is `null`: "Soft pity: Unknown".
- Luck, when `soft` is `null`: "Soft pity unknown · hard {n}".
- Everything else is existing text with the game's name. No text says Waveplates, Astrite or Convene unless it comes from the confirmed config.

## Components
No new component or class. The game uses `.game-card`, `.game-row`, the rail icon and `SideMenu` as they are. "Soft pity: Unknown" is the existing muted `span` in `.pulls-pity`. No chip, button or colour is added.

## Acceptance criteria
- [ ] `require('electron/games/index.cjs')` lists `genshin, hsr, zzz, petit-planet, nte, wuwa` in that order.
- [ ] Wuthering Waves shows in the rail, Library and Settings › Games, after Neverness to Everness.
- [ ] `#/game/wuwa` opens with the side menu sections Play and Progress, and no Account or Pulls section while the file has no `pulls` and no module.
- [ ] Every block of `processes`, `patches`, `checklist`, `stamina`, `pulls`, `resets` that is in `wuwa.cjs` has a `sources` entry with `from` and `read`, and the PR description shows the source text or screenshot for it.
- [ ] The process in `processes` is not a launcher (the existing launcher test passes) and is not used by another game in `LIST`.
- [ ] With no `patches` block, no Wuthering Waves date shows in Library, the calendar or Coming up, and the Versions menu item is absent.
- [ ] With no `stamina` block, Home › Stamina has no Wuthering Waves row.
- [ ] (Deferred until the `pulls` data task) With `soft: null`, Pulls › Pity shows "Soft pity: Unknown" and the bar has no soft marker.
- [ ] (Deferred until the `pulls` data task) With `soft: null`, Pulls › Luck shows "Soft pity unknown · hard {n}" and no "Before soft pity" or "In soft pity" chip.
- [ ] Genshin and Star Rail pity and luck look exactly as before.
- [ ] With no `icon` and `art`, the icon is the generated one with the letters "WW".
- [ ] With demo data on, the Wuthering Waves overview shows play time from 6 demo sessions. With demo off and no play, it shows the existing empty state.
- [ ] No number, date or name of a game system appears for Wuthering Waves that is not in its config file.

## Tests
- `test/games.test.cjs`: order with `wuwa` last. `wuwa` is `gacha` and has `journal`, `versions`, `goals`. Its process is one `.exe`, not a launcher, and unique in `LIST`. `sources`: valid entry accepted, missing entry for a present block throws, bad `read` date throws, `from` empty or over 200 characters throws, a game without `sources` is not checked, every present block of the real `wuwa.cjs` has an entry. `soft: null` accepted, `soft: 0` and `soft` equal to `hard` still rejected, `hard: null` rejected. Generated icon for the name gives "WW".
- `test/pulls.test.mjs`: `pityStatus` with `soft: null` (`inSoft` false at every pity, `softPct` `null`, `left` and `atHard` unchanged), and with a number unchanged.
- `test/luck.test.mjs` (or the file that covers `luckReport`): `soft: null` gives `verdict: null` and `softHits: null` even with enough pulls. `needFor` with `soft: null` gives `best: null` and the same `worst`.
- `test/pulls-render.test.mjs` (new or extended): `soft: null` renders "Soft pity: Unknown" and no marker element. A number renders "Soft pity at {n}" as today. Luck row renders "Soft pity unknown · hard 80" with no `chip up` or `chip down`.
- `test/workspace.test.mjs`: `menuFor` for a `gacha` game with features `['journal', 'goals']` and no `pulls` gives sections `play` and `progress` only.
- `test/demo-data.test.cjs`: 6 `wuwa` demo sessions, all `demo: true`, none in the future, and `withDemoData` adds no `pulls`, `stamina` or `endgameLog` entry for `wuwa`.

## Demo data
`electron/demo.cjs` `wuwaStart()` as above, so the screenshot of `#/game/wuwa` shows a filled Overview. Nothing else.

## Accepted proposals
None for this spec. Maya M28 belongs to #161.

## Out of scope
Characters, echoes and Data Bank (#139, #145). Tower of Adversity and its `resets` (#161). Screen reading for this game. `savings`, `spending`, `passes`, `checkin`, `livestream`, `uidLength` and `tags` for Wuthering Waves. Banner data. Odds (needs published rates).

## Open questions
1. **Process name shared with other Unreal games.** Default: accept the confirmed name and write the risk in the file comment. The alternative is a window-title check in `electron/tracker.cjs`, which is a new mechanism.
2. **Soft pity.** Default: `soft: null` and "Unknown", as specified. The alternative is a community number like the ones Genshin and Star Rail use today, which breaks the hard rule for this game.
3. **Missing blocks are hidden, not listed.** Default: a missing block hides its page, as for NTE and Petit Planet. The alternative is a "Game data" list on Overview with "Unknown" per missing value, which is a new widget and needs its own idea.

## Design sign-off
Design OK 2026-12-19, as written.
