const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isPreview, seedFromStable } = require('../electron/preview.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-preview-'));

test('isPreview kjenner igjen forhåndsversjoner', () => {
  assert.equal(isPreview('0.1.3-preview.12'), true);
  assert.equal(isPreview('0.1.2'), false);
  assert.equal(isPreview('0.2.0-beta.1'), false);
});

test('kopierer data fra offisiell Atlas første gang', () => {
  const stable = tmp();
  const prev = path.join(tmp(), 'Atlas Preview');
  fs.writeFileSync(path.join(stable, 'atlas-data.json'), JSON.stringify({ sessions: [1], active: { genshin: { start: 1, seen: 2 } } }));
  assert.equal(seedFromStable(stable, prev), true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(prev, 'atlas-data.json'), 'utf8')), { sessions: [1], active: {} });
});

test('Preview needs its own screen reading choice', () => {
  const stable = tmp(), prev = tmp();
  const settings = require('../electron/settings.cjs');
  const data = {};
  settings.write(data, 'scanner', true);
  fs.writeFileSync(path.join(stable, 'atlas-data.json'), JSON.stringify(data));
  assert.equal(seedFromStable(stable, prev), true);
  assert.equal(settings.read(JSON.parse(fs.readFileSync(path.join(prev, 'atlas-data.json')))).scanner, false);
  assert.equal(settings.read(data).scanner, true);
});

test('overskriver aldri Preview sine egne data', () => {
  const stable = tmp();
  const prev = tmp();
  fs.writeFileSync(path.join(stable, 'atlas-data.json'), '{}');
  fs.writeFileSync(path.join(prev, 'atlas-data.json'), 'preview');
  assert.equal(seedFromStable(stable, prev), false);
  assert.equal(fs.readFileSync(path.join(prev, 'atlas-data.json'), 'utf8'), 'preview');
});

test('gjør ingenting uten offisielle data eller når mappene er like', () => {
  const dir = tmp();
  assert.equal(seedFromStable(tmp(), tmp()), false);
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), 'x');
  assert.equal(seedFromStable(dir, dir), false);
});

test('preview-oppsettet tar med release notes når workflowen gir en fil', () => {
  const file = require.resolve('../build/preview.config.cjs');
  delete require.cache[file];
  process.env.ATLAS_NOTES_FILE = 'release-notes.md';
  assert.deepEqual(require(file).releaseInfo, { releaseNotesFile: 'release-notes.md' });
  delete require.cache[file];
  delete process.env.ATLAS_NOTES_FILE;
  assert.equal(require(file).releaseInfo, undefined);
});

test('Preview rests its scanner while the official Atlas is running; the official app never yields', () => {
  const { yieldsScanner, STABLE_EXE } = require('../electron/preview.cjs');
  const both = new Set(['genshinimpact.exe', 'atlas.exe', 'atlas preview.exe']);
  assert.equal(STABLE_EXE, `${require('../package.json').build.productName.toLowerCase()}.exe`);
  assert.equal(yieldsScanner('0.1.3-preview.197', both), true);
  assert.equal(yieldsScanner('0.1.3-preview.197', new Set(['genshinimpact.exe', 'atlas preview.exe'])), false);
  assert.equal(yieldsScanner('0.1.2', both), false);
  assert.equal(yieldsScanner('0.1.3-preview.1', null), false, 'no process list yet');
  assert.equal(yieldsScanner('0.1.3-preview.1', undefined), false);
});
