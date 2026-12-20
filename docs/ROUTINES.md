# Standing routines

Mathias decided (2026-12-18) that these routines always run, without anyone having to ask.
Every AI session that works on Atlas follows them. Each routine has one owner thread in the
Claude project "Atlas Releases"; the owner keeps it running and fixes it when it breaks.

| # | Routine | How often | Owner | Where it lives |
|---|---------|-----------|-------|----------------|
| 1 | Release notes for every Preview build | every push to `main` | release thread | `scripts/release.cjs preview-notes`, `.github/workflows/preview.yml`, `electron/release-notes.cjs` |
| 2 | Check and update patch dates, banners and resets for all games | weekly (Monday) | release thread (scheduled task) | `npm run data:check`, `electron/data-check.cjs`, `electron/games/*.cjs` |
| 3 | Screenshots on PRs and pushes to main, comparison against the base on PRs | after successful tests | QA thread | `.github/workflows/pr.yml`, see `docs/QA.md` |
| 4 | Local error and crash log in Atlas, reviewed by the test agent | on every QA run | QA thread | see `docs/QA.md` |
| 5 | Token budget: slow down when Mathias's quota runs low | before every recurring run | every recurring agent | section 5 below |
| 6 | Automatic backup of the user's data, with restore | daily in the app + before each new version | the app itself | `electron/backup.cjs`, Settings › Data |
| 7 | Data migration tests: old data files against every new version | every PR (CI) | every PR | `test/migrate.test.cjs`, `test/fixtures/data/` |
| 8 | Dependency updates and security audit | weekly (Saturday 04:17 Oslo) | routines thread (scheduled task) | section 8 below |
| 9 | Weekly summary to Mathias | weekly (Sunday 18:37 Oslo) | routines thread (scheduled task) | section 9 below |
| 10 | Code health: dead code and oversized files, never breaking anything | daily (04:23 Oslo) | routines thread (scheduled task) | `npm run health`, section 10 below |
| 11 | Team control panel: each team reports its status | end of every run | every team thread | `docs/TEAMS.json`, section 11 below |
| 12 | Specs before building: every approved idea gets a concrete spec before the build team starts it | continuously, in small batches | Plan team | `docs/specs/`, section 12 below |
| 13 | Security review of new changes (storage, screen reading, network) | daily (04:23 Oslo, same run as 10) | routines thread (scheduled task) | `/security-review`, section 13 below |
| 14 | Team handoffs: questions and answers between the idea, plan, design, build and test teams | on every question | Plan team (coordinator) | `docs/HANDOFFS.md`, section 14 below |
| 15 | Design review: every UI PR and spec checked against the design template | every UI PR and every new spec, plus a look through each QA screenshot set | Design team | `docs/DESIGN.md` §4.2 and §10, `test/design.test.mjs`, section 15 below |
| 16 | Quota sharing with Codex: tell Codex when Claude is down or back, and balance work against both 5-hour limits | automatic in CI + on every budget change | CI and the coordinator | `docs/COLLAB.md` §9, section 16 below |
| 17 | Codex queue: keep about 10 open tasks for Codex | every 10 minutes (GitHub Actions, no Claude quota) | CI | `.github/workflows/codex-queue.yml`, docs/COLLAB.md §10 |

Every scheduled run writes one line about what it did to the shared log
`/mnt/project-files/rutiner/ukelogg.md`, so the Sunday summary can include it.

## 1. Release notes for every Preview build

- `preview.yml` runs `node scripts/release.cjs preview-notes release-notes.md` before it builds.
- The notes are the PR titles merged since the commit the previous preview was built from. That
  commit is stored as a hidden `<!-- atlas-commit: … -->` marker in each preview release's body.
  Without a marker (older previews) the newest 10 commits are listed.
- Merge, release, `docs:`/`ci:`/`chore:`/`test:` commits, idea-register rounds, Maya rounds, specs,
  QA crawler and agent-team (Codex, Gemini, Plan team) work are left out (`NOISE` in `electron/release-notes.cjs`). At most 12
  items; the rest becomes "…and N more changes".
