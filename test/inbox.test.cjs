const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const I = require('../electron/inbox.cjs');
const Store = require('../electron/store.cjs');

const ev = (key, type = 'session') => ({ key, type, game: 'genshin', title: `t ${key}`, body: 'b' });

test('read tolerates junk and drops bad entries', () => {
  assert.deepEqual(I.read(undefined), { items: [], read: [] });
  assert.deepEqual(I.read('x'), { items: [], read: [] });
  const r = I.read({ items: [{ key: 'a', type: 'reset', at: 5, status: 'sent' }, { key: 'a', type: 'reset', at: 6, status: 'sent' }, { key: 'b', type: 'nope', at: 1, status: 'sent' }, { key: 'c', type: 'reset', at: NaN, status: 'sent' }, null], read: ['a', 'gone', 3] });
  assert.deepEqual(r.items.map((i) => i.key), ['a']);
  assert.deepEqual(r.read, ['a']);
});

test('record adds sent and held items, newest first, capped at 20', () => {
  let box = I.record(undefined, [ev('a')], 'sent', 100);
  box = I.record(box, [ev('b', 'reset')], 'held', 200);
  assert.deepEqual(box.items.map((i) => [i.key, i.status]), [['b', 'held'], ['a', 'sent']]);
  const many = Array.from({ length: 30 }, (_, n) => ev(`k${n}`));
  const big = I.record(undefined, many.map((e, n) => e), 'sent', 1);
  assert.equal(big.items.length, I.MAX_ITEMS);
});

test('record is idempotent and upgrades held to sent', () => {
  const held = I.record(undefined, [ev('a')], 'held', 100);
  assert.equal(I.record(held, [ev('a')], 'held', 200), held);
  const sent = I.record(held, [ev('a')], 'sent', 300);
  assert.deepEqual(sent.items.map((i) => [i.status, i.at]), [['sent', 300]]);
  assert.equal(I.record(sent, [ev('a')], 'held', 400), sent);
});

test('record ignores bad input', () => {
  assert.equal(I.record(undefined, [ev('a')], 'weird', 1), undefined);
  assert.equal(I.record(undefined, [ev('a')], 'sent', NaN), undefined);
  assert.equal(I.record(undefined, 'x', 'sent', 1), undefined);
  assert.deepEqual(I.record(undefined, [null, { key: '', type: 'session' }, { key: 'x', type: 'bad' }], 'sent', 1), undefined);
});

test('applyRead marks all, some, ignores unknown keys, rejects bad input', () => {
  const box = I.record(undefined, [ev('a'), ev('b')], 'sent', 1);
  assert.deepEqual(I.applyRead(box, 'all').read.sort(), ['a', 'b']);
  assert.deepEqual(I.applyRead(box, ['a', 'zzz']).read, ['a']);
  assert.deepEqual(I.applyRead(I.applyRead(box, ['a']), ['a', 'b']).read.sort(), ['a', 'b']);
  assert.equal(I.applyRead(box, 5), null);
  assert.equal(I.applyRead(box, ['a', 3]), null);
  assert.equal(I.applyRead(box, null), null);
  assert.deepEqual(I.applyRead(undefined, 'all'), { items: [], read: [] });
  assert.deepEqual(box.read, []); // uendret
});

test('read keys are dropped when their item falls out of the inbox', () => {
  const r = I.read({ items: [{ key: 'a', type: 'reset', at: 1, status: 'sent' }], read: ['a', 'old'] });
  assert.deepEqual(r.read, ['a']);
});

test('store has an empty inbox, also for old data files, and it round-trips', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  assert.deepEqual(new Store(dir).data.inbox, { items: [], read: [] });
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const s = new Store(dir);
  assert.deepEqual(s.data.inbox, { items: [], read: [] });
  s.data.inbox = I.applyRead(I.record(s.data.inbox, [ev('a')], 'sent', 5), 'all');
  s.flush();
  assert.deepEqual(new Store(dir).data.inbox, s.data.inbox);
});

test('inbox accepts the events and stamina types and still drops unknown ones', () => {
  const Inbox = require('../electron/inbox.cjs');
  const box = Inbox.record(undefined, [{ key: 'a', type: 'events', game: 'g', title: 't', body: 'b' }, { key: 'b', type: 'stamina', game: 'g', title: 't', body: 'b' }, { key: 'c', type: 'nope', title: 't', body: 'b' }], 'sent', 1000);
  assert.deepEqual(Inbox.read(box).items.map((i) => i.key).sort(), ['a', 'b']);
});

test('href is kept only when it points inside the app', () => {
  const box = I.record(undefined, [{ ...ev('a', 'scan'), href: '#/game/genshin/scanner/activity' }, { ...ev('b', 'scan'), href: 'https://example.com' }, { ...ev('c', 'scan'), href: 5 }, ev('d', 'scan')], 'sent', 1);
  const by = Object.fromEntries(box.items.map((i) => [i.key, i]));
  assert.equal(by.a.href, '#/game/genshin/scanner/activity');
  for (const k of ['b', 'c', 'd']) assert.equal('href' in by[k], false, k);
  assert.equal(I.read(box).items.find((i) => i.key === 'a').href, '#/game/genshin/scanner/activity');
  const old = I.read({ items: [{ key: 'x', type: 'reset', at: 1, status: 'sent' }], read: [] });
  assert.equal('href' in old.items[0], false, 'old inboxes without href load unchanged');
  assert.equal(I.read({ items: [{ key: 'x', type: 'scan', at: 1, status: 'sent', href: '#/' + 'a'.repeat(300) }] }).items[0].href.length, 200);
});
