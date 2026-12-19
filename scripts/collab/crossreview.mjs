// Cross-review gate between the Claude teams and Codex (docs/COLLAB.md).
//
// Claude PRs get the label "needs-review" and are not auto-merged by pr.yml. This script runs
// from .github/workflows/crossreview.yml (hourly, and when a review or comment arrives) and decides
// for each such PR: merge, wait, or mark it blocked. The decision itself is the pure function
// decide(), which test/crossreview.test.mjs covers.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const LABEL = 'needs-review';
export const BLOCKED = 'blocked';
export const HOLD = 'hold';
// Codex' GitHub app. Other authors only count when they are the repo owner or a collaborator.
export const CODEX_LOGINS = ['chatgpt-codex-connector[bot]', 'chatgpt-codex-connector'];
export const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR'];
export const REQUIRED_CHECKS = ['Build and test', 'QA', 'Windows QA', 'Claude review'];
// A PR is "small" when it may merge on green CI and get Codex' review afterwards.
export const SMALL = { lines: 200, files: 8 };
export const POST_REVIEW = 'codex-postreview';
// PRs opened before the cross-review started keep the old auto-merge (pr.yml uses the same date).
export const SINCE = '2026-12-18T14:00:00Z';
export const BIG_WAIT_H = 24;
// Files where a mistake can lose user data or change the merge gate: never "small".
const SENSITIVE = [/^\.github\//, /^electron\/migrate\.cjs$/, /^electron\/store/, /^electron\/backup\.cjs$/, /^electron\/main\.cjs$/];

const H = 3600 * 1000;
export const isCodex = (login) => CODEX_LOGINS.includes(String(login || '').toLowerCase());

// Explicit verdict line, e.g. "Codex review: approve" or "Codex review: request changes".
export function marker(body) {
  const m = /^\s*\**codex review:?\**\s*:?\s*(approve|approved|request[ _-]?changes|changes requested)\b/im.exec(String(body || ''));
  if (!m) return null;
  return /^approve/i.test(m[1]) ? 'approve' : 'request_changes';
}

// Codex' automatic review says this when it has nothing to report.
const CLEAN = /didn[’']?t find any (major )?issues|no (major )?issues found/i;

// The newest Codex verdict on the current head, or null. A 👍 reaction keeps its first date, so it
// only counts for the first head; on later rounds Codex answers with a review or a marker line.
// items: [{ kind: 'review'|'comment'|'reaction', login, association, state, body, content, at }]
export function codexVerdict(items, headAt) {
  const since = Date.parse(headAt);
  let best = null;
  for (const it of items) {
    const at = Date.parse(it.at);
    if (!(at >= since)) continue;
    const codex = isCodex(it.login);
    const trusted = codex || TRUSTED.includes(it.association);
    if (!trusted) continue;
    let v = marker(it.body);
    if (!v && codex) {
      if (it.kind === 'reaction') v = it.content === '+1' ? 'approve' : null;
      else if (it.state === 'APPROVED') v = 'approve';
      else if (it.state === 'CHANGES_REQUESTED') v = 'request_changes';
      else if (CLEAN.test(it.body || '')) v = 'approve';
      else if (it.kind === 'review' && it.body) v = 'request_changes';
    }
    if (v && (!best || at >= best.at)) best = { verdict: v, at };
  }
  return best && best.verdict;
}

// Latest run of each required check on the head commit: 'success' | 'failure' | 'pending'.
export function checksState(runs) {
  const latest = new Map();
  for (const r of runs) {
    const name = REQUIRED_CHECKS.find((n) => r.name === n || r.name.startsWith(n + ' '));
    if (!name) continue;
    const prev = latest.get(name);
    if (!prev || (r.id || 0) > (prev.id || 0)) latest.set(name, r);
  }
  if (latest.size < REQUIRED_CHECKS.length) return 'pending';
  const all = [...latest.values()];
  if (all.some((r) => r.status !== 'completed')) return 'pending';
  return all.every((r) => r.conclusion === 'success') ? 'success' : 'failure';
}

export function isSmall(pr, files) {
  if ((pr.additions || 0) + (pr.deletions || 0) > SMALL.lines) return false;
  if (files.length > SMALL.files) return false;
  return !files.some((f) => SENSITIVE.some((re) => re.test(f)));
}

// Claude teams' PRs opened after SINCE always need Codex' review, with or without the label.
export function needsCrossReview(pr, labels) {
  if (labels.includes(LABEL)) return true;
  return String(pr.head?.ref || '').startsWith('claude/') && Date.parse(pr.created_at) >= Date.parse(SINCE);
}

// When the head commit reached the PR: the first check run on it. A commit's own date can be
// hours older than the push, so it is only the fallback.
export function headTime(runs, commitDate) {
  const starts = runs.map((r) => Date.parse(r.started_at)).filter((t) => !Number.isNaN(t));
  return starts.length ? new Date(Math.min(...starts)).toISOString() : commitDate;
}

// Returns { action: 'merge' | 'wait' | 'block' | 'skip', reason }.
export function decide({ pr, labels, files, runs, items, headAt, now }) {
  if (!needsCrossReview(pr, labels)) return { action: 'skip', reason: 'no cross-review needed' };
  if (pr.draft) return { action: 'skip', reason: 'draft' };
  if (labels.includes(HOLD)) return { action: 'skip', reason: 'hold' };
  if (files.some((f) => f.startsWith('.github/'))) return { action: 'skip', reason: 'changes .github/, merged by hand' };
  const checks = checksState(runs);
  if (checks !== 'success') return { action: 'wait', reason: `checks ${checks}` };
  if (pr.mergeable_state === 'dirty') return { action: 'wait', reason: 'merge conflict' };
  const verdict = codexVerdict(items, headAt);
  if (verdict === 'approve') return { action: 'merge', reason: 'Codex approved' };
  if (verdict === 'request_changes') return { action: 'wait', reason: 'Codex requested changes' };
  // A blocked PR waits for Codex or Mathias; time alone never merges it.
  if (labels.includes(BLOCKED)) return { action: 'wait', reason: 'blocked' };
  const waited = (Date.parse(now) - Date.parse(headAt)) / H;
  // Small PRs merge as soon as CI and the Claude review are green; Codex reviews them afterwards
  // (label codex-postreview) and opens an issue if it finds something (Mathias, 2026-12-19).
  if (isSmall(pr, files)) return { action: 'merge', reason: 'small PR, Codex reviews after merge', postReview: true };
  if (waited >= BIG_WAIT_H) return { action: 'block', reason: `no Codex review in ${BIG_WAIT_H} h` };
  return { action: 'wait', reason: 'waiting for Codex' };
}

// ---- GitHub side (runs in Actions with GH_TOKEN) ----

const repo = () => process.env.GITHUB_REPOSITORY;
const api = (path, ...args) => JSON.parse(execFileSync('gh', ['api', path, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }) || 'null');
const pages = (path) => {
  const out = [];
  for (let p = 1; p < 20; p++) {
    const page = api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${p}`);
    const list = Array.isArray(page) ? page : page.check_runs || [];
    out.push(...list);
    if (list.length < 100) break;
  }
  return out;
};

function gather(n) {
  const R = `repos/${repo()}`;
  const pr = api(`${R}/pulls/${n}`);
  const files = pages(`${R}/pulls/${n}/files`).map((f) => f.filename);
  const runs = pages(`${R}/commits/${pr.head.sha}/check-runs`);
  const commit = api(`${R}/commits/${pr.head.sha}`);
  const headAt = headTime(runs, commit.commit.committer.date);
  const items = [
    ...pages(`${R}/pulls/${n}/reviews`).map((r) => ({ kind: 'review', login: r.user?.login, association: r.author_association, state: r.state, body: r.body, at: r.submitted_at })),
    ...pages(`${R}/issues/${n}/comments`).map((c) => ({ kind: 'comment', login: c.user?.login, association: c.author_association, body: c.body, at: c.created_at })),
    ...pages(`${R}/issues/${n}/reactions`).map((x) => ({ kind: 'reaction', login: x.user?.login, content: x.content, at: x.created_at })),
  ];
  return { pr, labels: pr.labels.map((l) => l.name), files, runs, items, headAt, now: new Date().toISOString() };
}

function act(n, input, d) {
  const R = repo();
  console.log(`#${n}: ${d.action} (${d.reason})`);
  if (d.action === 'merge') {
    if (d.postReview) api(`repos/${R}/issues/${n}/labels`, '-f', `labels[]=${POST_REVIEW}`);
    execFileSync('gh', ['pr', 'merge', String(n), '-R', R, '--squash', '--delete-branch', '--match-head-commit', input.pr.head.sha], { stdio: 'inherit' });
    execFileSync('gh', ['workflow', 'run', 'preview.yml', '-R', R, '--ref', 'main'], { stdio: 'inherit' });
  } else if (d.action === 'block') {
    api(`repos/${R}/issues/${n}/labels`, '-f', `labels[]=${BLOCKED}`);
    api(`repos/${R}/issues/${n}/comments`, '-f', `body=Ingen review fra Codex på ${BIG_WAIT_H} timer, så PR-en er merket \`blocked\`. Codex: se docs/COLLAB.md og svar med \`Codex review: approve\` eller \`Codex review: request changes\`.`);
  }
}

async function main() {
  const only = process.argv[2];
  const list = only ? [Number(only)] : pages(`repos/${repo()}/pulls?state=open`)
    .filter((p) => needsCrossReview(p, p.labels.map((l) => l.name)))
    .map((p) => p.number);
  for (const n of list) {
    try {
      const input = gather(n);
      act(n, input, decide(input));
    } catch (e) {
      console.log(`#${n}: error ${e.message}`);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
