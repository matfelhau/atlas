// Home journal (idé 72): rensing, grenser og lagring i electron/homejournal.cjs, og migrering av gamle filer.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = require('../electron/homejournal.cjs');
const Store = require('../electron/store.cjs');
const { EMPTY, migrate } = require('../electron/migrate.cjs');
const demo = require('../electron/demo.cjs');
const games = require('../electron/games/index.cjs');

const shot = (n = 1, day = '2026-12-06') => ({ path: `C:\\Pics\\home-${n}.png`, day });
const proj = (o = {}) => ({ id: 'p-1', name: 'Living room', started: '2026-12-06', finished: null, steps: [], need: [], shots: [], ...o });
const G = [{ id: 'petit-planet', features: ['homes'] }, { id: 'genshin', features: ['journal'] }];

test('validShotPath: absolute paths with an image extension only', () => {
  for (const ok of ['C:\\Pics\\a.png', 'C:/Pics/a.JPG', '/home/me/a.jpeg', '\\\\nas\\share\\a.webp', 'D:\\a b\\c.webp']) assert.equal(H.validShotPath(ok), true, ok);
  for (const bad of ['a.png', 'pics/a.png', './a.png', 'C:\\Pics\\a.gif', 'C:\\Pics\\a', 'C:\\Pics\\a.png.exe', '/x/../etc/a.png', 'C:\\a\\..\\b.png', '', null, 5, {}, '/a\u0000.png', `C:\\${'x'.repeat(500)}.png`]) assert.equal(H.validShotPath(bad), false, String(bad));
  assert.equal(H.validShotPath(`C:\\${'x'.repeat(492)}.png`), true, 'exactly 500 characters');
  assert.deepEqual(H.SHOT_EXT, ['png', 'jpg', 'jpeg', 'webp']);
});

test('cleanProject trims, cuts and drops bad parts', () => {
  const c = H.cleanProject(proj({ name: `  ${'x'.repeat(70)}  `, steps: [{ id: 's-1', label: '  Paint  walls ', done: '2026-12-07' }, { id: '', label: 'no id', done: null }, { id: 's-2', label: '   ', done: null }, { id: 's-3', label: 'Bad day', done: '2026-02-30' }, { id: 's-1', label: 'dup', done: null }, { id: 's-4', label: 'y'.repeat(100), done: null }] }));
  assert.equal(c.name.length, 60);
  assert.deepEqual(c.steps.map((s) => [s.id, s.label.length]), [['s-1', 11], ['s-4', 80]]);
  assert.equal(c.steps[0].label, 'Paint walls');
});

test('cleanProject needs a valid id, name and start day', () => {
  for (const bad of [null, [], 'x', proj({ id: '' }), proj({ id: 'x'.repeat(41) }), proj({ name: '  ' }), proj({ started: '2026-13-01' }), proj({ started: undefined }), proj({ id: 5 })]) assert.equal(H.cleanProject(bad), null);
  assert.equal(H.cleanProject(proj({ id: 'x'.repeat(40) })).id.length, 40);
});

test('cleanProject drops bad items: count 0, 1000, fractions, text and empty names', () => {
  const need = [{ name: 'Lamp', count: 2 }, { name: 'Zero', count: 0 }, { name: 'Big', count: 1000 }, { name: 'Half', count: 1.5 }, { name: 'Text', count: '2' }, { name: ' ', count: 1 }, { name: 'Max', count: 999 }, { name: 'Min', count: 1 }, null, { name: 'n'.repeat(60), count: 1 }];
  const c = H.cleanProject(proj({ need }));
  assert.deepEqual(c.need.map((n) => [n.name, n.count]), [['Lamp', 2], ['Max', 999], ['Min', 1], ['n'.repeat(40), 1]]);
});

test('cleanProject drops bad shots: relative path, wrong extension, too long, bad day, extra keys', () => {
  const shots = [shot(1), { path: 'rel.png', day: '2026-12-06' }, { path: 'C:\\a.gif', day: '2026-12-06' }, { path: `C:\\${'x'.repeat(600)}.png`, day: '2026-12-06' }, shot(2, '2026-02-30'), { path: 'C:\\Pics\\home-3.png' }, { ...shot(4), data: 'AAAA' }];
  const c = H.cleanProject(proj({ shots }));
  assert.deepEqual(c.shots, [shot(1), shot(4)]);
  assert.equal('data' in c.shots[1], false, 'only path and day are kept, never image data');
});

