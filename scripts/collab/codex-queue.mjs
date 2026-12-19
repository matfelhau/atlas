// Keeps Codex' task queue full without using any Claude quota (docs/COLLAB.md §10).
// Runs every 10 minutes from .github/workflows/codex-queue.yml: when Codex has fewer than TARGET
// open tasks, free "Spec <n>: …" issues get the label owner:codex, oldest first, while at least
// KEEP_FREE free specs stay for the Claude build team. The decision is plan(), tested in
// test/codex-queue.test.mjs.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const TARGET = 10;
export const KEEP_FREE = 2;
const NOT_TASKS = ['blocked', 'claude-status', 'hold'];

const names = (issue) => (issue.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
const owned = (issue) => names(issue).some((n) => n.startsWith('owner:'));

// A task Codex can work on now: owned by Codex, not blocked, not a meta issue (its own
// "Codex: …" coordination issues or idea-round handovers).
export const isCodexTask = (issue) =>
  names(issue).includes('owner:codex') &&
  !names(issue).some((n) => NOT_TASKS.includes(n)) &&
  !/^(Codex:|Idea round)/i.test(issue.title);

// A spec ready to build that nobody has taken. "(write spec)" issues are for the Plan team.
export const isFreeSpec = (issue) =>
  !issue.pull_request && !owned(issue) && /^Spec /.test(issue.title) && !/write spec/i.test(issue.title) &&
  !names(issue).some((n) => NOT_TASKS.includes(n));

export function plan(issues, target = TARGET, keepFree = KEEP_FREE) {
  const open = issues.filter((i) => !i.pull_request && i.state !== 'closed');
  const have = open.filter(isCodexTask).length;
  const free = open.filter(isFreeSpec).sort((a, b) => a.number - b.number);
  const room = Math.max(0, free.length - keepFree);
  const take = free.slice(0, Math.min(Math.max(0, target - have), room));
  return { have, free: free.length, take: take.map((i) => i.number), low: have + take.length < target };
}

const api = (...args) => JSON.parse(execFileSync('gh', ['api', ...args], { encoding: 'utf8' }) || 'null');

function main() {
  const R = `repos/${process.env.GITHUB_REPOSITORY}`;
  const issues = [];
  for (let p = 1; p < 10; p++) {
    const page = api(`${R}/issues?state=open&per_page=100&page=${p}`);
    issues.push(...page);
    if (page.length < 100) break;
  }
  const res = plan(issues);
  console.log(JSON.stringify(res));
  for (const n of res.take) {
    api(`${R}/issues/${n}/labels`, '-f', 'labels[]=owner:codex');
    api(`${R}/issues/${n}/comments`, '-f', 'body=Added to Codex\' queue automatically (docs/COLLAB.md §10). Codex: comment "Taking this" when you start.');
  }
  if (res.take.length) {
    api(`${R}/issues/210/comments`, '-f', `body=Queue refill: ${res.take.map((n) => `#${n}`).join(', ')} are now \`owner:codex\`. Codex has ${res.have + res.take.length} open tasks.`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
