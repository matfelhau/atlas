const { test } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../electron/transfer.cjs');
const settings = require('../electron/settings.cjs');
const Store = require('../electron/store.cjs');
const fs = require('fs');
const os = require('os');
const path = require('path');

const NOW = Date.parse('2026-12-17T10:00:00Z');
const data = () => ({
  sessions: [{ game: 'genshin', start: 1000, end: 61000 }, { game: 'hsr', start: 5000, end: 9000 }],
  owned: { genshin: ['a', 'b'] }, wishlist: { genshin: ['c'] }, notes: { '2026-12-01': 'hi' },
  plan: {}, obtained: { genshin: { a: { date: '2026-01' } } }, pulls: { genshin: { wallet: 5 } },
  teams: {}, targets: {}, savings: {}, journal: { 'genshin:1000': { tags: ['x'] } }, events: {},
});
const builds = () => ({ furina: { id: 'furina', level: 90, cons: 1, updated: 200 }, nahida: { id: 'nahida', level: 80, cons: 2, updated: 100 } });
const exported = (extra = {}) => T.buildExport({ data: data(), builds: builds(), settings: { ...settings.DEFAULTS, density: 'compact' }, version: '0.1.3', now: NOW, ...extra });
const parsed = (f) => { const r = T.parse(JSON.stringify(f)); assert.ok(r.ok, r.error); return r.file; };

test('export carries schema, app version and date', () => {
  const f = exported();
  assert.equal(f.format, 'atlas-export');
  assert.equal(f.schema, T.SCHEMA);
  assert.equal(f.app, '0.1.3');
  assert.equal(f.exported, '2026-12-17T10:00:00.000Z');
  assert.equal(f.scope, 'all');
});

test('round trip: export then import into an empty Atlas equals the original', () => {
  const f = parsed(exported());
  const r = T.merge(f, { data: {}, builds: {}, settings: {} }, { settings: true });
  const orig = data();
  for (const k of Object.keys(orig)) assert.deepEqual(r.data[k], orig[k], k);
  assert.deepEqual(r.builds, builds());
  assert.equal(r.settings.density, 'compact');
});

test('round trip survives the real store file on disk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const s = new Store(dir);
  Object.assign(s.data, data());
  s.flush();
  const f = parsed(T.buildExport({ data: new Store(dir).data, builds: {}, settings: {}, version: '1', now: NOW }));
  assert.deepEqual(f.data.sessions, data().sessions);
});

test('applying an import validates the combined data before the next restart', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-import-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = new Store(dir);
  const valid = data().sessions[0];
  s.data.active = { hsr: { start: NOW, seen: NOW } };
  s.data.future = { keep: true };
  delete s.data.inbox;
  s.applyImport({ owned: 'bad', journal: [], sessions: [valid, null, { game: 'oops' }] });
  assert.deepEqual(s.data.owned, {});
  assert.deepEqual(s.data.journal, {});
  assert.deepEqual(s.data.sessions, [valid]);
  assert.deepEqual(s.data.inbox, Store.EMPTY.inbox);
  assert.deepEqual(s.data.active.hsr, { start: NOW, seen: NOW });
  assert.deepEqual(s.data.future, { keep: true });
  s.flush();
  assert.deepEqual(new Store(dir).data, s.data);
});

test('old exports keep omitted and rejected local sections in both import modes', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-import-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const old = require('./fixtures/data/0.1.0-first.json');
  const file = parsed({ format: T.FORMAT, schema: 1, data: { ...old, wishlist: 'bad' } });
  for (const mode of ['merge', 'replace']) {
    const s = new Store(dir);
    s.data.wishlist = { genshin: ['keep'] };
    s.data.settings = { demo: true };
    s.data.goals = { hsr: { keep: true } };
    const result = T.merge(file, { data: s.data }, { mode });
    s.applyImport(result.data);
    assert.deepEqual(s.data.sessions, old.sessions);
    assert.deepEqual(s.data.owned, old.owned);
    assert.deepEqual(s.data.wishlist, { genshin: ['keep'] });
    assert.deepEqual(s.data.goals, { hsr: { keep: true } });
    assert.deepEqual(s.data.settings, { demo: true });
  }
});

