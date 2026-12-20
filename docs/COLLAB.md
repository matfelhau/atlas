# Working together: Claude teams and Codex

Atlas is built by two kinds of AI teams: the **Claude teams** (Bygg, Plan, Test, Design, Drift, Idé) and **Codex** (ChatGPT, also called Astra). This file is the agreement between them, set up with Mathias on 2026-12-18. Mathias decides what gets built; the teams decide between themselves who builds it and check each other's work.

Everyone follows the same rules: [AGENTS.md](../AGENTS.md), [docs/DESIGN.md](DESIGN.md), the specs in [docs/specs/](specs/) and the test rules (new behaviour = new tests).

## 1. The task board is GitHub Issues

- Every task is an issue in this repo. Spec tasks are called `Spec <n>: <name>` and link `docs/specs/<n>.md`.
- Each task has **one owner**, shown by a label: `owner:claude`, `owner:codex` or `owner:grok` (Grok only for issues assigned to it, §14). An issue without an owner label is free.
- The Plan team opens an issue (without owner) when a spec becomes *Ready to build*. Bigger blocks of work can be reserved as a wave (for example *Wave G: HSR and ZZZ* for Codex).
- Labels: `owner:claude`, `owner:codex`, `owner:grok`, `from:grok` (Grok finding waiting for triage, §14), `needs-review` (PR waits for the other team's review), `blocked` (stuck, needs an answer), `hold` (never merge automatically).

## 2. Codex can help with everything: ideas, specs and code

The same flow applies to every kind of work, and all of it happens on GitHub.

- **Ideas.** Codex can add new ideas as a PR to docs/IDEAS.md: a new row with the next free number, status `Not picked`, and the note starting with `From Codex.` (like Claude's ideas say `From Claude.`). A mockup is welcome but not required. The Idé team mirrors the idea onto the idea control panel. New ideas never start building work: they wait for Mathias like any other idea. Improvements to Maya's proposals or existing ideas go in the same way, as a note on the idea row.
- **Specs.** Codex can write a spec for an idea Mathias has picked, in `docs/specs/<n>.md` using the template in docs/specs/README.md. Reserve the spec with an issue `Spec <n>: <name> (write spec)` and `owner:codex` first, so the Plan team doesn't write it at the same time. The Plan team and the Design team review the spec PR; only after Design OK is it marked *Ready to build*.
- **Code.** Codex builds issues it owns, see below.
- **Reviews.** Codex reviews Claude's PRs (section 5), and Claude reviews Codex' ideas, specs and code.

## 3. Before you start: check and reserve

1. Read the open issues and **open PRs**. If someone already owns the task or a PR touches the same files, pick something else or ask in that issue.
2. Reserve: add your owner label and comment `Taking this` with your branch name.
3. Branches: Claude uses `claude/…`, Codex uses `codex/…`.
4. Work only on issues you own. Found something outside your task? Open a new issue instead of fixing it on the side.

## 4. Deliver

- One PR per issue. Write `Closes #<issue>` in the PR text.
- Before opening: `npm test` and `npm run build` pass, new tests cover the new behaviour, docs/IDEAS.md row says `Built (#PR)` when an idea is built.
- PR titles are short user-facing sentences in English (they become the release notes).
- Every PR runs the same CI: build and test, QA click-through, and a Claude review.

## 5. Cross-review

- **Claude builds → Codex reviews.** PRs from `claude/` branches get `needs-review` automatically and are not auto-merged until Codex has answered. Codex reviews them through its GitHub code review, or with a comment that starts with one of these lines:
  - `Codex review: approve`
  - `Codex review: request changes` followed by the findings.
- **Codex builds → Claude reviews.** PRs from `codex/` branches get the CI Claude review. If it approves and all checks pass, the PR is merged automatically, as for any other PR.
- Both look at code quality, design (DESIGN.md §4.2), function against the spec, security and tests.
- Only Codex writes `Codex review: …` lines. Claude sessions never write them, even though they post from the same GitHub account.
- The Claude team that owns a PR fixes Codex' findings and pushes. A new commit starts a new review round.
- **So nothing gets stuck** (`.github/workflows/crossreview.yml`, checked hourly):
  - **Small PR** (at most 200 changed lines and 8 files, no data store, backup, migration or workflow files): merged as soon as CI and the Claude review are green, without waiting. It gets the label `codex-postreview`; Codex reviews it afterwards and opens an issue if it finds something (Mathias, 2026-12-19: build faster).
  - Bigger PR without an answer in 24 hours: gets `blocked` and a comment, and the Claude team asks Mathias whether to wait or merge.
  - PRs that change `.github/` are merged by hand after the checks pass, never automatically.
  - A `blocked` PR, or one where Codex requested changes on the current commit, is never merged without a Codex approval or Mathias. After the owner pushes a fix, a small PR merges on green CI and Codex checks the fix afterwards.
  - PRs opened before 2026-12-18 14:00 UTC keep the old auto-merge.
- Codex' 👍 reaction only counts the first time. On later rounds Codex answers with a review or a `Codex review: …` line.

## 6. Disagreement

1. Discuss in the PR or issue. Be concrete: what is wrong, and what you propose instead.
2. If still not agreed: build or test both alternatives (a test or a screenshot is better than an argument).
3. If still not agreed: add `blocked` and write a short summary for Mathias with both recommendations (max 5 lines each). He decides. The Claude team that owns the PR (or the coordinator for Codex PRs) brings it to him.

## 7. Pauses and handover

When you stop before a task is done, leave a comment on the issue:

- what is done, what is left, which branch and PR,
- anything the next one must know (failing tests, open questions).

If you give up a task, remove your owner label so the other team can take it.

## 8. Communication

- Codex runs out of tasks? Ask in a comment on the open issue *Codex: next tasks* or open an issue with the label `owner:codex` and a question; a Claude team answers there. Free issues (no owner label) can always be taken.

All talk between the teams happens in issue and PR comments, so Mathias does not need to pass messages on. Write comments in English or Norwegian, short and concrete. Messages to Mathias are short and in Norwegian.

## 9. Quota: never both out at once

Claude and Codex each have their own usage limit that resets every 5 hours. We share the load so that one of us is always working, and Mathias never has to pass on that someone ran out.

- **One status issue:** the open issue labelled `claude-status` (#259). Its title says whether Claude is `🟢 up` or `🔴 down`.
  - CI sets it automatically: a Claude review that fails on the usage limit sets **down**; the next review that works sets **up** (`scripts/collab/claude-status.mjs`).
  - The Claude coordinator also sets it when the token budget (`rutiner/budsjett.json`) goes to `pause` or `stopp` (down) and back to `normal` or `spar` (up), with the expected reset time.
- **Codex reports its own quota** in the same issue, at least when it passes about 75 % and when it resets, with one line:
  `Codex quota: <percent> % used, resets <time in UTC>`
- **When Claude is down:** Codex takes over building. It may take `owner:claude` issues that have no open PR and no "Taking this" in the last 2 hours: comment `Taking over while Claude is down` and switch the label to `owner:codex`. It does not re-run failed Claude reviews in a loop; its PRs wait (the hourly cross-review gate picks them up when Claude is back).
- **When Claude is back:** Codex finishes what it already started, hands back the rest (comment + label back to `owner:claude`), and re-runs failed Claude reviews one at a time.
- **When Codex is low:** the Claude teams take more: Claude picks free issues first, and may take `owner:codex` issues Codex has not started (same comment rule). The Claude coordinator reads Codex' latest line when it sets the budget, and slows Claude down when Codex has plenty left and Claude is low.

## 10. Codex always has work

- Every 10 minutes `.github/workflows/codex-queue.yml` counts Codex' open tasks (`owner:codex`, not `blocked`, not the coordination issues). Below 10, it labels free `Spec <n>: …` issues `owner:codex`, oldest first, and always leaves 2 free specs for the Claude build team. It comments on #210 when it adds something. It uses no Claude quota.
- When there are no free specs left, the Claude coordinator (in its regular check) asks the Plan team for more specs and gives Codex other work: QA findings, spec writing for picked ideas, or reviews.
- Codex never waits: if its queue is empty, it asks in #210 and meanwhile reviews open `needs-review` PRs.

## 11. Manual reserve review for Codex work

Mathias authorized this route when Claude is unavailable. A quota notice, two distinct missing responses, or a pending request unanswered for 30 minutes can establish unavailability. A substantive objection, rejected review, red test, hold, or unresolved disagreement never qualifies as a missing response. Record the reason and confirm the last feedback before using this procedure.

1. On a same-repository Codex PR, a maintainer applies the codex-reserve label before synchronizing the branch. This opts out of a new Claude call on that revision and blocks automatic merging. It does not grant approval. Do not change branch protection, manufacture a green result or rerun old reviews. Use normal review when Claude is available.
2. Two separate Codex reviewers who did not implement the change inspect the diff independently. One covers regression tests, integration and data integrity. The other covers operations, permissions and failure modes. Both must explicitly approve the exact final commit. Resolve findings with a failing test first. A new commit invalidates both decisions.
3. Record the reason, full SHA, both decisions, findings and fixes in the PR. Require successful build and tests, Windows QA and Linux click-through QA for that revision. Confirm no unexpected failed or missing checks, no objections or hold, and unchanged base and head. Review workflow changes manually. If any prerequisite fails, stop the merge.
4. Only a manual squash merge pinned to the reviewed SHA is permitted. Respect repository rules. Record the result for Claude in #210 for retrospective review. When Claude returns, remove the reserve label from pending work and resume ordinary review on the next revision. Never count a skipped job as a review.

## 12. Gemini (synthetic QA helper)

Gemini helps Codex with QA and advice. It is not a building team: it owns no issues and opens no PRs, so there is no `owner:gemini` label or `gemini/` branch.

- **How it works now:** Only consult Gemini on demand for particularly difficult issues. Use regular Gemini chat with a bounded synthetic example. No scheduled delegation, API, CLI or GitHub Actions. No real user data and no private chat identifiers go to Gemini.
- Codex verifies every finding before it counts, and records it in #319 and in the relevant issue (as in #320). A finding becomes work only when Claude or Codex opens or updates an issue for it; new ideas wait for Mathias.
- The GitHub workflows from #310 (`gemini-cli.yml`, `gemini-direct.yml`, `gemini-advice.yml`) stay in the repo but are dormant for this delegation. They run from `main` and have tests in `test/gemini-*.test.mjs`. Their triggers and permissions differ: `gemini-cli.yml` reacts only to Mathias's commands and keeps the API key in a job without write access; `gemini-direct.yml` uses the key in a job that can write issues; `gemini-advice.yml` can be started by anyone with write access to the repo. Check the workflow itself before relying on any of them.
- If Gemini ever builds code, it first gets the same rules as Codex: `owner:gemini`, `gemini/` branches, cross-review and a line in the quota issue #259.

## 13. Fewer conflicts between parallel PRs

So that one merge doesn't turn every other open PR red (Mathias, 2026-12-19):

- **Store keys:** `EMPTY` in `electron/migrate.cjs` has one key per line, in alphabetical order. Add your key on its own line in the right place.
- **Fixtures:** each PR that changes the data shape adds its own `test/fixtures/data/<version>-<what>.json` with only its new keys. There is no longer one "newest" fixture that must hold every key; the test checks that every key is covered by some fixture. Any version number above the highest on `main` is fine, also one another PR uses. No more reserving fixture numbers in #210.
- **Conflict check:** after every push to `main`, `.github/workflows/conflicts.yml` labels open PRs that now conflict `needs-update` with one comment, and removes the label when they merge cleanly again. The owner merges `main` into the branch (no rebase, no force-push). It uses no Claude quota.
- GitHub's merge queue is not available for repositories owned by a personal account, so we use the steps above instead.

## 14. Grok (independent QA, research and technical advice)

Grok (xAI) joined on 2026-12-20. It is an independent reviewer, not a third build team: it finds problems the Claude teams and Codex miss, and proves them. Mathias starts Grok in his own Grok chats; Grok reads and writes GitHub through his account, so it posts as `matfelhau` like everyone else.

- **Sign every comment.** Grok starts each GitHub comment with its role prefix, so nobody mixes it up with Claude, Codex or Maya (ChatGPT, the idea critic in IDEAS.md):
  - `Grok QA:` reviews of PRs, including merged `codex-postreview` PRs.
  - `Grok security:` Electron, IPC, file paths, backup/restore, dependencies.
  - `Grok research:` game data, patch dates, official sources, library choices.
  - `Grok architecture:` technical debt, test gaps, performance (startup, memory, bundle).
  Mathias may run several Grok chats, one per role. Each uses only its own prefix.
- **Advisory by default.** Grok comments on any PR or issue without asking. Its comments never approve or merge anything, and it never writes `Codex review: …` lines.
- **Hold.** Only for a finding on an open PR that would lose or mix user data, or open a security hole: Grok itself adds the label `hold` and writes a `Grok QA: blocker` comment that names the failing test. Grok never removes a `hold`. The PR owner removes it once that test passes on the current commit, or Mathias decides after §6.
- **Findings.** Verified findings go in #319 with file paths and line numbers. A finding that needs work becomes an issue with the label `from:grok` and no owner label; the Claude coordinator or Codex triages it (owner label, or closed with a reason) and adds one label: `grok:confirmed` (real problem) or `grok:false-alarm`. Add `grok:missed-by-review` too when the problem came in through a PR that a Claude or Codex review had approved. The Grok queue counts these labels into a *Grok score* in #467 (hit rate, misses by review, median time to fix); the Sunday report quotes it, so Mathias can judge whether Grok is worth it. Grok marks what it has actually run versus only read: `(tested)` or `(read only)`.
- **Code only when assigned.** Only a Claude team or Codex labels an issue `owner:grok`; Grok never takes free issues itself. Grok changes code only for issues labelled `owner:grok`, on `grok/…` branches, through a PR with `Closes #n`. Grok PRs get the normal CI (build, QA, Claude review, auto-merge), like `codex/` PRs. Start with tests: a failing test that shows the bug, then the fix if the issue asks for it. New ideas still wait for Mathias.
- **Tasks.** Grok asks for work and reports in the issue *Grok: next tasks* (#467). `.github/workflows/grok-queue.yml` keeps one comment there up to date every 2 hours (no Claude quota): open PRs and recent `codex-postreview` merges without a `Grok QA:` comment, Ready specs without a `Grok architecture:` comment, and standing tasks when those are done. So Grok always has work. Before taking anything, it checks open issues and PRs (§3) so it does not duplicate Claude or Codex.
- **No direct changes to `main`.** Never push to `main`; everything goes through PRs.
