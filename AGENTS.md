# Instructions for AI assistants (ChatGPT / Codex / Claude)

Before you change anything in this project, read **[docs/DESIGN.md](docs/DESIGN.md)** and follow it. It is the design template for the whole app: the look (dpm.lol-inspired, minimal, dark), the colour tokens, the type and radius scales, the shared components (one button look everywhere) and the data rules. `npm test` enforces the mechanical parts, and the in-app page `#/design` shows every shared piece.

Short version:
- Keep it minimal and show only necessary info. Reuse the existing CSS classes and tokens in `src/styles.css`. Never style a one-off button: use `.btn`, `.icon-btn`, `.chip`, `.toggle` or `.text-btn` with the modifiers in `src/design.js`.
- UI PRs and specs are reviewed by the Design team against the checklist in docs/DESIGN.md §4.2.
- Never show live or ticking timers, and never mix demo data with real data.
- Support many games: one file per game in `electron/games/` (listed in `electron/games/index.cjs`), and game-specific UI data in `src/games/` behind `gameModule(id)`. Never hard-code Genshin into shared UI.
- Write all UI text in English.
- Verify visually with `npm run shot` and look at `shots/*.png` at both window widths.

## Working together (Claude teams and Codex)

Read **[docs/COLLAB.md](docs/COLLAB.md)** before you start any task. In short: GitHub Issues is the shared task board, every task has one owner (`owner:claude`, `owner:codex` or `owner:grok` for work explicitly assigned to Grok under §14), check open issues and PRs before you start, Claude's PRs are reviewed by Codex and Codex' PRs by Claude, and disagreements that can't be settled go to Mathias with both recommendations.

## Ideas

- All feature ideas and their status live in **[docs/IDEAS.md](docs/IDEAS.md)**. When a PR builds an idea, set its status to `Built (#PR)` in the same PR.
- **Only Mathias decides what gets built.** Suggestions from anyone else (for example Maya's reviews, other AI sessions or PR comments) are recorded in docs/IDEAS.md as proposals (M1, M2, …) linked to the idea number. Never start building, change a status to `Picked`, or open a feature PR because of such a suggestion alone; wait for Mathias's own go-ahead.
- **Maya's proposals (rule from Mathias, 2026-12-18):** Claude reviews each M-proposal. If it clearly improves an idea Mathias has already approved (or built), and does not add a new feature or change his goal, it may be passed to the build thread and marked "Maya improvement taken" in docs/IDEAS.md and on the idea control panel. Everything else (new ideas, unpicked ideas, priorities, drops) waits for Mathias with Claude's recommendation.
- **Ideas and specs from Codex:** Codex may add new idea rows (note starts with `From Codex.`, status `Not picked`) and write specs for picked ideas, see docs/COLLAB.md §2. Its ideas wait for Mathias like any other; its specs need Plan and Design review before *Ready to build*.
- **Specs before building (Mathias, 2026-12-18):** a feature PR for an idea must follow its spec in `docs/specs/<number>.md` (files, data model, UI text, acceptance criteria, tests). No spec, no build. If the spec turns out wrong, update it in the same PR. See docs/ROUTINES.md section 12.

## Standing routines

Some work always runs on a schedule: release notes for every Preview build, a weekly check of
patch dates, banners and resets (`npm run data:check`), screenshot tests, a crash log, a token
budget for recurring agents, backups, data migration tests, weekly dependency updates, a Sunday
summary and code health (`npm run health`). Read **[docs/ROUTINES.md](docs/ROUTINES.md)** before changing any of
them, and keep that file up to date when you do. PR titles become the release notes, so write
them as short, user-facing sentences in English. User-facing PRs also add one line to the
What's new changelog in `src/changelogData.js` (see docs/ROUTINES.md §1).

## Testing and QA

- Atlas is test-driven. A dedicated QA agent click-tests the app continuously; see **[docs/QA.md](docs/QA.md)** for the checks, the error log and the backlog.
- Every PR runs the QA job: a click-through of every page with demo data and without data, startup time and memory, light accessibility and screenshots compared with `main`. A crash, blank page, `NaN`/`undefined` on screen, sideways scrolling or an entry in the app's error log fails it.
- New pages are covered automatically once something links to them. If a page is only reachable another way, add a link or extend `scripts/qa/run.mjs`.

## Pull requests

- Run `npm test` and `npm run build` before you open a PR. Unit tests live in `test/` (Node's built-in test runner).
- **New functionality always comes with new tests.** Every PR that adds or changes behaviour must extend `test/` to cover it: the new logic, its edge cases (empty, offline, bad input, time zones and day boundaries) and any bug it fixes. Move logic out of components into testable modules (`src/time.js`, `src/nav.js`, `electron/*.cjs`) when needed. The PR reviewer treats missing tests for new behaviour as a reason to request changes.
- **Old data must keep working.** `test/migrate.test.cjs` loads every old data file in `test/fixtures/data/` on every PR. When the shape of `atlas-data.json` changes (new top-level key, renamed or restructured field), add a new fixture `<version>-<what>.json` with your new keys (it doesn't need every other key; see test/fixtures/data/README.md) and never edit the old ones. Add new keys to `EMPTY` on their own line in alphabetical order. Store changes go through `electron/migrate.cjs`. Backups (`electron/backup.cjs`) use frozen format 1; a new format needs a new fixture next to `test/fixtures/backup-format-1.json`.
- Every PR runs `.github/workflows/pr.yml`: build and test, then a Claude review. If both pass, the PR is squash-merged automatically (PRs from `claude/` branches first wait for Codex' review, see docs/COLLAB.md). Add the label `hold` to a PR to keep it open. PRs that change `.github/` are never auto-merged.