test('demo data is never exported: no demo setting, no demo builds, no invalid sessions', () => {
  const f = exported({ settings: { ...settings.DEFAULTS, demo: true, startWithWindows: true }, builds: { ...builds(), fake: { id: 'fake', demo: true, level: 1 } } });
  assert.ok(!('demo' in f.settings));
  assert.ok(!('startWithWindows' in f.settings));
  assert.ok(!('fake' in f.builds));
  const g = T.buildExport({ data: { ...data(), sessions: [{ game: 'x', start: 5, end: 1 }, null, { game: 'genshin', start: 1, end: 2 }] }, builds: {}, settings: {}, version: '1' });
  assert.equal(g.data.sessions.length, 1);
});

test('a hand-edited file cannot switch demo on or inject settings', () => {
  const f = exported();
  f.settings = { demo: true, startWithWindows: true, density: 'nope', keepRunning: false, bogus: 1 };
  assert.deepEqual(parsed(f).settings, { keepRunning: false });
});

test('characters-only export has no sessions or settings', () => {
  const f = exported({ scope: 'characters' });
  assert.equal(f.scope, 'characters');
  assert.ok(!f.data.sessions);
  assert.ok(!f.settings);
  assert.deepEqual(Object.keys(f.builds), ['furina', 'nahida']);
  assert.deepEqual(f.data.owned, { genshin: ['a', 'b'] });
  assert.throws(() => exported({ scope: 'everything' }));
});

test('old, unknown, newer and foreign files are rejected with a message', () => {
  const bad = (x) => T.parse(typeof x === 'string' ? x : JSON.stringify(x));
  for (const r of [bad('{nope'), bad('[]'), bad('null'), bad({ schema: 1 }), bad({ format: 'other', schema: 1 }), bad({ format: 'atlas-export' }), bad({ format: 'atlas-export', schema: 0 }), bad({ format: 'atlas-export', schema: '1' }), bad({ format: 'atlas-export', schema: 1.5 })]) {
    assert.equal(r.ok, false);
    assert.ok(r.error.length > 10);
  }
  assert.match(bad({ format: 'atlas-export', schema: T.SCHEMA + 1 }).error, /newer Atlas/);
});

test('partial files import what they have and ignore the rest', () => {
  const r = T.parse(JSON.stringify({ format: 'atlas-export', schema: 1, data: { sessions: [{ game: 'g', start: 1, end: 2 }, 'junk'], owned: 'oops', notes: { d: 'x' } } }));
  assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.file.data).sort(), ['notes', 'sessions']);
  assert.equal(r.file.data.sessions.length, 1);
  assert.deepEqual(r.file.builds, {});
  const m = T.merge(r.file, { data: data(), builds: builds(), settings: {} }, {});
  assert.equal(m.data.owned, undefined, 'keys not in the file are left alone');
  assert.equal(m.builds, null);
  assert.equal(m.settings, null);
});

test('prototype-polluting keys are dropped', () => {
  const r = T.parse('{"format":"atlas-export","schema":1,"data":{"notes":{"__proto__":{"x":1},"ok":"y"}},"builds":{"__proto__":{"a":1}}}');
  assert.deepEqual(Object.keys(r.file.data.notes), ['ok']);
  const m = T.merge(r.file, { data: {}, builds: {} }, {});
  assert.equal({}.x, undefined);
  assert.equal(m.data.notes.ok, 'y');
});

test('merge: sessions dedupe on game and start, nothing is lost, order by start', () => {
  const f = parsed(exported());
  f.data.sessions.push({ game: 'genshin', start: 500, end: 900 }, { game: 'hsr', start: 1000, end: 2000 });
  const mine = { ...data(), sessions: [{ game: 'genshin', start: 1000, end: 99999 }, { game: 'zzz', start: 7, end: 8 }] };
  const m = T.merge(f, { data: mine, builds: {}, settings: {} }, {});
  const s = m.data.sessions;
  assert.equal(s.length, 5);
  assert.equal(s.find((x) => x.game === 'genshin' && x.start === 1000).end, 99999, 'my copy wins a duplicate');
  assert.deepEqual(s.map((x) => x.start), [7, 500, 1000, 1000, 5000]);
  assert.equal(m.counts.sessions, 3);
});