test('cleanProject enforces every limit', () => {
  const steps = Array.from({ length: 25 }, (_, i) => ({ id: `s-${i}`, label: `Step ${i}`, done: null }));
  const need = Array.from({ length: 25 }, (_, i) => ({ name: `Item ${i}`, count: 1 }));
  const shots = Array.from({ length: 15 }, (_, i) => shot(i));
  const c = H.cleanProject(proj({ steps, need, shots }));
  assert.equal(c.steps.length, 20);
  assert.equal(c.need.length, 20);
  assert.equal(c.shots.length, 12);
  const many = Array.from({ length: 35 }, (_, i) => proj({ id: `p-${i}`, name: `P${i}` }));
  assert.equal(H.cleanProjects(many).length, 30);
});

test('cleanProject recomputes finished from the steps', () => {
  const done = (d) => ({ id: `s-${d}`, label: `Step ${d}`, done: d });
  assert.equal(H.cleanProject(proj({ finished: '2026-01-01', steps: [] })).finished, null, 'no steps, never finished');
  assert.equal(H.cleanProject(proj({ finished: '2026-01-01', steps: [done('2026-12-07'), { id: 's-x', label: 'Open', done: null }] })).finished, null);
  assert.equal(H.cleanProject(proj({ finished: null, steps: [done('2026-12-07'), done('2026-12-09')] })).finished, '2026-12-09', 'the day the last step was ticked');
  assert.equal(H.cleanProject(proj({ finished: 'garbage', steps: [done('2026-12-09'), done('2026-12-07')] })).finished, '2026-12-09');
});

test('cleanProjects drops bad entries and duplicate ids, and a non-array gives an empty list', () => {
  assert.deepEqual(H.cleanProjects(null), []);
  assert.deepEqual(H.cleanProjects('x'), []);
  assert.deepEqual(H.cleanProjects([proj(), proj({ name: 'Copy' }), null, proj({ id: 'p-2', name: '' }), proj({ id: 'p-3', name: 'Garden' })]).map((p) => p.id), ['p-1', 'p-3']);
});

test('applyHomeJournal: unknown game, game without homes and non-array give null', () => {
  assert.equal(H.applyHomeJournal({}, G, 'nope', []), null);
  assert.equal(H.applyHomeJournal({}, G, 'genshin', []), null);
  assert.equal(H.applyHomeJournal({}, G, 'petit-planet', null), null);
  assert.equal(H.applyHomeJournal({}, G, 'petit-planet', {}), null);
  assert.equal(H.applyHomeJournal({}, null, 'petit-planet', []), null);
  assert.equal(H.applyHomeJournal({}, [null, { id: 'petit-planet' }], 'petit-planet', []), null);
});

test('applyHomeJournal keeps other games and replaces the list', () => {
  const all = { other: [proj({ id: 'o-1' })], 'petit-planet': [proj({ id: 'old' })] };
  const next = H.applyHomeJournal(all, G, 'petit-planet', [proj(), { bad: true }]);
  assert.deepEqual(next.other, all.other);
  assert.deepEqual(next['petit-planet'].map((p) => p.id), ['p-1']);
  assert.equal(all['petit-planet'][0].id, 'old', 'input is not changed');
  assert.deepEqual(H.applyHomeJournal(undefined, G, 'petit-planet', [])['petit-planet'], []);
  assert.deepEqual(H.applyHomeJournal([], G, 'petit-planet', [proj()])['petit-planet'].length, 1);
});

test('Petit Planet has the homes feature and the Decorating tag; other games do not have homes', () => {
  const pp = games.find((g) => g.id === 'petit-planet');
  assert.ok(pp.features.includes('homes'));
  assert.ok(pp.tags.includes('Decorating'));
  assert.ok(pp.tags.includes('Story'), 'the generic tags stay');
  for (const g of games.filter((x) => x.id !== 'petit-planet')) assert.equal(g.features.includes('homes'), false, g.id);
  assert.ok(H.applyHomeJournal({}, games, 'petit-planet', []));
  assert.equal(H.applyHomeJournal({}, games, 'genshin', []), null);
});

test('readShot reads only paths stored in a project of that game', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-hj-'));
  const f = path.join(dir, 'a.png');
  const other = path.join(dir, 'secret.png');
  fs.writeFileSync(f, Buffer.from([1, 2, 3]));
  fs.writeFileSync(other, Buffer.from([9]));
  const all = { 'petit-planet': [proj({ shots: [{ path: f, day: '2026-12-06' }] })], other: [proj({ shots: [{ path: other, day: '2026-12-06' }] })] };
  assert.equal(H.readShot(all, 'petit-planet', f), `data:image/png;base64,${Buffer.from([1, 2, 3]).toString('base64')}`);
  assert.equal(H.readShot(all, 'petit-planet', other), null, 'stored in another game');
  assert.equal(H.readShot(all, 'petit-planet', path.join(dir, 'b.png')), null, 'not stored');
  assert.equal(H.readShot(all, 'nope', f), null);
  assert.equal(H.readShot({}, 'petit-planet', f), null);
  assert.equal(H.readShot(undefined, 'petit-planet', f), null);
  assert.equal(H.readShot(all, 'petit-planet', 5), null);
  const txt = path.join(dir, 'notes.txt');
  fs.writeFileSync(txt, 'x');
  assert.equal(H.readShot({ 'petit-planet': [proj({ shots: [{ path: txt, day: '2026-12-06' }] })] }, 'petit-planet', txt), null, 'wrong extension is never read even if stored');
});

