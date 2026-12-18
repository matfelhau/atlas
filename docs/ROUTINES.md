# Standing routines

Mathias decided (2026-12-18) that these routines always run, without anyone having to ask.
Every AI session that works on Atlas follows them. Each routine has one owner thread in the
Claude project "Atlas Releases"; the owner keeps it running and fixes it when it breaks.

| # | Routine | How often | Owner | Where it lives |
|---|---------|-----------|-------|----------------|
| 1 | Release notes for every Preview build | every push to `main` | release thread | `scripts/release.cjs preview-notes`, `.github/workflows/preview.yml`, `electron/release-notes.cjs` |
| 2 | Check and update patch dates, banners and resets for all games | weekly (Monday) | release thread (scheduled task) | `npm run data:check`, `electron/data-check.cjs`, `electron/games/*.cjs` |
| 3 | Screenshot tests that compare the pages between versions | every Preview build | QA thread | see `docs/QA.md` |
| 4 | Local error and crash log in Atlas, reviewed by the test agent | on every QA run | QA thread | see `docs/QA.md` |
| 5 | Token budget: slow down when Mathias's quota runs low | before every recurring run | every recurring agent | section 5 below |

## 1. Release notes for every Preview build

- `preview.yml` runs `node scripts/release.cjs preview-notes release-notes.md` before it builds.
- The notes are the PR titles merged since the commit the previous preview was built from. That
  commit is stored as a hidden `<!-- atlas-commit: … -->` marker in each preview release's body.
  Without a marker (older previews) the newest 10 commits are listed.
- Merge, release, `docs:`/`ci:`/`chore:` commits and idea-register rounds are left out. At most 12
  items; the rest becomes "…and N more changes".
- The notes go on the GitHub release (body) and into `preview.yml` (`ATLAS_NOTES_FILE` →
  `releaseInfo.releaseNotesFile` in `build/preview.config.cjs`). The app reads them through
  electron-updater and shows them under **What's new** in the update bar.
- Full releases use the same format (`npm run release:notes`), listing everything since the previous `v*` tag.
- Because the notes are PR titles: **write PR titles as short, user-facing sentences in English**
  ("Pins, recents and favourite games (idea 46)"), not as internal jargon.

## 2. Weekly data check (patch dates, banners, resets)

A scheduled task runs every Monday. Each run:

1. Reads the token budget (section 5). At `pause`, only steps 2 and 3 run, without web research.
2. `npm run data:check -- --refresh`: fetches Genshin banners and events from paimon.moe into
   `electron/banners-snapshot.json` and `electron/events-snapshot.json`, then prints a report of
   what is out of date (`Out of date`, `Check this week`, `Good to know`).
3. For every `Out of date` or `Check this week` line about patches or resets, it checks official
   sources (HoYoverse news and livestream announcements, the publisher's site, or reliable game
   press) and updates `patches.known` and `resets` in `electron/games/<game>.cjs`, with the source
   in the file's comment. Never guess a date: a predicted date stays predicted (the app already
   shows it as "Expected") until it is announced.
4. Opens one PR "Weekly data update (YYYY-MM-DD)" with the changes and the report in the
   description. Tests must stay green (`npm test` checks the game files). If nothing changed, no PR.
5. Posts one short line in Norwegian to Mathias only if something changed.

The thresholds are in `electron/data-check.cjs`: an unconfirmed patch less than 14 days away,
snapshots older than 14 days or running out within 7 days, and reset anchors that leave a gap.

## 3 and 4. Screenshot tests and crash log

Owned by the QA thread; documented in `docs/QA.md`.

## 5. Token budget

Recurring agents (idea agent, QA agent, weekly data check, release notes follow-up) must not use
up Mathias's Claude quota. The current level is in the project's shared file
`/mnt/project-files/rutiner/budsjett.json`:

```json
{ "level": "normal", "until": null, "reason": "", "set_by": "", "set_at": "" }
```

| Level | Idea agent | QA agent | Weekly data check |
|-------|------------|----------|-------------------|
| `normal` | as scheduled | as scheduled, may use sub-agents | full run |
| `spar` (save) | at most one round per 24 h, no variant B mockups | one smoke run per day, no sub-agents, only fix what is broken | full run, no sub-agents |
| `pause` | skip | skip, except a red `main` | snapshots + report only |

Rules every recurring agent follows:

- Read the file at the start of every scheduled run. A missing or unreadable file means `normal`.
  If `until` has passed, treat the level as `normal` and write it back.
- **Switch to `spar` automatically** for 24 hours when a run was cut off by a usage limit (an
  auto-continue note that mentions the usage limit) or a rate-limit error. Write `reason` and `until`.
- Switch to `pause` when Mathias says so, or when a run is cut off by the usage limit again while at `spar`.
- Mathias can always set the level himself by saying "spar tokens", "pause agentene" or "full fart"
  in the project chat; the coordinator writes the file.
- Always cheap by default: small models for sub-agents, no full test suite reruns without a reason,
  no polling, and skip a run that has nothing new to do.
- Work Mathias asks for directly is never slowed down by this; the budget only applies to recurring work.
