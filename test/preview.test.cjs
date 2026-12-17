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
