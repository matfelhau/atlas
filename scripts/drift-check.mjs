// Report only. The panel is a snapshot, not proof that a scheduled job ran.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

export function audit({ now = Date.now(), extra = '' } = {}) {
  const { teams } = JSON.parse(read('docs/TEAMS.json'));
  const { scripts } = JSON.parse(read('package.json'));
  const errors = new Set();
  const overdue = [];
  const docs = Object.fromEntries(['AGENTS.md', 'docs/COLLAB.md', 'docs/ROUTINES.md',
    'docs/DESIGN.md', 'docs/QA.md'].map(file => [file, read(file)]));
  for (const [file, text] of Object.entries({ ...docs, extra })) {
    for (const [, link] of text.matchAll(/\]\(([^\s)#]+)(?:#[^)]*)?\)/g)) {
      if (/^(?:[a-z]+:|\/)/i.test(link)) continue;
      if (!fs.existsSync(path.resolve(root, path.dirname(file), link))) errors.add(file + ' missing ' + link);
    }
    for (const [, command] of text.matchAll(/`npm run ([\w:-]+)/g)) {
      if (!Object.hasOwn(scripts, command)) errors.add(file + ' missing script ' + command);
    }
    for (const [, workflow] of text.matchAll(/`(\.github\/workflows\/[\w.-]+\.ya?ml)`/g)) {
      if (!fs.existsSync(path.join(root, workflow))) errors.add(file + ' missing ' + workflow);
    }
  }
  for (const team of teams) {
    for (const agent of team.agents) {
      const at = agent.next?.at;
      if (at == null) continue;
      if (!Number.isFinite(Date.parse(at))) errors.add('Invalid next time for ' + agent.id);
      else if (Date.parse(at) < now) overdue.push(team.id + '/' + agent.id + ' ' + at);
    }
  }
  const team = id => teams.find(t => t.id === id);
  for (const owner of ['claude', 'codex', 'grok']) {
    for (const file of ['AGENTS.md', 'docs/COLLAB.md']) {
      if (!docs[file].includes('owner:' + owner)) errors.add(file + ' missing owner:' + owner);
    }
  }
  const gemini = team('gemini');
  if (!gemini || /timesjekk/i.test(JSON.stringify(gemini)) || /per hourly check/i.test(docs['docs/COLLAB.md']))
    errors.add('Check on-demand Gemini policy');
  for (const role of ['FoU', 'Design']) {
    if (!team('codex')?.mission.includes(role)) errors.add('Missing Codex department ' + role);
  }
  return { errors: [...errors], overdue };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = audit();
  console.log(JSON.stringify(result, null, 2));
  if (result.errors.length) process.exitCode = 1;
}
