// After every push to main: mark open PRs that now conflict with main (label needs-update + one
// comment), and unmark them once they merge cleanly again (docs/COLLAB.md §13). Uses no Claude quota.
// The decision is changes(), tested in test/conflicts.test.mjs.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const LABEL = 'needs-update';

// prs: [{ number, mergeable_state, labels: [names] }] -> { add: [n], remove: [n] }
export function changes(prs) {
  const add = [], remove = [];
  for (const p of prs) {
    const has = p.labels.includes(LABEL);
    if (p.mergeable_state === 'dirty' && !has) add.push(p.number);
    else if (has && ['clean', 'unstable', 'blocked', 'has_hooks', 'behind'].includes(p.mergeable_state)) remove.push(p.number);
  }
  return { add, remove };
}

const api = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }) || 'null');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const R = `repos/${process.env.GITHUB_REPOSITORY}`;
  const open = api(`${R}/pulls?state=open&per_page=100`).filter((p) => p.head.repo?.full_name === process.env.GITHUB_REPOSITORY);
  const prs = [];
  for (const p of open) {
    // GitHub computes mergeability lazily after a push; ask again until it is known.
    let full = api(`${R}/pulls/${p.number}`);
    for (let i = 0; i < 5 && full.mergeable_state === 'unknown'; i++) { await sleep(6000); full = api(`${R}/pulls/${p.number}`); }
    prs.push({ number: p.number, mergeable_state: full.mergeable_state, labels: full.labels.map((l) => l.name) });
  }
  const { add, remove } = changes(prs);
  for (const n of add) {
    api(`${R}/issues/${n}/labels`, '-f', `labels[]=${LABEL}`);
    api(`${R}/issues/${n}/comments`, '-f', 'body=This PR now conflicts with `main`. Owner: merge `main` into the branch (no rebase or force-push) and push; the label goes away by itself (docs/COLLAB.md §13).');
  }
  for (const n of remove) api('-X', 'DELETE', `${R}/issues/${n}/labels/${LABEL}`);
  console.log(JSON.stringify({ add, remove }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