test('readShot: missing file, directory and files over 15 MB give null', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-hj-'));
  const missing = path.join(dir, 'gone.png');
  const folder = path.join(dir, 'folder.png');
  const big = path.join(dir, 'big.jpg');
  const edge = path.join(dir, 'edge.webp');
  fs.mkdirSync(folder);
  fs.writeFileSync(big, Buffer.alloc(H.MAX_SHOT_BYTES + 1));
  fs.writeFileSync(edge, Buffer.alloc(H.MAX_SHOT_BYTES));
  const all = { 'petit-planet': [proj({ shots: [missing, folder, big, edge].map((p) => ({ path: p, day: '2026-12-06' })) })] };
  assert.equal(H.readShot(all, 'petit-planet', missing), null);
  assert.equal(H.readShot(all, 'petit-planet', folder), null);
  assert.equal(H.readShot(all, 'petit-planet', big), null);
  assert.match(H.readShot(all, 'petit-planet', edge), /^data:image\/webp;base64,/);
});

test('dayOf gives the local calendar day', () => {
  const d = new Date(2026, 11, 5, 23, 59);
  assert.equal(H.dayOf(+d), '2026-12-05');
  assert.equal(H.dayOf(+new Date(2026, 0, 1, 0, 0)), '2026-01-01');
});

test('demo projects have demo ids, no screenshots, and pass the cleaner unchanged', () => {
  const list = demo.homeJournal(Date.UTC(2026, 11, 18, 12));
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((p) => p.id), ['demo-1', 'demo-2', 'demo-3']);
  assert.ok(list.every((p) => p.shots.length === 0));
  assert.deepEqual(H.cleanProjects(list), list, 'valid, so the page can show them');
  const [active, fresh, done] = list;
  assert.deepEqual([active.steps.filter((s) => s.done).length, active.steps.length, active.need.length], [3, 5, 4]);
  assert.equal(fresh.steps.some((s) => s.done), false);
  assert.ok(done.finished);
});

test('stripDemoHomeJournal removes demo projects only', () => {
  const list = [...demo.homeJournal(), proj()];
  assert.deepEqual(demo.stripDemoHomeJournal(list).map((p) => p.id), ['p-1']);
  assert.equal(demo.stripDemoHomeJournal('x'), 'x');
  assert.deepEqual(demo.stripDemoHomeJournal([null, proj()]).length, 2);
});

test('withDemoData adds demo projects only with demo on and no stored projects for petit-planet', () => {
  assert.equal(demo.withDemoData({}, false).homeJournal, undefined);
  assert.equal(demo.withDemoData({}, true).homeJournal['petit-planet'].length, 3);
  assert.equal(demo.withDemoData({ homeJournal: { 'petit-planet': [proj()] } }, true).homeJournal, undefined, 'never mixed with real projects');
  const other = demo.withDemoData({ homeJournal: { x: [proj()] } }, true).homeJournal;
  assert.equal(other.x.length, 1);
  assert.equal(other['petit-planet'].length, 3);
});

test('migration: old data gets an empty homeJournal, a wrong type falls back, and the new fixture loads', () => {
  assert.deepEqual(EMPTY.homeJournal, {});
  assert.deepEqual(migrate({ sessions: [] }).homeJournal, {});
  assert.deepEqual(migrate({ homeJournal: [] }).homeJournal, {});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-hj-'));
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'data', '0.1.41-home-journal.json'), path.join(dir, 'atlas-data.json'));
  const d = new Store(dir).data;
  assert.equal(d.homeJournal['petit-planet'].length, 2);
  assert.deepEqual(H.cleanProjects(d.homeJournal['petit-planet']), d.homeJournal['petit-planet'], 'the fixture is valid');
  assert.equal(d.homeJournal['petit-planet'][1].finished, '2026-12-12');
});

test('export and import carry homeJournal', () => {
  const T = require('../electron/transfer.cjs');
  const data = { sessions: [], homeJournal: { 'petit-planet': [proj()] } };
  const out = T.buildExport({ data, builds: {}, settings: {}, version: '0.1.29', now: 0 });
  assert.deepEqual(out.data.homeJournal, data.homeJournal);
  const back = T.parse(JSON.stringify(out));
  assert.ok(back.ok);
  assert.deepEqual(back.file.data.homeJournal, data.homeJournal);
});