- The notes go on the GitHub release (body) and into `preview.yml` (`ATLAS_NOTES_FILE` →
  `releaseInfo.releaseNotesFile` in `build/preview.config.cjs`). The app reads them through
  electron-updater and shows them under **What's new** in the update bar.
- Full releases use the same format (`npm run release:notes`), listing everything since the previous `v*` tag.
- Because the notes are PR titles: **write PR titles as short, user-facing sentences in English**
  ("Pins, recents and favourite games (idea 46)"), not as internal jargon.
- **What's new page (idea 86):** the app also has a hand-written changelog in `src/changelogData.js`,
  shown at `#/whats-new` and opened from the footer. Every user-facing PR adds one short line
  (type `new`/`improved`/`fixed`, an area, plain English, no PR or idea numbers) to the version at
  the top (`status: 'preview'`). **Keep the log split into versions:** once the top version has
  30 lines, start the next one on top and bump the patch in `package.json` (the Preview builds are
  then named after it). A version may hold at most 40 lines (`MAX_ITEMS`, checked by the test).
  Fold small follow-ups into an existing line instead of adding a new one. When a stable version
  is released, set every `preview` version to `released` with its date. `test/changelog.test.mjs` checks the format and that the app version is listed.

## 2. Weekly data check (patch dates, banners, resets)

A scheduled task runs every Monday. Each run:

1. Reads the token budget (section 5). At `pause`, only steps 2 and 3 run, without web research.
2. `npm run data:check -- --refresh`: fetches Genshin banners and events from paimon.moe into
   `electron/banners-snapshot.json` and `electron/events-snapshot.json`, then prints a report of
   what is out of date (`Out of date`, `Check this week`, `Good to know`).
   The data check first validates Genshin story quest ids, characters and part counts.
   Invalid entries fail the command even without `--strict`.
   Check official game notices for double drops. Add only confirmed source groups, dates,
   server times and daily caps to the game's doubleDrops list. Use null for an unspecified
   cap. Remove expired entries listed under Good to know. Never project a repeat event.
