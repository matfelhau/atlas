// docs/TEAMS.json driver team-kontrollpanelet. Testen sikrer at fila har formen siden forventer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'TEAMS.json'), 'utf8'));
const iso = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)) && /T.*Z$/.test(v);
const STATUS = ['aktiv', 'venter', 'hviler'];

test('TEAMS.json has format 1, a timestamp and at least one team', () => {
  assert.equal(data.format, 1);
  assert.ok(iso(data.updated), 'updated must be an ISO time in UTC');
  assert.ok(Array.isArray(data.teams) && data.teams.length > 0);
});

test('every team and agent has the fields the panel shows', () => {
  const ids = new Set();
  for (const t of data.teams) {
    assert.ok(t.id && t.name && t.mission, `team ${t.id} needs id, name, mission`);
    assert.match(t.name, /-teamet$/, 'team names use the "-teamet" form, no personal names');
    assert.ok(Array.isArray(t.agents) && t.agents.length > 0, `${t.name} needs agents`);
    if (t.now != null) assert.ok(typeof t.now === 'string' && t.now.length > 0 && t.now.length <= 160, `${t.name}: now must be one short sentence`);
    assert.ok(t.waiting == null || (typeof t.waiting === 'string' && t.waiting.length > 0 && t.waiting.length <= 160), `${t.name}: waiting must be null or one short sentence`);
    for (const a of t.agents) {
      assert.ok(!ids.has(a.id), `duplicate agent id ${a.id}`);
      ids.add(a.id);
      assert.ok(a.name && a.now, `${a.id} needs name and now`);
      assert.ok(STATUS.includes(a.status), `${a.id} status must be one of ${STATUS}`);
      assert.match(a.thread, /^cmsg_/, `${a.id} needs its thread id`);
      assert.ok(a.last && a.last.text, `${a.id} needs last.text`);
      if (a.last.pr != null) assert.ok(Number.isInteger(a.last.pr) && a.last.pr > 0);
      if (a.last.at != null) assert.ok(iso(a.last.at));
      assert.ok(a.next && a.next.text, `${a.id} needs next.text`);
      assert.ok(a.next.at === null || iso(a.next.at), `${a.id} next.at must be ISO or null`);
      assert.ok(iso(a.updated), `${a.id} updated must be ISO`);
    }
  }
});

test('external contributors have consistent input counts', () => {
  for (const x of data.external || []) {
    assert.ok(x.name && x.role && x.kind);
    const n = x.inputs;
    const sum = (n.taken || 0) + (n.covered || 0) + (n.waiting || 0) + (n.dropped || 0);
    assert.equal(sum, n.total, `${x.name}: taken + covered + waiting + dropped must equal total`);
    if (x.last_input) assert.match(x.last_input.id, /^M\d+$/);
  }
});

const collab = fs.readFileSync(path.join(__dirname, '..', 'docs', 'COLLAB.md'), 'utf8');
const section = (n) => collab.split(/\n## /).find((x) => x.startsWith(`${n}. `)) || '';

test('Grok is listed as a team and §1 knows its labels', () => {
  const grok = data.teams.find((t) => t.id === 'grok');
  assert.ok(grok, 'grok team missing');
  assert.ok(grok.agents.length >= 1);
  for (const label of ['owner:grok', 'from:grok']) assert.ok(section(1).includes(label), `§1 misses ${label}`);
});

test('COLLAB §14 keeps the Grok role limits', () => {
  const s = section(14);
  assert.match(s, /^14\. Grok/);
  for (const prefix of ['Grok QA:', 'Grok security:', 'Grok research:', 'Grok architecture:']) assert.ok(s.includes(prefix), prefix);
  // Code access: only assigned owner:grok issues, on grok/ branches, through PRs.
  assert.match(s, /Grok changes code only for issues labelled `owner:grok`/);
  assert.match(s, /Grok never takes free issues itself/);
  assert.match(s, /`grok\/…` branches/);
  // Approval: never approves, merges or writes Codex verdicts.
  assert.match(s, /never approve or merge anything/);
  assert.match(s, /never writes `Codex review: …` lines/);
  // Hold: Grok sets it, only for data loss or security, and never removes it.
  assert.match(s, /Grok itself adds the label `hold`/);
  assert.match(s, /Grok never removes a `hold`/);
  // No direct pushes.
  assert.match(s, /Never push to `main`/);
});
