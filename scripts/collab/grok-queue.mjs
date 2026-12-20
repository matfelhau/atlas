// Keeps Grok's review queue in #467 full without using any Claude quota (docs/COLLAB.md §14).
// Runs every 2 hours from .github/workflows/grok-queue.yml. It lists the work Grok has not done
// yet in one comment on #467 (edited in place): open PRs without a "Grok QA:" comment, merged
// codex-postreview PRs from the last 3 days without one, and Ready specs without a
// "Grok architecture:" comment. When all of that is done, Grok takes the standing tasks.
// The decision is plan(), tested in test/grok-queue.test.mjs.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const ISSUE = 467;
export const MARKER = '<!-- grok-queue -->';
export const MAX = 10;
const DAYS = 3;

const names = (x) => (x.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
export const signed = (bodies, prefix) => bodies.some((b) => String(b || '').trimStart().startsWith(prefix));

// prs: [{ number, title, draft, merged_at, labels, bodies }]; specs: [{ number, title, labels, bodies }]
export function plan({ prs = [], specs = [], now = Date.now() }) {
  const since = now - DAYS * 864e5;
  const review = prs
    .filter((p) => !p.merged_at && !p.draft && !signed(p.bodies, 'Grok QA:'))
    .sort((a, b) => a.number - b.number).slice(0, MAX);
  const post = prs
    .filter((p) => p.merged_at && Date.parse(p.merged_at) >= since && names(p).includes('codex-postreview') && !signed(p.bodies, 'Grok QA:'))
    .sort((a, b) => a.number - b.number).slice(0, MAX);
  const spec = specs
    .filter((s) => /^Spec /.test(s.title) && !/write spec/i.test(s.title) && !signed(s.bodies, 'Grok architecture:'))
    .sort((a, b) => a.number - b.number).slice(0, 5);
  return { review: review.map((p) => p.number), post: post.map((p) => p.number), spec: spec.map((s) => s.number) };
}

// How good is Grok? Counted from triage labels on from:grok issues (docs/COLLAB.md §14).
// issues: [{ labels, state, created_at, closed_at }]
export function score(issues) {
  const mine = issues.filter((i) => !i.pull_request && names(i).includes('from:grok'));
  const has = (i, l) => names(i).includes(l);
  const real = mine.filter((i) => has(i, 'grok:confirmed'));
  const fixed = real.filter((i) => i.state === 'closed' && i.closed_at);
  const days = fixed.map((i) => (Date.parse(i.closed_at) - Date.parse(i.created_at)) / 864e5).sort((a, b) => a - b);
  const median = days.length ? days[Math.floor((days.length - 1) / 2)] : null;
  return {
    total: mine.length,
    confirmed: real.length,
    falseAlarm: mine.filter((i) => has(i, 'grok:false-alarm')).length,
    untriaged: mine.filter((i) => !has(i, 'grok:confirmed') && !has(i, 'grok:false-alarm')).length,
    missed: real.filter((i) => has(i, 'grok:missed-by-review')).length,
    fixed: fixed.length,
    medianDays: median === null ? null : Math.round(median * 10) / 10,
  };
}

export function renderScore(s) {
  const judged = s.confirmed + s.falseAlarm;
  const hit = judged ? `${Math.round((100 * s.confirmed) / judged)} %` : 'n/a';
  return [
    '**Grok score** (all `from:grok` issues so far)',
    `- Findings: ${s.total} · confirmed real: ${s.confirmed} · false alarms: ${s.falseAlarm} · not triaged yet: ${s.untriaged} · hit rate: ${hit}`,
    `- Missed by Claude/Codex review: ${s.missed}`,
    `- Fixed: ${s.fixed} · median time to fix: ${s.medianDays === null ? 'n/a' : `${s.medianDays} days`}`,
  ].join('\n');
}

const list = (ns) => (ns.length ? ns.map((n) => `#${n}`).join(', ') : 'none');

export function render(q, at = new Date().toISOString(), sc = null) {
  const empty = !q.review.length && !q.post.length && !q.spec.length;
  return [
    MARKER,
    `**Grok queue** (updated automatically every 2 hours, ${at.slice(0, 16).replace('T', ' ')} UTC; docs/COLLAB.md §14)`,
    '',
    `1. **Grok QA:** review open PRs: ${list(q.review)}`,
    `2. **Grok QA:** post-review merged \`codex-postreview\` PRs: ${list(q.post)}`,
    `3. **Grok architecture:** risk check of Ready specs (missing tests, data/backup/migration impact): ${list(q.spec)}`,
    '',
    empty
      ? '**Nothing new.** Take a standing task: retest open items in `docs/QA.md`; **Grok research:** verify patch dates and resets in `electron/games/*.cjs` against official sources; **Grok security:** review the newest changes to `electron/preload.cjs` and IPC handlers in `electron/main.cjs`; **Grok architecture:** next test gap from your list in #319.'
      : 'Done with an item = your signed comment on it. It drops off this list on the next update.',
    ...(sc ? ['', renderScore(sc)] : []),
  ].join('\n');
}

const api = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }) || 'null');
const pages = (url) => {
  const out = [];
  for (let p = 1; p < 10; p++) {
    const page = api(`${url}${url.includes('?') ? '&' : '?'}per_page=100&page=${p}`);
    out.push(...page);
    if (page.length < 100) break;
  }
  return out;
};

function main() {
  const R = `repos/${process.env.GITHUB_REPOSITORY}`;
  const bodies = (n, pr) => [
    ...pages(`${R}/issues/${n}/comments`).map((c) => c.body),
    ...(pr ? pages(`${R}/pulls/${n}/reviews`).map((r) => r.body) : []),
  ];
  const open = pages(`${R}/pulls?state=open`);
  const closed = api(`${R}/pulls?state=closed&sort=updated&direction=desc&per_page=50`).filter((p) => p.merged_at);
  const prs = [...open, ...closed].map((p) => ({ ...p, bodies: bodies(p.number, true) }));
  const specs = pages(`${R}/issues?state=open`)
    .filter((i) => !i.pull_request && /^Spec /.test(i.title))
    .map((i) => ({ ...i, bodies: bodies(i.number, false) }));
  const q = plan({ prs, specs });
  console.log(JSON.stringify(q));
  const sc = score(pages(`${R}/issues?state=all&labels=from:grok`));
  console.log(JSON.stringify(sc));
  const body = render(q, undefined, sc);
  if (process.env.DRY_RUN) return console.log(body); // local check without writing
  const mine = pages(`${R}/issues/${ISSUE}/comments`).find((c) => String(c.body).startsWith(MARKER));
  if (mine) api('-X', 'PATCH', `${R}/issues/comments/${mine.id}`, '-f', `body=${body}`);
  else api(`${R}/issues/${ISSUE}/comments`, '-f', `body=${body}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
