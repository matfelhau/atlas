import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { capture, gallery, openGallery } from '../scripts/qa/gallery.mjs';

test('a trailing slash still finds the previous manifest, and asset changes invalidate cached views', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-state-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'gallery');
  const old = path.join(root, 'gallery-previous');
  fs.mkdirSync(old);
  fs.mkdirSync(path.join(root, 'dist'));
  fs.writeFileSync(path.join(root, 'index.html'), '<main></main>');
  const open = () => openGallery(dir + path.sep, root, 'f'.repeat(40));
  assert.deepEqual(open().old, {});
  fs.writeFileSync(path.join(old, 'images.json'), '{');
  assert.deepEqual(open().old, {});
  fs.writeFileSync(path.join(old, 'images.json'), '{"sample":1}');
  assert.equal(open().old.sample, 1);
  const before = open().shared;
  fs.writeFileSync(path.join(root, 'dist', 'style.css'), 'main { color: red }');
  assert.notEqual(open().shared, before);
});

test('gallery also covers automated merges that dispatch Preview instead of triggering push', () => {
  const yml = fs.readFileSync(new URL('../.github/workflows/screenshots.yml', import.meta.url),'utf8');
  assert.match(yml, /workflow_run:[\s\S]*workflows: \[Preview\]/);
  assert.match(yml, /github.event.workflow_run.event == 'workflow_dispatch'/);
});

test('reuse only verified views, record the source and recover from missing images', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const a = 'a'.repeat(40), b = 'b'.repeat(40);
  let width, content = 'same', changed = false;
  const shots = [];
  const page = {
    viewportSize: () => ({ width: 1280, height: 800 }),
    setViewportSize: async size => { width = size.width; },
    evaluate: async () => changed && width === 1000 ? 'changed' : content,
    screenshot: async opts => { shots.push(width); fs.writeFileSync(opts.path, 'jpeg'); }
  };
  const cache = { previous: dir, revision: a, shared: 'css1', images: {} };
  await capture(page, dir, '#/', cache);
  await capture(page, dir, '#/settings', cache);
  cache.old = cache.images;
  cache.images = {};
  cache.revision = b;
  shots.length = 0;
  const row = await capture(page, dir, '#/', cache);
  assert.deepEqual(shots, []);
  assert.ok(gallery([row], b).includes(a.slice(0, 8)));
  changed = true;
  await capture(page, dir, '#/settings', cache);
  assert.deepEqual(shots, [1000]);
  changed = false;
  fs.unlinkSync(path.join(dir, row.name + '-1280.jpg'));
  await capture(page, dir, '#/', cache);
  assert.deepEqual(shots, [1000,1280]);
  cache.shared = 'css2';
  await capture(page, dir, '#/', cache);
  assert.equal(shots.length, 5);
  content = null;
  await capture(page, dir, '#/', cache);
  assert.equal(shots.length, 8);
});

test('one route, three sizes, stable filenames and original viewport restored even on failure', async () => {
  const widths = [], files = [];
  const page = {
    viewportSize: () => ({ width: 1280, height: 800 }),
    setViewportSize: async ({width}) => widths.push(width),
    evaluate: async () => {},
    screenshot: async opts => { files.push(opts.path); assert.equal(opts.animations, 'disabled'); }
  };
  const row = await capture(page, 'dir', '#/game/hsr/characters');
  assert.deepEqual(widths, [1000, 1280, 1600, 1280]);
  assert.equal(files.length, 3);
  for (const w of [1000,1280,1600]) assert.ok(files.some(p => p.endsWith(row.name + '-' + w + '.jpg')));
  page.screenshot = async () => { throw Error('lost page'); };
  await assert.rejects(capture(page, 'dir', '#/'), /lost page/);
  assert.equal(widths.at(-1), 1280);
});

test('index is offline, escaped and tied to the source revision', () => {
  const html = gallery([{name:'home',hash:'#/<script>'}], 'a'.repeat(40));
  assert.ok(html.includes('a'.repeat(40)));
  assert.ok(!html.includes('<script>'));
  assert.equal(html.match(/<img /g).length, 3);
  assert.ok(html.includes('home-1600.jpg'));
  assert.throws(() => gallery([], 'abc'));
  assert.throws(() => gallery([{name:'home'},{name:'home'}], 'a'.repeat(40)));
});

test('only main publishes a bounded gallery without secrets or release permissions', () => {
  const yml = fs.readFileSync(new URL('../.github/workflows/screenshots.yml', import.meta.url),'utf8');
  for (const key of ['branches: [main]', "github.ref == 'refs/heads/main'", 'workflow_dispatch:', 'contents: read', 'retention-days: 14', 'if-no-files-found: error', '--gallery qa/gallery']) assert.ok(yml.includes(key), key);
  assert.doesNotMatch(yml,/secrets\.|pull_request|: write/);
});
