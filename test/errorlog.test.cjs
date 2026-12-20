const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../electron/errorlog.cjs');

test('entry: errors, strings and junk', () => {
  const e = E.entry('main', new TypeError('boom'), { where: 'tracker', version: '1.2.3' }, 1000);
  assert.equal(e.message, 'boom');
  assert.match(e.stack, /TypeError: boom/);
  assert.deepEqual({ ...e, stack: '' }, { t: 1000, kind: 'main', message: 'boom', stack: '', where: 'tracker', version: '1.2.3', count: 1 });
  assert.equal(E.entry('renderer', 'plain text', {}, 1).message, 'plain text');
  assert.equal(E.entry('promise', { reason: 'r' }, {}, 1).message, 'r');
  assert.equal(E.entry('main', '', {}, 1), null);
  assert.equal(E.entry('main', null, {}, 1), null);
  assert.equal(E.entry('nope', 'x', {}, 1), null);
  assert.equal(E.entry('main', 'x'.repeat(5000), {}, 1).message.length, 500);
});

test('add: merges repeats within a minute, keeps the newest MAX', () => {
  let l = [];
  l = E.add(l, E.entry('render', 'x', { where: '#/a' }, 0));
  l = E.add(l, E.entry('render', 'x', { where: '#/a' }, 30_000));
  l = E.add(l, E.entry('render', 'x', { where: '#/b' }, 31_000));
  assert.equal(l.length, 2);
  assert.equal(l[0].count, 2);
  l = E.add(l, E.entry('render', 'x', { where: '#/a' }, 30_000 + E.MERGE_MS + 1));
  assert.equal(l.length, 3);
  for (let i = 0; i < E.MAX + 10; i++) l = E.add(l, E.entry('main', `m${i}`, {}, 1e9 + i * 1e6));
  assert.equal(l.length, E.MAX);
  assert.equal(l.at(-1).message, `m${E.MAX + 9}`);
  assert.deepEqual(E.add('bad', null), []);
  assert.deepEqual(E.add([null, { t: 'x' }, { t: 1, kind: 'main', message: 'ok' }], null).length, 1);
});

test('summary and report', () => {
  let l = E.add([], E.entry('crash', 'gone', { where: 'renderer' }, 10));
  l = E.add(l, E.entry('main', 'a', {}, 20));
  l = E.add(l, E.entry('main', 'a', {}, 25));
  assert.deepEqual(E.summary(l), { entries: 2, total: 3, crashes: 1, latest: l[1] });
  assert.equal(E.summary(l, 21).entries, 1);
  assert.deepEqual(E.summary(null), { entries: 0, total: 0, crashes: 0, latest: null });
  assert.match(E.report(l), /crash \[renderer\] gone/);
  assert.match(E.report(l), /main x2 a/);
  assert.equal(E.report(undefined), '');
});

test('ErrorLog: persists, survives a corrupt file, clears', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-err-'));
  fs.writeFileSync(path.join(dir, 'errors.json'), '{not json');
  const log = new E.ErrorLog(dir, '0.1.0');
  assert.deepEqual(log.list, []);
  assert.equal(log.log('main', new Error('saved')), true);
  assert.equal(log.log('main', ''), false);
  const again = new E.ErrorLog(dir);
  assert.equal(again.list[0].message, 'saved');
  assert.equal(again.list[0].version, '0.1.0');
  again.clear();
  assert.equal(fs.existsSync(path.join(dir, 'errors.json')), false);
  assert.deepEqual(new E.ErrorLog(dir).list, []);
});

test('newSince counts entries newer than the seen time', () => {
  assert.equal(E.newSince([], 100), 0);
  assert.equal(E.newSince([{ t: 50 }, { t: 100 }, { t: 101 }], 100), 1);
  assert.equal(E.newSince([{ t: 50, last: 200 }], 100), 1);
  assert.equal(E.newSince([{ t: 50 }, { t: 60 }], 0), 2);
  assert.equal(E.newSince(null, 0), 0);
  assert.equal(E.newSince(undefined), 0);
});

test('renderer errors via the IPC path trigger the footer push; main path too', () => {
  let pushes = 0;
  const fake = { log: () => true };
  assert.equal(E.logRendererError(fake, () => pushes++, 'render', 'boom', 'stack', '#/a'), true);
  assert.equal(pushes, 1);
  assert.equal(E.logRendererError(fake, () => pushes++, 'main', 'nope', '', ''), false); // not a renderer kind
  assert.equal(pushes, 1);
  assert.equal(E.logRendererError({ log: () => false }, () => pushes++, 'render', 'x', '', ''), false); // not stored
  assert.equal(E.logRendererError(null, () => pushes++, 'render', 'x', '', ''), false);
  assert.equal(pushes, 1);
  assert.equal(E.logAndNotify(fake, () => pushes++, 'main', new Error('e')), true);
  assert.equal(pushes, 2);
});

test('main.cjs routes both the logger and the log-error handler through the shared helper', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8');
  assert.match(src, /ErrorLog\.logAndNotify\(errors, pushSoon/);
  assert.match(src, /ipcMain\.handle\('log-error'[^\n]*ErrorLog\.logRendererError\(errors, pushSoon/);
});
