// Tells Codex when the Claude teams are out of quota and when they are back (docs/COLLAB.md §9).
// State lives in the title of the open issue labelled "claude-status": "Claude status: 🟢 up" or "🔴 down".
//
//   node scripts/collab/claude-status.mjs ci <execution-file> <verdict>   (from pr.yml's Claude review)
//   node scripts/collab/claude-status.mjs set up|down "<reason>"          (by hand or from a Claude session)

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const LABEL = 'claude-status';
export const TITLE = { up: 'Claude status: 🟢 up', down: 'Claude status: 🔴 down' };

// Errors that mean the Claude account is out of quota (not a bug in the PR).
const QUOTA = /usage limit|limit reached|rate[ _-]?limit|credit balance|out of (credits|quota)|quota exceeded|\b429\b/i;
export const isQuotaError = (text) => QUOTA.test(String(text || ''));

// Set by hand when the token budget goes to pause/stopp. CI must not flip it back to up just because
// one review still worked: the team chose to slow down, the quota is not empty.
export const BUDGET = ' (budget)';
export const isBudgetDown = (title) => String(title || '').endsWith(BUDGET);

export const stateOf = (title) => (/🔴|\bdown\b/i.test(String(title || '')) ? 'down' : 'up');

// What a CI review run says about Claude: 'up' when it produced a verdict, 'down' when it failed
// on quota, otherwise null (a normal failure says nothing about the quota).
export function fromReview(verdict, log) {
  if (verdict === 'approve' || verdict === 'request_changes') return 'up';
  return isQuotaError(log) ? 'down' : null;
}

// Only the run's own result and error entries, never tool output: the diff under review may itself
// mention "usage limit" or "429".
export function errorText(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return ''; }
  const list = Array.isArray(data) ? data : [data];
  return list
    .filter((m) => m && (m.type === 'result' || m.type === 'error' || m.is_error))
    .map((m) => [m.subtype, m.error, m.result, m.message?.content?.[0]?.text].filter((x) => typeof x === 'string').join(' '))
    .join('\n');
}

// Returns the change to make, or null when the issue already shows this state.
// manual: the change comes from `set`, not from a CI review.
export function transition(title, next, manual = false) {
  if (!next) return null;
  if (!manual && next === 'up' && isBudgetDown(title)) return null;
  const want = next === 'down' && manual ? TITLE.down + BUDGET : TITLE[next];
  if (String(title || '') === want || (!manual && stateOf(title) === next)) return null;
  return { title: want, state: next };
}

export function message(next, reason) {
  const why = reason ? ` ${reason}` : '';
  return next === 'down'
    ? `🔴 **Claude is down.**${why}\n\nCodex: take over building as in docs/COLLAB.md §9. Claude reviews may fail until Claude is back; don't re-run them in a loop.`
    : `🟢 **Claude is back.**${why}\n\nCodex: hand back what you took over (docs/COLLAB.md §9) and re-run failed Claude reviews one at a time.`;
}

const api = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8' }) || 'null');

export function apply(next, reason, manual = false) {
  const R = `repos/${process.env.GITHUB_REPOSITORY || 'matfelhau/atlas'}`;
  const issue = api(`${R}/issues?state=open&labels=${LABEL}&per_page=1`)[0];
  if (!issue) return console.log('no claude-status issue');
  const t = transition(issue.title, next, manual);
  if (!t) return console.log(`no change (${issue.title})`);
  api('-X', 'PATCH', `${R}/issues/${issue.number}`, '-f', `title=${t.title}`);
  api(`${R}/issues/${issue.number}/comments`, '-f', `body=${message(next, reason)}`);
  console.log(`claude-status -> ${next}`);
}

function main() {
  const [mode, a, b] = process.argv.slice(2);
  if (mode === 'ci') {
    let log = '';
    try { log = a ? readFileSync(a, 'utf8') : ''; } catch {}
    const next = fromReview(b, errorText(log));
    if (next) apply(next, next === 'down' ? 'The CI Claude review hit the usage limit.' : 'A CI Claude review worked again.');
  } else if (mode === 'set' && (a === 'up' || a === 'down')) {
    apply(a, b, true);
  } else {
    console.log('usage: claude-status.mjs ci <execution-file> <verdict> | set up|down "<reason>"');
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
