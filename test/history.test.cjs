// Build-historikk (electron/history.cjs): nye bilder bare ved endring, i rekkefølge, først sett.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const History = require('../electron/history.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-history-'));
const b = (level, scanned = 1) => ({ id: 1, level, cons: 0, relics: [], stats: {}, scanned });

test('an unchanged build is not recorded twice', () => {
  const data = { chars: {} };
  assert.equal(History.add(data, { 1: b(80) }, 10), 1);
  assert.equal(History.add(data, { 1: b(80, 99) }, 20), 0); // bare tidsstempelet er nytt
  assert.equal(data.chars[1].length, 1);
});

test('changed builds are appended in time order', () => {
  const data = { chars: {} };
  History.add(data, { 1: b(70) }, 10);
  History.add(data, { 1: b(80) }, 20);
  History.add(data, { 1: b(90) }, 30);
  assert.deepEqual(data.chars[1].map((s) => [s.at, s.build.level]), [[10, 70], [20, 80], [30, 90]]);
});

test('a snapshot older than the last one is ignored', () => {
  const data = { chars: {} };
  History.add(data, { 1: b(80) }, 20);
  assert.equal(History.add(data, { 1: b(90) }, 10), 0);
});

test('snapshots are copies, not shared with the live build', () => {
  const data = { chars: {} };
  const live = b(80);
  History.add(data, { 1: live }, 10);
  live.level = 90;
  assert.equal(data.chars[1][0].build.level, 80);
});

test('the list is capped but the first snapshot (first seen) is kept', () => {
  const data = { chars: {} };
  for (let i = 0; i < History.MAX + 10; i++) History.add(data, { 1: b(i) }, i + 1);
  assert.equal(data.chars[1].length, History.MAX);
  assert.equal(data.chars[1][0].at, 1);
  assert.equal(data.chars[1].at(-1).build.level, History.MAX + 9);
});

test('first seen per character, empty and null input', () => {
  const data = { chars: {} };
  assert.equal(History.add(data, null, 1), 0);
  assert.equal(History.add(data, { 2: null }, 1), 0);
  History.add(data, { 1: b(80), 2: b(60) }, 5);
  History.add(data, { 1: b(90) }, 9);
  assert.deepEqual(History.firstSeen(data), { 1: 5, 2: 5 });
});

test('record writes to disk only when something changed and survives a restart', () => {
  const dir = tmp();
  const h = new History(dir);
  assert.equal(h.record({ 1: b(80) }, 10), 1);
  const mtime = fs.statSync(h.file).mtimeMs;
  assert.equal(h.record({ 1: b(80) }, 20), 0);
  assert.equal(fs.statSync(h.file).mtimeMs, mtime);
  assert.deepEqual(new History(dir).firstSeen(), { 1: 10 });
});

test('a broken file starts empty', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'history.json'), '{oops');
  assert.deepEqual(new History(dir).data, { chars: {} });
});
