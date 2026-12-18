const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateData, cleanData, KINDS, MAX_TEXT } = require('../electron/patchchanges.cjs');

const IDS = ['furina', 'nahida'];
const SRC = 'https://www.hoyolab.com/article/1';
const good = () => ({ updated: '2026-12-18', versions: { '7.3': { checked: true, source: SRC, changes: [{ char: 'furina', kind: 'fix', text: 'Fixed an issue.' }] } } });
const bad = (fn) => { const d = good(); fn(d.versions['7.3'], d); return validateData(d, IDS); };

test('the shipped files are valid with the real character ids', async () => {
  const dir = path.join(__dirname, '..', 'src', 'data');
  const ids = JSON.parse(fs.readFileSync(path.join(dir, 'genshin-characters.json'), 'utf8'));
  const list = (Array.isArray(ids) ? ids : ids.characters || Object.values(ids)).map((c) => c.id);
  assert.ok(list.length > 10, 'found character ids');
  const file = JSON.parse(fs.readFileSync(path.join(dir, 'genshin-patch-changes.json'), 'utf8'));
  assert.deepEqual(validateData(file, list), []);
});

test('a good file has no errors and the constants are as specified', () => {
  assert.deepEqual(validateData(good(), IDS), []);
  assert.deepEqual(KINDS, ['adjustment', 'fix', 'optimization']);
  assert.equal(MAX_TEXT, 300);
  assert.deepEqual(validateData({ updated: null, versions: {} }, IDS), []);
});

test('each kind of mistake fails', () => {
  assert.match(validateData({ updated: null, versions: { '7': {} } }, IDS).join(), /not a version number/);
  assert.match(bad((v) => { v.changes[0].char = 'nobody'; }).join(), /unknown character/);
  assert.match(bad((v) => { v.changes[0].kind = 'buff'; }).join(), /unknown kind/);
  assert.match(bad((v) => { v.changes[0].text = '  '; }).join(), /text is empty/);
  assert.match(bad((v) => { v.changes[0].text = 'x'.repeat(MAX_TEXT + 1); }).join(), /over 300/);
  assert.match(bad((v) => { delete v.source; }).join(), /needs a source/);
  assert.match(bad((v) => { v.source = 'http://example.com/a'; }).join(), /safe https/);
  assert.match(bad((v) => { v.source = 'javascript:alert(1)'; }).join(), /safe https/);
  assert.match(bad((v) => { v.checked = 'yes'; }).join(), /checked must be/);
  assert.match(bad((v) => { v.changes = {}; }).join(), /changes must be a list/);
  assert.match(bad((v, d) => { d.updated = 'yesterday'; }).join(), /updated/);
  assert.deepEqual(bad((v) => { v.text = 'x'.repeat(MAX_TEXT); v.changes[0].text = 'x'.repeat(MAX_TEXT); }), []);
});

test('an unchecked version needs no source', () => {
  assert.deepEqual(bad((v) => { v.checked = false; delete v.source; v.changes = []; }), []);
});

test('cleanData drops the bad parts and keeps the rest', () => {
  const d = good();
  d.versions['7.4'] = { checked: true, source: null, changes: [] };
  d.versions['x'] = { checked: false, changes: [] };
  d.versions['7.5'] = { checked: false, source: SRC, changes: [{ char: 'furina', kind: 'nope', text: 'a' }, { char: 'nahida', kind: 'fix', text: ' ok ' }, null, { char: 'nobody', kind: 'fix', text: 'b' }] };
  const c = cleanData(d, IDS);
  assert.deepEqual(Object.keys(c.versions), ['7.3', '7.5']);
  assert.deepEqual(c.versions['7.5'].changes, [{ char: 'nahida', kind: 'fix', text: 'ok' }]);
  assert.equal(c.updated, '2026-12-18');
  assert.equal(cleanData(d).versions['7.5'].changes.length, 2, 'without ids every known kind is kept');
});

test('non-object input gives the empty shape', () => {
  for (const x of [null, undefined, 5, 'x', [], { versions: [] }]) assert.deepEqual(cleanData(x), { updated: null, versions: {} });
  assert.match(validateData(null).join(), /not an object/);
  assert.ok(validateData({ updated: null, versions: [] }).length > 0);
});
