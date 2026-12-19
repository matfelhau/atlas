const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../electron/gallery.cjs');

test('only absolute folders, five unique paths and newest valid tags and captures survive', () => {
  const tags = {}, shots = {};
  for (let i = 0; i < 5002; i++) {
    tags['t' + i] = { tag: 'pull' };
    shots['shot' + i] = i;
  }
  const folders = [null, '', 'relative', '/bad/../place', 'C:\\shots', 'C:\\shots', '/1', '/2', '/3', '/4', '/5'];
  const clean = G.cleanGallery({ folders, tags: { ...tags, bad: { tag: 'other' } }, shots });
  assert.deepEqual(clean.folders, ['C:\\shots', '/1', '/2', '/3', '/4']);
  assert.equal(Object.keys(clean.tags).length, 5000);
  assert.equal(Object.keys(clean.shots).length, 500);
  assert.ok(!clean.tags.t1 && clean.tags.t2 && !clean.shots.shot4501 && clean.shots.shot4502);
  assert.deepEqual(G.cleanGallery(null), { folders: [], tags: {}, shots: {} });
});

test('only the chosen folder can be removed, no folder injection, tags are per file and game', () => {
  const key = G.fileKey('/game', 'a.png', 123);
  assert.notEqual(key, G.fileKey('/game', 'a.png', 124));
  assert.notEqual(key, G.fileKey('/other', 'a.png', 123));
  const all = { a: { folders: ['/game'] }, b: {} };
  const set = (value, table = all) => G.setGallery(table, ['a'], 'a', value);
  assert.equal(G.setGallery(all, ['a'], 'b', { removeFolder: '/game' }), null);
  assert.equal(set({ folders: ['/no'] }), null);
  assert.equal(set({ removeFolder: '/other' }), null);
  assert.equal(set({ tag: { key, tag: 'character' } }), null);
  assert.equal(set({ tag: { key, tag: 'invalid' } }), null);
  const changed = set({ tag: { key, tag: 'character', char: 'furina' } });
  assert.deepEqual(changed.a.tags[key], { tag: 'character', char: 'furina' });
  assert.deepEqual(set({ tag: { key, tag: null } }, changed).a.tags, {});
  assert.deepEqual(set({ removeFolder: '/game' }).a.folders, []);
  assert.deepEqual(all.a.folders, ['/game']);
  assert.equal(changed.b, all.b);
});

test('only simple image names, known shot patterns and exact capture limits', () => {
  for (const name of ['a.PNG', 'a.jpg', 'b.jpeg', 'b.webp']) assert.ok(G.isImage(name));
  assert.equal(G.isImage('a.gif'), false);
  for (const name of ['', 'a/b.png', 'a\\b.png', '..', 'foo..bar.png', 'a:b.jpg', 'CON.png', 'x\0.png']) assert.equal(G.safeName(name), false);
  const time = new Date(2026, 0, 2, 3, 4, 5).getTime();
  for (const kind of ['pull', 'endgame']) {
    const name = G.shotName('my-game', kind, time);
    assert.equal(name, 'atlas-my-game-20260102-030405-' + kind + '.png');
    assert.equal(G.kindOf(name), kind);
  }
  assert.equal(G.kindOf('my-pull.png'), null);
  const input = { on: true, running: true, key: 'k', done: {}, now: time, lastAt: time - 30000, today: 19 };
  assert.ok(G.shouldCapture(input));
  for (const bad of [{ on: false }, { running: false }, { done: { k: 1 } }, { lastAt: time - 29999 }, { today: 20 }])
    assert.equal(G.shouldCapture({ ...input, ...bad }), false);
  assert.equal(G.SETTINGS.defaults.autoShots, false);
  assert.equal(G.SETTINGS.valid.autoShots('on'), false);
});

test('folder listing is read only, shallow, newest first, limited and tolerates vanished files', async () => {
  const fs = {
    readdir: () => ['old.jpg', 'new.png', 'text.txt', 'folder.png', 'link.png', 'gone.png'],
    lstat: path => {
      if (path.endsWith('gone.png')) throw Error('missing');
      return { isFile: () => !/folder|link/.test(path), mtimeMs: path.endsWith('new.png') ? 2 : 1, size: 11 };
    },
  };
  assert.deepEqual((await G.listFolder(fs, '/game')).files.map(f => f.name), ['new.png', 'old.jpg']);
  assert.equal((await G.listFolder(fs, '/game', 1)).files.length, 1);
  assert.deepEqual(await G.listFolder({ readdir() { throw Error('missing'); } }, '/gone'), { found: false, files: [] });
});

test('realistic asynchronous file access does not require sync calls on the main thread', async () => {
  const fs = {
    readdir: async () => ['a.jpg', 'b.webp', 'text.txt'],
    lstat: async path => ({ isFile: () => true, size: 12, mtimeMs: path.endsWith('webp') ? 20 : 10 }),
  };
  assert.deepEqual((await G.listFolder(fs, '/shots')).files.map(f => f.name), ['b.webp', 'a.jpg']);
});
