import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupByDay, filterFiles, captionOf, pullHint } from '../src/gallery.js';

const midnight = new Date(2026, 11, 16).getTime();
const files = [-2, -1, 0, 1, 2].map((offset, key) => ({ at: midnight + offset, key: String(key) }));
const session = { game: 'a', start: midnight - 1, end: midnight + 1 };

test('local days split a session at midnight and include both exact edges', () => {
  const groups = groupByDay(files, [session, { ...session, game: 'b', end: midnight + 2 }], 'a');
  assert.deepEqual(groups.map(g => g.day), [midnight, new Date(2026, 11, 15).getTime()]);
  assert.deepEqual(groups.map(g => g.loose), [[files[4]], [files[0]]]);
  assert.deepEqual(groups.map(g => g.sessions[0].files), [[files[3], files[2]], [files[1]]]);
  assert.deepEqual(groupByDay([], [], 'a'), []);
  assert.deepEqual(groupByDay([files[2]], [{ ...session, demo: true }], 'a')[0].loose, [files[2]]);
});

test('tabs distinguish automatic highlights, tagged files and untagged files', () => {
  const list = [{ ...files[0], auto: true, kind: 'pull' }, ...files.slice(1)];
  const tags = { 1: { tag: 'endgame' }, 2: { tag: 'scenery' }, 3: { tag: 'pull' } };
  for (const [tab, keys] of Object.entries({ all: '01234', highlights: '0', pulls: '03', endgame: '1', untagged: '4' }))
    assert.equal(filterFiles(list, tags, tab).map(f => f.key).join(''), keys);
});

test('captions use explicit tags, otherwise kind or local time. The log only gives a hint', () => {
  const file = files[2];
  assert.equal(captionOf(file, { tag: 'character', char: 'f' }, [{ id: 'f', name: 'Furina' }]), 'Furina');
  for (const [tag, text] of [['pull', '5★ pull'], ['scenery', 'Scenery'], ['endgame', 'Endgame result']])
    assert.equal(captionOf(file, { tag }), text);
  assert.equal(captionOf({ ...file, kind: 'pull' }), '5★ pull');
  assert.equal(captionOf(file), '00:00');
  const entry = { name: 'Furina', date: '2026-12-16' };
  assert.equal(pullHint(file, [entry]), entry);
  assert.equal(pullHint(files[0], [entry]), null);
  assert.equal(pullHint(file, []), null);
});