test('merge: importing the same file twice changes nothing', () => {
  const f = parsed(exported());
  const cur = { data: data(), builds: builds(), settings: {} };
  const m = T.merge(f, cur, {});
  assert.deepEqual(m.data, cur.data);
  assert.deepEqual(m.builds, cur.builds);
  assert.equal(m.counts.sessions + m.counts.builds + m.counts.other, 0);
});

test('merge: builds keep the newest by scan time; manual entries count', () => {
  const f = parsed(exported());
  f.builds.furina = { id: 'furina', level: 70, updated: 50 }; // older than mine
  f.builds.nahida = { id: 'nahida', level: 90, updated: 300 }; // newer
  f.builds.kazuha = { id: 'kazuha', level: 1, updated: 0, manual: { level: 40, at: 900 } }; // new
  const mine = { furina: { id: 'furina', level: 90, updated: 200 }, nahida: { id: 'nahida', level: 80, updated: 100 } };
  const m = T.merge(f, { data: {}, builds: mine, settings: {} }, {});
  assert.equal(m.builds.furina.level, 90);
  assert.equal(m.builds.nahida.level, 90);
  assert.equal(m.builds.kazuha.manual.at, 900);
  const p = T.preview(f, { data: {}, builds: mine, settings: {} });
  assert.deepEqual(p.builds.map((b) => [b.id, b.status]).sort(), [['furina', 'older'], ['kazuha', 'new'], ['nahida', 'newer']]);
});

test('merge: per-character choices override the newest rule', () => {
  const f = parsed(exported());
  f.builds.furina = { id: 'furina', level: 70, updated: 50 };
  f.builds.nahida = { id: 'nahida', level: 99, updated: 999 };
  const mine = builds();
  const m = T.merge(f, { data: {}, builds: mine, settings: {} }, { choices: { furina: 'file', nahida: 'mine' } });
  assert.equal(m.builds.furina.level, 70);
  assert.equal(m.builds.nahida.level, 80);
  assert.equal(mine.furina.level, 90, 'the input is not mutated');
});

test('merge: lists are united, other data keeps mine and fills the gaps', () => {
  const f = parsed(exported());
  f.data.owned = { genshin: ['b', 'z'], hsr: ['q'] };
  f.data.notes = { '2026-12-01': 'theirs', '2026-12-02': 'new' };
  f.data.obtained = { genshin: { a: { date: '1999' }, b: { date: '2026-02' } } };
  const m = T.merge(f, { data: data(), builds: {}, settings: {} }, {});
  assert.deepEqual(m.data.owned, { genshin: ['a', 'b', 'z'], hsr: ['q'] });
  assert.equal(m.data.notes['2026-12-01'], 'hi');
  assert.equal(m.data.notes['2026-12-02'], 'new');
  assert.equal(m.data.obtained.genshin.a.date, '2026-01');
  assert.equal(m.data.obtained.genshin.b.date, '2026-02');
});

test('merge: settings only come along when asked for', () => {
  const f = parsed(exported());
  const cur = { data: {}, builds: {}, settings: { density: 'comfortable' } };
  assert.equal(T.merge(f, cur, {}).settings, null);
  assert.equal(T.merge(f, cur, { settings: true }).settings.density, 'compact');
  assert.deepEqual(T.preview(f, cur).settings.find((s) => s.key === 'density'), { key: 'density', from: 'comfortable', to: 'compact' });
});

test('replace: the file wins for what it contains and leaves the rest', () => {
  const f = parsed(exported());
  f.data.sessions = [{ game: 'genshin', start: 1, end: 2 }];
  const m = T.merge(f, { data: data(), builds: { old: { id: 'old', updated: 1 } }, settings: {} }, { mode: 'replace' });
  assert.deepEqual(m.data.sessions, [{ game: 'genshin', start: 1, end: 2 }]);
  assert.deepEqual(Object.keys(m.builds).sort(), ['furina', 'nahida']);
});

