import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Scanner from '../electron/scanner.cjs';
import genshin from '../electron/scan/genshin.cjs';
import games from '../electron/games/index.cjs';
const game = games.find((g) => g.id === 'genshin');
import { staleChars } from '../src/scanFeed.js';
import { rosterStatus } from '../src/scanRoster.js';

const char = { id: 'mualani', name: 'Mualani', enka: 10000102 };
const read = { char: char.id, enka: char.enka, patch: { level: 80 } };
const data = { characters: [char] };

function make(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-last-read-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return new Scanner(dir, { layout: genshin, game, data });
}

test('a repeated successful scan refreshes both stale indicators even after restart', (t) => {
  const s = make(t);
  const now = new Date(2026, 11, 18, 12).getTime();
  const old = now - 16 * 86400000;
  const stale = scans => {
    const chars = genshin.mergeBuilds({}, scans);
    const feed = staleChars([char.id], chars, { characters: { [char.id]: char } }, now);
    const [row] = rosterStatus([char], [char.id], { chars }, { now });
    return [feed.length, row.stale, row.scanned];
  };
  s.apply(read, old);
  delete s.chars[char.id].lastRead; // legacy scans.json
  assert.deepEqual(stale(s.chars), [1, true, old]);
  s.apply({ char: char.id, error: 'Unreadable' }, now);
  assert.deepEqual(stale(s.chars), [1, true, old]);
  s.apply(read, now);
  const persisted = Scanner.read(s.file);
  assert.equal(persisted[char.id].updated, old);
  assert.deepEqual(stale(persisted), [0, false, now]);
});

test('same-day repeats refresh memory without writes, new days and changed values persist', (t) => {
  const s = make(t);
  const save = t.mock.method(s, 'save');
  const midnight = new Date(2026, 11, 18).getTime();
  s.apply(read, midnight - 10000);
  for (const delta of [-7500, -5000, -2500]) s.apply(read, midnight + delta);
  assert.equal(save.mock.callCount(), 1);
  assert.equal(s.chars[char.id].lastRead, midnight - 2500);
  s.apply(read, midnight);
  assert.equal(save.mock.callCount(), 2);
  assert.equal(Scanner.read(s.file)[char.id].lastRead, midnight);
  const changed = midnight + 2500;
  s.apply({ ...read, patch: { level: 81 } }, changed);
  assert.equal(save.mock.callCount(), 3);
  const saved = Scanner.read(s.file)[char.id];
  assert.deepEqual([saved.level, saved.updated, saved.lastRead], [81, changed, changed]);
});
