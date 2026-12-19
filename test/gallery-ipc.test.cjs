const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerGallery } = require('../electron/gallery-ipc.cjs');

function setup() {
  const handlers = {}, opened = [], data = { gallery: {} };
  const files = new Map();
  const fs = {
    readdir: path => {
      if (!files.has(path)) throw Error('missing');
      return files.get(path);
    },
    lstat: path => ({ isFile: () => !path.endsWith('link.jpg'), size: 20, mtimeMs: 7 }),
  };
  const shell = { openPath: path => opened.push(path), showItemInFolder: path => opened.push(path) };
  const dialog = { showOpenDialog: async () => ({ filePaths: ['/picked'] }) };
  const api = { handle: (name, cb) => { handlers[name] = (...args) => cb(null, 'g', ...args); } };
  const nativeImage = { createFromPath: () => ({
    isEmpty: () => false,
    resize: ({ width }) => ({ toJPEG: () => Buffer.from('thumb-' + width) }),
  }) };
  registerGallery({ ipcMain: api, fs, shell, dialog, nativeImage, pictures: '/pictures',
    games: [{ id: 'g', features: ['gallery'] }], data: () => data, save() {}, demo: () => [{ demo: true }] });
  return { handlers, files, opened, data };
}

test('only a picked folder and previously listed regular image can be opened or tagged', async () => {
  const { handlers: h, files, opened, data } = setup();
  assert.equal((await h['gallery-list']()).files[0].demo, true);
  assert.equal(await h['set-gallery']({ folders: ['/never'] }), false);
  files.set('/picked', ['ok.png', 'link.jpg', 'readme.txt', '../bad.png']);
  await h['gallery-add-folder']();
  assert.deepEqual(data.gallery.g.folders, ['/picked']);
  const { files: list } = await h['gallery-list']();
  assert.equal(list.length, 1);
  const { id, key } = list[0];
  assert.equal(await h['gallery-thumb'](id), 'data:image/jpeg;base64,' + Buffer.from('thumb-480').toString('base64'));
  await h['gallery-open'](id);
  await h['gallery-reveal'](id);
  assert.equal(opened.length, 2);
  assert.equal(await h['set-gallery']({ tag: { key, tag: 'scenery' } }), true);
  assert.equal(await h['set-gallery']({ tag: { key: 'foreign', tag: 'scenery' } }), false);
  for (const name of ['../bad.png', 'link.jpg', 'readme.txt', 'unlisted.jpg']) {
    assert.equal(await h['gallery-open']({ ...id, name }), false);
    assert.equal(await h['gallery-thumb']({ ...id, name }), null);
  }
  assert.equal(await h['set-gallery']({ removeFolder: '/picked' }), true);
  assert.equal(await h['gallery-open'](id), false);
  // Reusing the folder index must not redirect an old tile to a different file with the same name/time.
  data.gallery.g.folders = ['/other'];
  files.set('/other', ['ok.png']);
  await h['gallery-list']();
  assert.equal(await h['gallery-open'](id), false);
  assert.equal(opened.length, 2);
  assert.equal(files.get('/picked').length, 4);
});

test('unavailable folders never mix in samples. The Atlas folder is implicit and scoped per game', async () => {
  const { handlers: h, files } = setup();
  await h['gallery-add-folder']();
  const { folders, files: empty, autoFolder } = await h['gallery-list']();
  assert.deepEqual(folders, [{ path: '/picked', found: false }]);
  assert.deepEqual(empty, []);
  files.set(autoFolder, ['atlas-g-20261217-120000-endgame.png']);
  const result = await h['gallery-list']();
  assert.equal(result.files[0].kind, 'endgame');
  assert.equal(result.files[0].auto, true);
  assert.equal(result.folders.length, 1);
});