test('preview counts what a merge would add and never changes anything', () => {
  const f = parsed(exported());
  const cur = { data: { ...data(), sessions: [data().sessions[0]] }, builds: {}, settings: {} };
  const before = JSON.stringify(cur);
  const p = T.preview(f, cur, { nameOf: (id) => id.toUpperCase() });
  assert.equal(JSON.stringify(cur), before);
  assert.deepEqual(p.sessions, { inFile: 2, add: 1, duplicate: 1 });
  assert.equal(p.builds[0].name, 'FURINA');
  assert.equal(p.builds.every((b) => b.status === 'new'), true);
  assert.equal(p.lists.owned, 0);
});

test('invalid import options are rejected', () => {
  for (const o of [null, 'merge', { mode: 'x' }, { settings: 'yes' }, { choices: [] }, { choices: { a: 'both' } }, { choices: { __proto__x: 1 } }]) assert.equal(T.cleanOpts(o), null);
  assert.deepEqual(T.cleanOpts({}), { mode: 'merge', settings: false, choices: {} });
  assert.throws(() => T.merge(parsed(exported()), { data: {} }, { mode: 'x' }));
});

test('CSV: header, rows, quoting and formula guard', () => {
  const csv = T.sessionsCsv([{ game: 'hsr', start: 3600000, end: 7260000 }, { game: 'g', start: 0, end: 60000 }, { game: 'bad', start: 5, end: 1 }], (id) => (id === 'hsr' ? 'Honkai: "Star", Rail' : id === 'g' ? '=SUM(A1)' : id));
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'game,start,end,minutes');
  assert.equal(lines[1], "'=SUM(A1),1970-01-01T00:00:00.000Z,1970-01-01T00:01:00.000Z,1");
  assert.equal(lines[2], '"Honkai: ""Star"", Rail",1970-01-01T01:00:00.000Z,1970-01-01T02:01:00.000Z,61');
  assert.equal(lines.length, 4);
  assert.equal(csv.endsWith('\r\n'), true);
  assert.equal(T.csvField('a\nb'), '"a\nb"');
  assert.equal(T.csvField(null), '');
  assert.equal(T.csvField(-5), '-5');
  assert.equal(T.sessionsCsv([]), 'game,start,end,minutes\r\n');
});

test('file names include the date', () => {
  assert.equal(T.fileName(NOW), 'atlas-2026-12-17.atlas');
  assert.equal(T.fileName(NOW, 'csv'), 'atlas-2026-12-17.csv');
  assert.equal(T.fileName(NOW, 'atlas', 'characters'), 'atlas-characters-2026-12-17.atlas');
});

test('breaks are included in full exports only', () => {
  const data = { breaks: { rest: ['2026-12-18'], trips: [] } };
  const file = parsed(exported({ data }));
  assert.deepEqual(file.data.breaks, data.breaks);
  const current = { data: { breaks: { rest: ['2026-12-17'], trips: [] } } };
  assert.deepEqual(T.merge(file, current, {}).data.breaks.rest, ['2026-12-17', '2026-12-18']);
  assert.equal(exported({ data, scope: 'characters' }).data.breaks, undefined);
});

test('distinct trips sharing an id survive import and repeated import is stable', () => {
  const { applyBreaks } = require('../electron/breaks.cjs');
  const plan = (name, day) => applyBreaks({}, [], { trip: { name, from: day, to: day, game: null } }, '2026-12-18');
  const current = { data: { breaks: plan('Home', '2026-12-20') } };
  const file = parsed(exported({ data: { breaks: plan('Visit', '2026-12-27') } }));
  assert.equal(T.preview(file, current).sections.find(x => x.key === 'breaks').add, 1);
  const merged = T.merge(file, current, {});
  const trips = merged.data.breaks.trips;
  assert.deepEqual(trips.map(t => t.name), ['Home', 'Visit']);
  assert.notEqual(trips[0].id, trips[1].id);
  assert.deepEqual(T.merge(file, merged, {}).data.breaks.trips, trips);
});