3. For every `Out of date` or `Check this week` line about patches or resets, it checks official
   sources (HoYoverse news and livestream announcements, the publisher's site, or reliable game
   press) and updates `patches.known` and `resets` in `electron/games/<game>.cjs`, with the source
   in the file's comment (for Wuthering Waves, the version notices on https://wutheringwaves.kurogames.com/en/main/news are the source for `patches`, with a `sources` entry). Never guess a date: a predicted date stays predicted (the app already
   shows it as "Expected") until it is announced. For an `endgame` line ("No lineup for the ... reset"),
   it adds the cycle to `src/data/genshin-endgame.json` from official sources only (HoYoverse news,
   or the in-game lineup once it is live), with the source URL in `source`: `mode`, `start` (the
   reset day, `YYYY-MM-DD`) and `halves` with `slot`, `enemies` and, only if the source names them,
   `elements`. No leaks, no guesses; without an official lineup the app shows "Next lineup not known yet".
   For a `bosses` line ("{n} bosses have no element advice", "Advice for unknown weekly boss {id}"; spec 165),
   it extends `scripts/genshin-details.cjs` once so it writes the `world` entries of `src/data/genshin-bosses.json`
   (every `BOSS` enemy from `genshin-db` that is not a weekly boss, never typed from memory). It adds `elements`
   (what the source says works) and `avoid` (what the source says the boss is immune to) only from an official source
   (the in-game Adventurer Handbook and Living Beings archive, or the boss's page on https://wiki.hoyolab.com), with
   its URL in `source`. A boss the source says nothing about gets neither. No Game8, Prydwen or Reddit. `npm test` validates the file.
   For a `patch-changes` line ("Patch changes for {v} are not checked"), it reads the official
   update details for that version (Genshin: the HoYoLAB official account's update details notice,
   Maya M8; official notices only, never leaks or wikis) and adds the version to
   `src/data/<game>-patch-changes.json`: `checked: true`, the notice URL in `source`, `updated` set to
   today, and one `{ char, kind, text }` per character line (`kind` is the notes section:
   `adjustment`, `fix` or `optimization`; `text` is the official sentence, at most 300 characters;
   `char` is the id from `src/games/`). A version without character changes is `checked: true` with
   empty `changes`. `npm test` validates the file (`electron/patchchanges.cjs`).
   For a `livestream` line ("No livestream date after {v}"), it reads the official livestream
   announcement (Genshin and HSR: the official HoYoLAB account; ZZZ: zenless.hoyoverse.com news;
   Maya M8, official notices only) and adds `livestream: { known: [{ version, date, at, confirmed }] }`
   to `electron/games/<game>.cjs`: `date` (`YYYY-MM-DD`) is required, `at` ("20:00 UTC+8", server time
   as announced) only when the post states it, and `confirmed: true` only when the official post
   states the time. An `info` line "Livestream time for {v} is not confirmed" means the time must
   be checked again until it is. Never project a stream date from the patch cycle.
   For a `checkin` line ("checkin.url is not filled"), it copies the official daily check-in address from
   HoYoLAB (an `https://` address on `hoyolab.com` or `hoyoverse.com`, from the official site, never from memory) into
   `checkin.url` in `electron/games/<game>.cjs`, and confirms the check-in reset (00:00 UTC+8) on that page (spec 129).
4. Opens one PR "Weekly data update (YYYY-MM-DD)" with the changes and the report in the
   description. Tests must stay green (`npm test` checks the game files). If nothing changed, no PR.
5. Posts one short line in Norwegian to Mathias only if something changed.

The thresholds are in `electron/data-check.cjs`: an unconfirmed patch less than 14 days away,
snapshots older than 14 days or running out within 7 days, and reset anchors that leave a gap.

## 3 and 4. Screenshot tests and crash log

Owned by the QA thread; documented in `docs/QA.md`.

The QA team refreshes the [reference gallery](https://github.com/matfelhau/atlas/actions/workflows/screenshots.yml) on main after UI changes and weekly before artifacts expire. See the screenshot gallery in [QA.md](QA.md#screenshot-gallery).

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
- `stopp` (full stop) is a fourth level the coordinator sets when the quota is almost gone: no new
  runs, specs or builds for any team; only PRs that are already open may finish CI and merge.
- **Models (Mathias 2026-12-18):** the heaviest teams (Plan and Build) run on `claude-fable-5-2`,
  which has its own quota, and are exempt from the level while they run on Fable. When the Fable
  limit is reached they switch to `claude-opus-5-5` and follow the level like everyone else. The
  file carries this as `models` (`heavy_teams`, `primary`, `fallback`) and `exempt`.

## 6. Backups

- At start (before the data is loaded) and every hour while Atlas runs, `Backup.auto()` makes one
  **daily** backup if today has none. The last 14 are kept.
- The first time a new Atlas version starts, it makes a **before update** backup (5 kept), so an
  update that breaks something never loses data.
- **Manual** (Settings › Data › Back up now, 10 kept) and **before restore** (5 kept) backups.
- A backup is one JSON bundle (`format: 1`) with `atlas-data.json`, `history.json` and `scans.json`
  in `<userData>/backups/`. It is self-contained so it can be uploaded to cloud save later.
- **Restore** (Settings › Data) asks first, backs up the current data, writes the files back and restarts.
- If `atlas-data.json` cannot be read, the store keeps it as `atlas-data.corrupt-<time>.json` and
  loads the newest backup instead of starting empty.

## 7. Data migration tests

- All loading goes through `electron/migrate.cjs`. `test/migrate.test.cjs` loads every file in
  `test/fixtures/data/` through the store and every reader the app uses at start, on every PR.
- When the data shape changes, add a new fixture `<version>-<what>.json`; never edit old ones. A
  test fails when the store gains a key that the newest fixture lacks.
- `test/fixtures/backup-format-1.json` is a frozen backup that later versions must still restore.

## 8. Dependency updates and security audit

A scheduled task runs every Saturday. Each run:

1. Reads the token budget (section 5). `spar`: only security fixes. `pause`: only `npm audit`, noted in the log.
2. `npm outdated`, `npm update` (inside the ranges in `package.json`) and `npm audit fix` without
   `--force`. Major upgrades (Electron, Vite, React …) are never automatic; they are listed in the log.
3. `npm test` and `npm run build`. If `package-lock.json` changed: one PR
   "Dependencies: weekly update (YYYY-MM-DD)", merged when green. No change: no PR.
4. Mathias only hears about it if a high or critical vulnerability could not be fixed.

## 9. Weekly summary

Before the Sunday summary, Drift checks documentation and outstanding maintenance in the existing run. Codex covers this during a coordinator pause. Record the date and main SHA in the weekly log and skip duplicate runs.

1. Run `npm run drift:check` for local links, named workflows, npm commands, ownership and team descriptions. Investigate overdue panel entries with the owning team. An old timestamp alone does not prove a missed run.
2. Compare the routine table with current workflows, recent job results and team logs. Distinguish configured, run, passed, skipped and unverified. Confirm the published panel matches the roster under section 11.
3. Review the daily health report and open technical debt. Check references before proposing removal. Never delete files automatically. Record new discrepancies with evidence, an owner and next step in the existing issue or backlog. Report only exceptions in the summary.

Every Sunday evening one short message in Norwegian to Mathias (about 120 words): what was built
(in plain words, not PR titles), tests (count and change), and anything found or waiting for him.
Sources: merged PRs of the week, releases, `docs/QA.md`, and the week's lines in `ukelogg.md`.
At `pause` it still runs, with numbers only.

## 10. Code health

Runs **daily** (Mathias, 2026-12-18: weekly is too rare with many PRs a day), in the same scheduled
run as the security review (section 13). Skipped at `spar` and `pause`. The rule above all: **a
cleanup must never break anything.**

1. `npm run health` lists exports nothing uses, code only tests use, files nothing imports and
   files over 400 lines. It is a report only; check every hit with `grep` before removing anything.
   Look first at files changed since the previous run (`lastSha` in `/mnt/project-files/rutiner/drift-state.json`).
2. Picks **one** small, safe cleanup: remove dead code, or split one oversized file into modules.
   Skips files that open PRs touch. Small PRs (ideally under about 200 changed lines), one cleanup each.
3. **Tests first.** If the code it touches is not covered by tests, it writes those tests in their
   own PR, merges that, and does the cleanup in a later run.
4. No behaviour change: no new features, no UI changes; existing tests are not edited (only import
   paths when code moves).
5. Before the PR: `npm test`, `npm run build`, the QA click-through (`node scripts/qa/run.mjs`) and
   screenshots before/after (`scripts/qa/diff.mjs`) with **zero changed pixels**. The PR description
   shows this.
6. One PR "Code health: …", merged only when CI (tests, QA job, review) is green and the QA
   screenshot comment shows no changes. If it cannot be made safe, the PR is closed instead.

## 11. Team control panel

The artifact "Atlas – team-kontrollpanel" (https://claude.ai/artifact/RfQbvZtbwBn22rqVP734dR)
shows every team, its agents and external contributors. It draws everything from
`docs/TEAMS.json`, so a new team, agent or external contributor appears on the page as soon as
it is added to the file; the page itself never needs to change.

At the end of **every run** (scheduled or asked for), each team thread updates its own agent entry:

- `status`: `aktiv` (working now), `venter` (waiting for something, say what in `now`) or `hviler`
  (nothing to do until the next run).
- `now`: one short Norwegian sentence on what it is doing or waiting for.
- `last`: `{ text, pr, at }`, the latest result in plain Norwegian with its PR number.
- `next`: `{ text, at }`, the next scheduled run (ISO time in UTC, or `null` when it runs on demand).
- `updated` on the agent and the top-level `updated`: the current time (UTC, ISO).

The page shows one row per team with three plain answers, so Mathias can read it at a glance. Each
team keeps these **team-level** fields up to date as well (short, simple Norwegian, no jargon, no
idea or PR numbers unless they help him):

- `now`: one sentence on what the team is doing right now.
- `waiting`: one sentence on what the team needs from Mathias, or `null` when nothing does. This
  is shown at the top of the page under "Venter på deg", so clear it as soon as he has answered.
- The "Gjorde sist" column is taken from the newest `last` among the team's agents.

How to update:

1. Edit `docs/TEAMS.json` in the run's own PR, or in a small `docs:` PR when the run made none.
2. Copy the same file to the project's shared folder `/mnt/project-files/team-panel/teams.json` and
   republish only that file to the artifact (`publish_files` with slug
   `c7b822ed-0ab5-4468-9c69-49921a504c1c`, `as: teams.json`, patch mode). Read the artifact's
   current version first; on a conflict, re-read the file, re-apply your own entry and retry.
3. Only touch your own entry. A new team or agent adds its own block; an agent that stops for good
   is removed by the coordinator.

Rules: no personal names for agents (team prefixes only). The Plan team updates the `external`
entry for Maya (latest M number, counts of taken / covered / waiting / dropped) when it triages her
input. `npm test` checks the file's shape (`test/teams.test.cjs`). The page marks an agent that is
`aktiv` or `venter` and has not updated in 24 hours.

## 12. Specs before building (Plan team)

Mathias (2026-12-18): ideas should be worked out and testable before we spend time and tokens building them, and the
task given to a developer should be so concrete that they can "just build it". Roles:

- **Idea team** only finds new ideas and adds them to the register and the idea control panel. It never builds or writes specs.
  Pace (Mathias, 2026-12-18): one round every 3 hours, also while Mathias is active, so tokens go to building. Raise it again only if he asks for more ideas.
- **Plan team** turns ideas Mathias approved into specs in `docs/specs/<number>.md` (template: `docs/specs/README.md`):
  mockup, place in the D structure, files and function signatures, data model, exact UI text, acceptance criteria and
  test cases. It also triages Maya's proposals and keeps the idea control panel in sync, and agrees the order with the build team.
  When a spec is merged, the idea shows **Klar til bygging** on the panel (`page.json` field `klar: true`).
- **Build team** only builds ideas that have a spec, exactly as written. If the spec is wrong, it fixes the spec in the same PR.
- **Test team** tests the whole flow continuously; niche testers check specific areas.

The Plan team writes specs in the order the build team asks for, a few per PR, and keeps 5–10 specs ready ahead of the
build team. It follows the token budget (section 5): on `spar` at most one batch a day, on `pause` none.

Mathias (2026-12-18) wants plenty of planning capacity so developers get a clear recipe early, with fewer bugs.
The Plan team runs several spec writers in parallel, one per theme (for example Today and savings, scanner,
account and roster, pulls), and keeps a buffer of **3–5 specs marked Klar til bygging** so the build team rarely waits.
Quality comes before pace. Flow per spec: written → **design review** by the Design team (`docs/DESIGN.md`) →
fixes → merged and marked `klar: true` on the panel. A new spec's status line says "Spec written, waiting for design review"
until the Design team has signed off; then it says "Ready to build".

## 13. Security review of new changes

Runs daily in the same scheduled run as code health, also at `spar` (skipped at `pause`). It runs
`/security-review` on everything merged to `main` since the previous run, with focus on:

- Data storage: `atlas-data.json`, backups, export/restore, file paths from the renderer.
- Screen reading/OCR: only the game window, nothing saved or sent anywhere.
- Network: `net.fetch`, updates; no user data leaves the machine unless the user turned it on.
- Electron settings (context isolation, IPC input validated in main) and secrets in code.

Small real findings are fixed in a PR "Security: …" with a test. Bigger ones go to the backlog in
`docs/QA.md`; Mathias only hears about serious ones (one short line in Norwegian).

## 14. Team handoffs

Mathias (2026-12-18): the idea, plan, design, build and test teams must always have someone to talk to, so nothing is
built from a mismatch. The Plan team is the coordination point.

- **Ask directly.** Any team can message another team's thread. Threads: Idea `cmsg_01CR6wEzp9rCBUccXQmPF1KYHhTbeZy632vX3YSHpXGjCd`,
  Plan `cmsg_01CR6wEzp9rCBUccXQmPF1KYNFfqacFyJCeGn64kcPN6BG`, Design `cmsg_01CR6wEzp9rCBUccXQmPF1KYJBHL7ZZ3BEC7HuLh2ULT5Y`,
  Build `cmsg_01CR6wEzp9rCBUccXQmPF1KYJUwKka8FLJA7FYDtXnmsDj`, Test `cmsg_01CR6wEzp9rCBUccXQmPF1KY7MJnbL6aRQ6mxk1ZFFfYGT`.
- **Log it.** Every question that changes what gets built goes as one row in `docs/HANDOFFS.md` (date, from, to, idea,
  question, answer, status). The team that answers fills in the answer; the Plan team folds the answer into the spec.
- **Typical routes.** Idea → Plan: "is this new or part of #X?". Plan → Design: spec review. Build → Plan: "the spec is
  unclear or wrong" (the build team asks instead of guessing). Test → Plan/Build: a flow that breaks a spec's acceptance criteria.
- **Escalate only big questions to Mathias** (goal changes, new features). Everything else is settled between teams.

## 15. Design review

Owner: Design-teamet (see `docs/DESIGN.md` §10). Mathias's rule is that the app looks the same
everywhere, buttons first.

- **Every PR, automatically:** `test/design.test.mjs` fails on a one-off button class, a hex colour
  outside `:root`, or a font size or radius off the scale (`npm run design:check` lists them).
- **Every spec** in `docs/specs/`: the Plan team sends it to the Design team before it is marked
  «Klar til bygging». The Design team checks the UI parts against `docs/DESIGN.md` §4.2 and replies
  with concrete changes, or «Design OK».
- **Every UI PR** from the Build team or QA: the Design team looks at the QA screenshot diff and the
  changed components. Small fixes go straight into the PR or a follow-up PR; bigger ones go back to
  the owning thread.
- **Each QA screenshot set**: look for drift (misaligned panels, a new grey, a button that looks
  different) and fix it in a small PR with a before/after screenshot.
- Keep `docs/DESIGN.md`, `src/design.js` and the reference page `#/design` in step in the same PR.

## 16. Quota sharing with Codex

Claude and Codex each have a usage limit that resets every 5 hours. The aim is that they are never both out at once.

- The `claude-status` issue (#259) shows `🟢 up` or `🔴 down` in its title. CI updates it on every Claude review (`scripts/collab/claude-status.mjs`, tests in `test/claude-status.test.mjs`): a usage-limit failure sets down, the next working review sets up.
- Whenever the coordinator changes `rutiner/budsjett.json`, it also runs `node scripts/collab/claude-status.mjs set down|up "<reason, reset time>"` (down for `pause`/`stopp`, up for `normal`/`spar`), and after a usage-limit cut-off the first Claude run that continues sets up again.
- Codex posts `Codex quota: <percent> % used, resets <UTC time>` in the same issue. The coordinator copies the latest one into `budsjett.json` as `codex` (`used`, `resets`, `at`) and balances: when Codex is low, Claude teams take free and unstarted Codex issues; when Claude is low, the coordinator moves work to Codex (docs/COLLAB.md §9).

