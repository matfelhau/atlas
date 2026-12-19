const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const CharNames = require('../electron/charnames.cjs');
const Scanner = require('../electron/scanner.cjs');
const genshin = require('../electron/scan/genshin.cjs');
const game = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const Backup = require('../electron/backup.cjs');

const root = path.join(__dirname, '..', 'src', 'data');
const characters = JSON.parse(fs.readFileSync(path.join(root, 'genshin-characters.json'), 'utf8'));
const details = JSON.parse(fs.readFileSync(path.join(root, 'genshin-details.json'), 'utf8'));
const data = genshin.namesFrom(characters, details); // samme data som main.cjs gir skanneren
const nameOf = CharNames.makeNameOf(() => data);

test('known scanner slug resolves to the display name', () => {
  assert.equal(nameOf('kamisato-ayaka'), 'Kamisato Ayaka');
});

test('numeric Enka id (number or string) still resolves', () => {
  assert.equal(nameOf(10000002), 'Kamisato Ayaka');
  assert.equal(nameOf('10000002'), 'Kamisato Ayaka');
});

test('unknown id falls back to the id itself, also before the scanner is ready', () => {
  assert.equal(nameOf('not-a-character'), 'not-a-character');
  assert.equal(nameOf(99999999), '99999999');
  assert.equal(CharNames.makeNameOf(() => undefined)('kamisato-ayaka'), 'kamisato-ayaka');
});

test('compare → rendered text shows the name for a build saved through Scanner.save()', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-names-'));
  const ayaka = data.characters.find((c) => c.id === 'kamisato-ayaka');
  const scanner = new Scanner(dir, { layout: genshin, game, data });
  scanner.chars = { 'kamisato-ayaka': { enka: ayaka.enka, level: 90, ascension: 6, cons: 0 } };
  scanner.save();
  const written = JSON.parse(fs.readFileSync(path.join(dir, 'scans.json'), 'utf8'));
  assert.deepEqual(Object.keys(written.chars), ['kamisato-ayaka']);

  const backup = { format: 1, at: Date.now(), version: '0.1.3', files: { 'atlas-data.json': { version: 1, sessions: [] }, 'scans.json': { chars: {} } } };
  const current = { data: { version: 1, sessions: [] }, builds: Scanner.read(path.join(dir, 'scans.json')), history: { chars: {} } };
  const r = Backup.compare(backup, current, { nameOf });
  assert.deepEqual(r.groups.removed.builds.rows, [{ id: 'kamisato-ayaka', name: 'Kamisato Ayaka' }]);

  const { render } = await import('./helpers/render.mjs');
  const html = await render('../../src/RestorePreview.jsx', { preview: r, games: [] }, 'RestoreView');
  assert.match(html, /Kamisato Ayaka/);
  assert.doesNotMatch(html, /kamisato-ayaka/);
});