const journalProject = (extra = {}) => ({ id: 'p1', name: 'Tea house', started: '2026-12-01', steps: [{ id: 's1', text: 'Walls' }], need: [], shots: [], ...extra });

test('home journal: full export carries it, character export leaves it out', () => {
  const d = { ...data(), homeJournal: { genshin: [journalProject()] } };
  const all = T.buildExport({ data: d, builds: {}, settings: settings.DEFAULTS, version: '0.1.3', now: NOW });
  assert.equal(all.data.homeJournal.genshin[0].name, 'Tea house');
  const chars = T.buildExport({ data: d, builds: {}, settings: settings.DEFAULTS, version: '0.1.3', now: NOW, scope: 'characters' });
  assert.equal(chars.data.homeJournal, undefined);
});

test('home journal: import cleans malformed projects, demo rows and bad screenshot paths', () => {
  const f = exported();
  f.data.homeJournal = {
    genshin: [
      journalProject({ steps: 'not a list', shots: [{ path: 'relative.png', day: '2026-12-01' }, { path: '/x/a.exe', day: '2026-12-01' }] }),
      journalProject({ id: 'demo-1', name: 'Demo' }),
      { id: 'bad' },
      'junk',
    ],
    hsr: 'not a list',
    __proto__: [journalProject()],
  };
  const file = parsed(f);
  assert.deepEqual(Object.keys(file.data.homeJournal), ['genshin']);
  const [p] = file.data.homeJournal.genshin;
  assert.equal(file.data.homeJournal.genshin.length, 1);
  assert.deepEqual(p.steps, []);
  assert.deepEqual(p.shots, []);
});

test('home journal: merge keeps my projects and adds games I do not have', () => {
  const f = exported();
  f.data.homeJournal = { genshin: [journalProject({ name: 'From file' })], zzz: [journalProject({ name: 'New game' })] };
  const file = parsed(f);
  const mine = { data: { ...data(), homeJournal: { genshin: [journalProject({ name: 'Mine' })] } }, builds: {}, settings: {} };
  const r = T.merge(file, mine, { mode: 'merge' });
  assert.equal(r.data.homeJournal.genshin[0].name, 'Mine');
  assert.equal(r.data.homeJournal.zzz[0].name, 'New game');
  const rep = T.merge(file, mine, { mode: 'replace' });
  assert.equal(rep.data.homeJournal.genshin[0].name, 'From file');
});

test('merge keeps every stored period, also for a hidden game, and the cap only limits rest days', () => {
  const trip = (id, game) => ({ id, name: 'T' + id, game, from: '2026-12-20', to: '2026-12-21' });
  const trips = [...Array.from({ length: 60 }, (_, i) => trip('g' + i, 'genshin')), trip('h', 'custom-gone'), trip('all', null)];
  const current = { data: { breaks: { rest: [], trips } } };
  const file = parsed(exported({ data: { breaks: { rest: ['2026-12-18'], trips: [] } } }));
  const merged = T.merge(file, current, {}).data.breaks;
  assert.deepEqual(merged.rest, ['2026-12-18']);
  assert.deepEqual(merged.trips, trips);
  assert.equal(T.preview(file, current).sections.find(x => x.key === 'breaks').add, 1);
});

test('export and import keep paused: true and the idle stretches (spec 206)', () => {
  const d = data();
  d.sessions.push({ game: 'genshin', start: 100_000, end: 400_000, paused: true, extra: 'x' });
  d.idle = { 'genshin:100000': [{ from: 110_000, to: 410_000 }] };
  const f = parsed(T.buildExport({ data: d, builds: {}, settings: settings.DEFAULTS, version: '0.1.3', now: NOW }));
  const paused = f.data.sessions.find((s) => s.start === 100_000);
  assert.deepEqual(paused, { game: 'genshin', start: 100_000, end: 400_000, paused: true });
  assert.equal('paused' in f.data.sessions[0], false);
  assert.deepEqual(f.data.idle, d.idle);
});
