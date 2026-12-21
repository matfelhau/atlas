// Datamigrering: gamle datafiler (test/fixtures/data) skal alltid kunne lastes av dagens versjon.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Store = require('../electron/store.cjs');
const { EMPTY, VERSION, migrate, validSession } = require('../electron/migrate.cjs');
const settings = require('../electron/settings.cjs');
const Checklist = require('../electron/checklist.cjs');
const Profile = require('../electron/profile.cjs');
const Pins = require('../electron/pins.cjs');
const Visit = require('../electron/visit.cjs');
const Inbox = require('../electron/inbox.cjs');
const Played = require('../electron/played.cjs');
const WeeklyBosses = require('../electron/weeklybosses.cjs');

const DIR = path.join(__dirname, 'fixtures', 'data');
const FIXTURES = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
const VERSIONED = FIXTURES.filter((f) => /^\d+\.\d+\.\d+-/.test(f));
const kind = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const raw = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const load = (f) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-mig-'));
  fs.copyFileSync(path.join(DIR, f), path.join(dir, 'atlas-data.json'));
  return { dir, store: new Store(dir) };
};

test('resolutions default to an empty table and preserve earlier data alongside yearly lists', () => {
  const before = load('0.1.74-double-drops.json').store.data;
  assert.deepEqual(before.resolutions, {});
  const after = load('0.1.75-resolutions.json').store.data;
  assert.equal(after.resolutions[2026][0].rule, 'max-hours-month');
  assert.deepEqual({ ...after, resolutions: {} }, before);
});

test('resolutions survive restart and partial imports without saving samples or deleting other years', () => {
  const { applyResolutions } = require('../electron/goals.cjs');
  const demo = require('../electron/demo.cjs');
  const { store, dir } = load('0.1.75-resolutions.json');
  const original = structuredClone(store.data);
  const now = +new Date(2027, 0, 1);
  const rule = { id: 'limit', kind: 'rule', rule: 'max-hours-month', n: 20, game: null, created: now };
  const list = [...demo.resolutions(now)[2027], rule];
  store.data.resolutions = applyResolutions(store.data.resolutions, [], 2027, demo.stripDemoResolutions(list), 2027);
  store.applyImport({ sessions: original.sessions });
  store.flush();
  const restarted = new Store(dir);
  assert.deepEqual(restarted.data.resolutions, { ...original.resolutions, 2027: [rule] });
  restarted.data.resolutions = applyResolutions(restarted.data.resolutions, [], 2027, []);
  restarted.flush();
  assert.deepEqual(new Store(dir).data, original);
});

test('there are old data files to test against', () => {
  assert.ok(VERSIONED.length >= 3);
  assert.ok(FIXTURES.includes('odd-shapes.json'));
});

for (const f of FIXTURES) {
  test(`${f}: loads with every key in the right type`, () => {
    const { store } = load(f);
    assert.equal(store.data.version, VERSION);
    for (const [k, v] of Object.entries(EMPTY)) assert.equal(kind(store.data[k]), kind(v), `${f}: ${k}`);
  });

  test(`${f}: keeps every valid session, in order`, () => {
    const before = raw(f).sessions;
    const want = Array.isArray(before) ? before.filter(validSession) : [];
    assert.deepEqual(load(f).store.data.sessions, want);
  });

  test(`${f}: every reader the app uses at start accepts it`, () => {
    const d = load(f).store.data;
    assert.doesNotThrow(() => {
      const s = settings.read(d);
      assert.equal(typeof s.keepRunning, 'boolean');
      assert.ok(Array.isArray(s.disabledGames));
      Checklist.read(d.checklist);
      Profile.readProfile(d.profile);
      Pins.readPins(d.pins);
      Visit.readVisit(d.visit);
      Played.cleanPlayed(d.played);
      Inbox.read(d.inbox);
      WeeklyBosses.read(d.weeklyBosses, [], Date.now());
    });
  });

  test(`${f}: survives a save and reload unchanged`, () => {
    const { dir, store } = load(f);
    store.flush();
    assert.deepEqual(new Store(dir).data, store.data);
  });
}

test('story is empty on old profiles and preserved after restart', () => {
  assert.deepEqual(migrate(raw('0.1.31-played.json')).story, {});
  assert.equal(migrate(raw('0.1.32-story.json')).story.genshin['imperatrix-umbrosa'].done, 1);
});

test('every key the store knows is covered by at least one fixture (add a fixture when the data shape changes)', () => {
  // Each PR that adds a store key adds its own fixture with that key, so parallel PRs never have to
  // fight over one "newest" file that holds everything.
  const seen = new Set(FIXTURES.flatMap((f) => Object.keys(raw(f) || {})));
  const missing = Object.keys(EMPTY).filter((k) => !seen.has(k));
  assert.deepEqual(missing, [], `no fixture has ${missing.join(', ')}: add test/fixtures/data/<version>-<what>.json with it`);
});

test('the oldest fixture keeps its user data', () => {
  const d = load('0.1.0-first.json').store.data;
  assert.deepEqual(d.owned.genshin, ['raiden-shogun', 'furina', 'bennett']);
  assert.equal(d.notes['2025-11-02'], 'Abyss 36 stars');
  assert.deepEqual(d.wishlist, {});
  assert.deepEqual(settings.read(d).disabledGames, ['zzz']);
  // Gamle varselbrytere (notifyReset: false) får samme betydning i dag.
  assert.deepEqual(settings.read(d).notifyTypes.reset, { bell: false, windows: false });
});

test('odd shapes: wrong types fall back to defaults, unknown keys are kept', () => {
  const d = load('odd-shapes.json').store.data;
  assert.deepEqual(d.active, {});
  assert.deepEqual(d.owned, {});
  assert.deepEqual(d.notes, {});
  assert.deepEqual(d.inbox, EMPTY.inbox);
  assert.deepEqual(d.wishlist, { genshin: ['mavuika'] });
  assert.deepEqual(d.futureFeature, { kept: true });
  assert.equal(d.sessions.length, 1);
  const s = settings.read(d);
  assert.equal(s.density, 'comfortable');
  assert.deepEqual(s.roundOrder, []); // Daily round (idé 147): settings keys, so old files load unchanged
  assert.deepEqual(s.gamePaths, {});
});

test('migrate: non-objects give empty data, and EMPTY is never shared', () => {
  for (const v of [null, undefined, 3, 'x', []]) assert.deepEqual(migrate(v), EMPTY);
  const a = migrate({});
  a.sessions.push({ game: 'g', start: 1, end: 2 });
  assert.deepEqual(EMPTY.sessions, []);
});

test('validSession: needs a game and numeric start and end', () => {
  assert.equal(validSession({ game: 'genshin', start: 1, end: 2 }), true);
  assert.equal(validSession({ game: 'genshin', start: '1', end: 2 }), false);
  assert.equal(validSession({ start: 1, end: 2 }), false);
  assert.equal(validSession(null), false);
});

test('game achievement counts and map values survive migration', () => {
  assert.deepEqual(migrate(raw('0.1.31-played.json')).progress, {});
  const { progress } = migrate(raw('0.1.52-progress.json'));
  assert.equal(progress.genshin.ach.wonders.done, 44);
  assert.equal(progress.genshin.map.inazuma.pct, 84);
});

test('eventLog: older files get an empty archive and the newest fixture keeps its rows', () => {
  assert.deepEqual(load('0.1.5-update-day.json').store.data.eventLog, {});
  assert.deepEqual(EMPTY.eventLog, {});
  const d = load('0.1.7-eventlog.json').store.data;
  assert.equal(d.eventLog.genshin.length, 3);
  assert.equal(require('../electron/eventlog.cjs').cleanEventLog(d.eventLog).genshin.length, 3);
  const bad = migrate({ eventLog: [] });
  assert.deepEqual(bad.eventLog, {}, 'a wrong type falls back to an empty archive');
});

test('realm: older files get an empty store key and the newest fixture keeps its coins and shop', () => {
  assert.deepEqual(load('0.1.10-version-notes.json').store.data.realm, {});
  assert.deepEqual(EMPTY.realm, {});
  const d = load('0.1.15-realm.json').store.data;
  const clean = require('../electron/realm.cjs').cleanRealm(d.realm, Date.now());
  assert.equal(clean.genshin.coins.value, 2140);
  assert.equal(clean.genshin.coins.cap, 2400);
  assert.equal(clean.genshin.shop.items.length, 2);
  assert.deepEqual(migrate({ realm: [] }).realm, {}, 'a wrong type falls back to {}');
});

test('resinLog: older files get an empty log and the newest fixture keeps its readings', () => {
  assert.deepEqual(load('0.1.10-version-notes.json').store.data.resinLog, {});
  assert.deepEqual(EMPTY.resinLog, {});
  const d = load('0.1.14-resin-log.json').store.data;
  assert.equal(d.resinLog.genshin.length, 4);
  const games = [{ id: 'genshin', stamina: { max: 200, minutes: 8 } }];
  assert.equal(require('../electron/resinlog.cjs').readLog(d.resinLog, games, d.resinLog.genshin[3].at + 1000).genshin.length, 4);
  assert.deepEqual(migrate({ resinLog: [] }).resinLog, {}, 'a wrong type falls back to an empty log');
});

test('scanlog: older files get an empty log and the newest fixture keeps its entries', () => {
  assert.deepEqual(load('0.1.15-realm.json').store.data.scanlog, { entries: [] });
  assert.deepEqual(EMPTY.scanlog, { entries: [] });
  const d = load('0.1.16-scanlog.json').store.data;
  const log = require('../electron/scanlog.cjs').read(d.scanlog, 1766000000000);
  assert.equal(log.entries.length, 6);
  assert.equal(log.entries[0].status, 'saved', 'newest first');
  assert.deepEqual(migrate({ scanlog: [] }).scanlog, { entries: [] }, 'a wrong type falls back to an empty log');
});

test('review: older files get an empty review and the newest fixture keeps its items and choices', () => {
  assert.deepEqual(load('0.1.16-scanlog.json').store.data.review, { items: [], choices: {} });
  assert.deepEqual(EMPTY.review, { items: [], choices: {} });
  const Review = require('../electron/review.cjs');
  const r = Review.read(load('0.1.17-review.json').store.data.review);
  assert.equal(r.items.length, 1);
  assert.deepEqual(r.items[0].options, [80, 98, 96]);
  assert.deepEqual(r.choices, { 'mualani|cons|1': null, 'mualani|talents|9/9/9': [9, 9, 8] });
  assert.deepEqual(migrate({ review: [] }).review, { items: [], choices: {} }, 'a wrong type falls back to an empty review');
});

test('valuehist: older files get an empty history and the newest fixture keeps its rows', () => {
  assert.deepEqual(load('0.1.17-review.json').store.data.valuehist, {});
  assert.deepEqual(EMPTY.valuehist, {});
  const V = require('../electron/valuehist.cjs');
  const h = V.read(load('0.1.18-valuehist.json').store.data.valuehist);
  assert.equal(h.mualani.length, 5);
  assert.equal(h.mualani[3].ignored, true);
  assert.deepEqual(migrate({ valuehist: [] }).valuehist, {}, 'a wrong type falls back to {}');
});

test('bag: older files get an empty store, the newest fixture keeps its counts and they pass cleanBag', () => {
  const Bag = require('../electron/bag.cjs');
  assert.deepEqual(load('0.1.18-valuehist.json').store.data.bag, {});
  assert.deepEqual(EMPTY.bag, {});
  const d = load('0.1.35-bag.json').store.data;
  assert.equal(Object.keys(d.bag.genshin.items).length, 3);
  assert.deepEqual(Bag.cleanBag(d.bag), d.bag);
  assert.deepEqual(migrate({ bag: [] }).bag, {}, 'a wrong type falls back to an empty store');
});

test('endgameLog: older files get an empty store, the fixture keeps its runs and they pass cleanLog (idea 100)', () => {
  const Log = require('../electron/endgame-log.cjs');
  assert.deepEqual(load('0.1.80-exploration.json').store.data.endgameLog, {});
  assert.deepEqual(EMPTY.endgameLog, {});
  const d = load('0.1.87-endgame-log.json').store.data;
  assert.equal(d.endgameLog.genshin.runs.length, 2);
  assert.deepEqual(Log.cleanLog(d.endgameLog).genshin, {
    targets: [], runs: d.endgameLog.genshin.runs.map(r => ({ ...r, score: null, cycles: null })),
  });
  assert.deepEqual(migrate({ endgameLog: [] }).endgameLog, {}, 'a wrong type falls back to an empty store');
});

test('checkin: older files get an empty store key and the newest fixture keeps its days (spec 129)', () => {
  assert.deepEqual(load('0.1.25-cooldowns.json').store.data.checkin, {});
  assert.deepEqual(EMPTY.checkin, {});
  const C = require('../electron/checkin.cjs');
  const games = [{ id: 'genshin', checkin: { reset: { hour: 0, utcOffset: 8 } } }, { id: 'hsr', checkin: { reset: { hour: 0, utcOffset: 8 } } }];
  const d = load('0.1.30-checkin.json').store.data;
  assert.equal(C.read(d.checkin, games, Date.UTC(2026, 11, 18)).genshin.days.length, 4);
  assert.deepEqual(migrate({ checkin: [] }).checkin, {}, 'a wrong type falls back to {}');
});

test('cooldowns: older files get an empty store key and the newest fixture keeps its readings', () => {
  assert.deepEqual(load('0.1.18-valuehist.json').store.data.cooldowns, {});
  assert.deepEqual(EMPTY.cooldowns, {});
  const C = require('../electron/cooldowns.cjs');
  const games = [{ id: 'genshin', cooldowns: require('../electron/games/genshin.cjs').cooldowns }];
  const clean = C.read(load('0.1.25-cooldowns.json').store.data.cooldowns, games, 1766000000000 + 3600e3);
  assert.equal(clean.genshin.expeditions.readyAt, 1766000000000 + 20 * 3600e3);
  assert.equal(clean.genshin.transformer.readyAt, null);
  assert.deepEqual(migrate({ cooldowns: [] }).cooldowns, {}, 'a wrong type falls back to {}');
});

test('walletLog: older files get an empty log and the newest fixture keeps its readings', () => {
  assert.deepEqual(load('0.1.18-valuehist.json').store.data.walletLog, {});
  assert.deepEqual(EMPTY.walletLog, {});
  const W = require('../electron/walletlog.cjs');
  const list = W.readLog(load('0.1.24-walletlog.json').store.data.walletLog, 'genshin', 1767000000000);
  assert.equal(list.length, 3);
  assert.deepEqual(migrate({ walletLog: [] }).walletLog, {}, 'a wrong type falls back to {}');
});

test('livestream: older files get an empty store key and the newest fixture keeps its boards (idea 104)', () => {
  assert.deepEqual(EMPTY.livestream, {});
  assert.deepEqual(load('0.1.25-cooldowns.json').store.data.livestream, {});
  const Livestream = require('../electron/livestream.cjs');
  const b = Livestream.read(load('0.1.34-livestream.json').store.data.livestream);
  assert.deepEqual(Object.keys(b.genshin), ['7.3']);
  assert.equal(b.genshin['7.3'].codes.length, 2);
  assert.equal(b.genshin['7.3'].reveals.length, 3);
  assert.deepEqual(migrate({ livestream: [] }).livestream, {}, 'a wrong type falls back to {}');
});

test('the savings reserve fixture loads unchanged and the reserve is kept after restart', () => {
  const d = load('0.1.81-reserve.json').store.data;
  assert.deepEqual(d.savings.genshin, { welkin: true, extra: 0, reserve: 90 });
  assert.deepEqual(migrate(raw('0.1.39-gear-weapons.json')).savings.genshin.reserve, undefined);
});

test('season board (spec 69): old files load with an empty table, the new fixture keeps its seasons', () => {
  assert.deepEqual(migrate(raw('0.1.40-char-notes.json')).seasonBoard, {});
  const d = migrate(raw('0.1.83-season-board.json')).seasonBoard['petit-planet'];
  assert.equal(d.seasons.length, 2);
  assert.equal(d.todos.length, 3);
  assert.ok(require('../electron/seasonboard.cjs').cleanBoard(d));
});

test('season board: stored todos {} or [null] never throw through migrate and the shared helpers (spec 69)', () => {
  const SBd = require('../electron/seasonboard.cjs');
  for (const todos of [{}, [null]]) {
    const m = migrate({ seasonBoard: { 'petit-planet': { seasons: [], todos } } });
    assert.doesNotThrow(() => SBd.storedTodoIds(m.seasonBoard, 'petit-planet', 'a'));
    assert.doesNotThrow(() => SBd.cleanBoard(m.seasonBoard['petit-planet']));
  }
});

test('customGames: older files get an empty list and the newest fixture keeps its games (spec 67)', () => {
  const CG = require('../electron/customgames.cjs');
  const builtIn = require('../electron/games/index.cjs');
  assert.deepEqual(EMPTY.customGames, []);
  assert.deepEqual(load('0.1.49-welcome.json').store.data.customGames, []);
  const f = load('0.1.85-custom-games.json').store.data.customGames;
  assert.equal(f.length, 3);
  assert.deepEqual(CG.cleanCustomGames(f, builtIn).map((e) => e.id), ['u-wuthering-waves', 'u-stardew-valley'], 'the broken entry is dropped');
  assert.equal(JSON.stringify(f).includes(':\\\\'), false, 'no file path is stored');
  assert.deepEqual(migrate({ customGames: {} }).customGames, []);
  assert.deepEqual(migrate({ customGames: 'x' }).customGames, []);
  assert.deepEqual(migrate({ customGames: null }).customGames, []);
  assert.deepEqual(EMPTY.customGamesRemoved, []);
  assert.deepEqual(CG.cleanRemoved(load('0.1.85-custom-games.json').store.data.customGamesRemoved), [{ id: 'u-old-game', name: 'Old Game', removed: 1766200000000 }], 'the broken row is dropped');
  assert.deepEqual(migrate({ customGamesRemoved: 'x' }).customGamesRemoved, []);
});

test('dex: older files get an empty store key and the newest fixture keeps its counts (spec 70)', () => {
  const Dex = require('../electron/dex.cjs');
  assert.deepEqual(load('0.1.40-char-notes.json').store.data.dex, {});
  assert.deepEqual(EMPTY.dex, {});
  const d = load('0.1.84-dex.json').store.data;
  const pp = require('../electron/games/index.cjs').find((g) => g.id === 'petit-planet');
  const clean = Dex.cleanAll(d.dex, [pp]);
  assert.deepEqual(clean, d.dex);
  assert.equal(clean['petit-planet'].cats.creatures.have, 96);
  assert.equal(clean['petit-planet'].cats.other.total, null);
  assert.deepEqual(migrate({ dex: [] }).dex, {}, 'a wrong type falls back to {}');
});

test('away: the 0.1.60 fixture keeps its correction, older files get {} and a wrong type becomes {}', () => {
  const d = load('0.1.66-away.json').store.data;
  const [key, ranges] = Object.entries(d.away)[0];
  assert.match(key, /^genshin:\d+$/);
  assert.equal(ranges.length, 1);
  assert.deepEqual(load('0.1.40-char-notes.json').store.data.away, {});
  assert.deepEqual(migrate({ away: [1, 2] }).away, {});
  assert.deepEqual(migrate({ away: 'x' }).away, {});
});

test('missing breaks start empty and stored dates survive migration', () => {
  const file = '0.1.51-breaks.json';
  assert.deepEqual(load(file).store.data.breaks, raw(file).breaks);
  assert.deepEqual(migrate({}).breaks, { rest: [], trips: [] });
});

test('older profiles start without gallery folders and saved folders survive', () => {
  assert.deepEqual(migrate(raw('0.1.52-progress.json')).gallery, {});
  assert.deepEqual(load('0.1.53-gallery.json').store.data.gallery.genshin.folders, ['C:\\Example\\Shots']);
});

test('old installs have no passes and the new fixture preserves pass days', () => {
  assert.deepEqual(migrate({}).passes, {});
  const f = '0.1.59-passes.json';
  assert.deepEqual(load(f).store.data.passes, raw(f).passes);
});

test('exploration districts survive migration, with an unknown total kept as null', () => {
  const { cleanProgress } = require('../electron/gameprogress.cjs');
  const { progress } = migrate(raw('0.1.80-exploration.json'));
  const nte = cleanProgress(progress.nte, ['chests', 'landmarks', 'stories']);
  assert.equal(nte.areas['harbor-quarter'].counts.chests.done, 31);
  assert.equal(nte.areas['harbor-quarter'].counts.stories.total, null);
  assert.deepEqual(nte.areaLog, [{ day: '2025-12-06', done: 42 }]);
  assert.equal(migrate(raw('0.1.52-progress.json')).progress.genshin.map.inazuma.pct, 84);
});

test('Gallery and monthly passes survive together without copying demo rows into old profiles', () => {
  const oldGallery = raw('0.1.53-gallery.json');
  const oldPasses = raw('0.1.59-passes.json');
  assert.deepEqual(migrate(oldGallery).passes, {});
  assert.deepEqual(migrate(oldPasses).gallery, {});
  const combined = load('0.1.60-gallery-passes.json').store.data;
  assert.deepEqual(combined.gallery, oldGallery.gallery);
  assert.deepEqual(combined.passes, oldPasses.passes);
});

test('Gallery, Home journal and passes survive migration and reopening together', () => {
  const gallery = raw('0.1.60-gallery-passes.json');
  const journal = raw('0.1.62-home-journal.json');
  assert.deepEqual(migrate(gallery).homeJournal, {});
  assert.deepEqual(migrate(journal).gallery, {});
  const file = '0.1.63-gallery-home-journal.json';
  assert.deepEqual(raw(file), { ...journal, gallery: gallery.gallery });
  const { dir, store } = load(file);
  store.flush();
  const reopened = new Store(dir).data;
  assert.deepEqual(reopened.gallery, gallery.gallery);
  assert.deepEqual(reopened.homeJournal, journal.homeJournal);
  assert.deepEqual(reopened.passes, gallery.passes);
});

test('older profiles start with unknown double drops, recorded zero survives migration', () => {
  assert.deepEqual(migrate({}).doubleDrops, {});
  const previous = raw('0.1.67-gallery-away.json');
  assert.deepEqual(migrate(previous).doubleDrops, {});
  const data = migrate(raw('0.1.74-double-drops.json'));
  assert.deepEqual(data.gallery, previous.gallery);
  assert.deepEqual(data.away, previous.away);
  assert.deepEqual(data.passes, previous.passes);
  assert.deepEqual(data.homeJournal, previous.homeJournal);
  assert.equal(data.doubleDrops.genshin.books.used, 0);
});

test('own timers survive reopen alongside every previously stored field', () => {
  const file = '0.1.76-own-timers.json';
  const previous = raw('0.1.75-resolutions.json');
  const { dir, store } = load(file);
  store.flush();
  const rows = new Store(dir).data.cooldowns;
  assert.equal(rows['petit-planet'].crops.list[0].label, 'Plot 1');
  assert.deepEqual(rows.genshin, previous.cooldowns.genshin);
  assert.deepEqual(raw(file), { ...previous, cooldowns: rows });
});

test('dailyRead: older files get an empty store, the daily fixture keeps its reads and they pass cleanDaily (idea 101)', () => {
  const Daily = require('../electron/daily-read.cjs');
  assert.deepEqual(load('0.1.80-exploration.json').store.data.dailyRead, {});
  assert.deepEqual(EMPTY.dailyRead, {});
  const d = load('0.1.88-commissions-read.json').store.data;
  assert.equal(d.dailyRead.genshin.commissions.done, 3);
  assert.equal(d.dailyRead.genshin.held.commissions.done, 4);
  assert.deepEqual(Daily.cleanDaily(d.dailyRead), d.dailyRead);
  assert.deepEqual(migrate({ dailyRead: [] }).dailyRead, {}, 'a wrong type falls back to an empty store');
});

test('stamina reserve (spec 140): the 0.1.89 fixture keeps its reserve, older entries stay valid and need no new key', () => {
  const Stamina = require('../electron/stamina.cjs');
  const d = load('0.1.89-reserve-power.json').store.data;
  assert.equal(d.stamina.hsr.reserve, 1960);
  // sparse fixture (COLLAB §13): it holds only this PR's key, the old fixtures give the entry without a reserve
  assert.deepEqual(Object.keys(raw('0.1.89-reserve-power.json')), ['stamina']);
  const genshin = { value: 120, at: 1766000000000 };
  const cfg = { name: 'R', max: null, minutes: null };
  assert.deepEqual(Stamina.cleanStamina(d.stamina.hsr, 300, Date.now(), cfg), d.stamina.hsr);
  assert.deepEqual(Stamina.cleanStamina(genshin, 200, Date.now(), null), genshin);
  assert.equal('reserve' in genshin, false, 'an entry without reserve stays as it was');
});

test('artifact inventory and domain runs survive migration; older gear loads with empty lists', () => {
  const Gear = require('../electron/gear.cjs');
  const file = '0.1.86-artifacts.json';
  assert.deepEqual(Object.keys(raw(file)), ['gear'], 'sparse fixture: only this PR\'s key');
  const { dir, store } = load(file);
  store.flush();
  const gear = new Store(dir).data.gear.genshin;
  assert.equal(gear.pieces.length, 2);
  assert.equal(gear.runs.length, 3);
  assert.deepEqual(Gear.cleanGear(new Store(dir).data.gear).genshin, { ...gear, worn: {}, companions: [], tracked: [] });
  assert.equal(Gear.cleanGear(new Store(dir).data.gear).genshin.pieces.length, 2);
  assert.equal(Gear.cleanGear(new Store(dir).data.gear).genshin.runs[2].domain, null);
  // Everything the fixture does not hold loads as its default.
  assert.deepEqual({ ...new Store(dir).data, gear: null }, { ...migrate({ gear: raw(file).gear }), gear: null });
  // 0.1.9-gear.json has neither list: they read as empty.
  const old = Gear.cleanGear(migrate(raw('0.1.9-gear.json')).gear);
  for (const e of Object.values(old)) assert.deepEqual([e.pieces, e.runs], [[], []]);
});

test('ranks default to empty and survive a profile round trip', () => {
  assert.deepEqual(migrate({}).ranks, {});
  assert.deepEqual(migrate({ ranks: [] }).ranks, {});
  const { dir, store } = load('0.1.86-ranks.json');
  store.flush();
  assert.equal(new Store(dir).data.ranks.hsr['march-7th'].rank, 0);
});

test('mode runs start empty and preserve an explicit zero and a failed run across restart', () => {
  assert.deepEqual(migrate({}).modeRuns, {});
  assert.deepEqual(migrate({ modeRuns: [] }).modeRuns, {});
  const { dir, store } = load('0.1.88-mode-runs.json');
  store.flush();
  const saved = new Store(dir).data.modeRuns.hsr;
  assert.equal(saved.weekly.simulated.points, 0);
  assert.equal(saved.log[0].cleared, false);
});

test('gear: stored pieces survive upgrade and remain readable alongside legacy gear', () => {
  const Gear = require('../electron/gear.cjs');
  const legacy = require('./fixtures/data/0.1.9-gear.json');
  assert.deepEqual(Gear.cleanGear(migrate(legacy).gear).genshin.worn, {});
  const saved = require('./fixtures/data/0.1.87-gear-worn.json');
  const gear = Gear.cleanGear(migrate(structuredClone(saved)).gear);
  assert.deepEqual(gear.hsr.worn, saved.gear.hsr.worn);
  const game = require('../electron/games/hsr.cjs');
  assert.ok(game.features.includes('rolls'));
  assert.deepEqual(game.gear.slots.map(s => s.label), ['Head', 'Hands', 'Body', 'Feet', 'Planar Sphere', 'Link Rope']);
  const piece = gear.hsr.worn.asta.head;
  assert.deepEqual(Gear.cleanWorn(piece, game.gear), piece);
});

test('weeklyCaps: older files get an empty store key and the new fixture keeps its reads (spec 141)', () => {
  assert.deepEqual(load('0.1.30-checkin.json').store.data.weeklyCaps, {});
  assert.deepEqual(EMPTY.weeklyCaps, {});
  const d = load('0.1.97-weekly-caps.json').store.data;
  const zzz = require('../electron/games/zzz.cjs');
  const caps = require('../electron/weeklycaps.cjs').read(d.weeklyCaps, [zzz]);
  assert.deepEqual(Object.keys(caps.zzz.reads).sort(), ['hollow-zero', 'ridu']);
  assert.equal(caps.zzz.reads['hollow-zero'].max, null);
  const { gameWeek } = require('../electron/checklist.cjs');
  for (const r of Object.values(caps.zzz.reads)) assert.equal(gameWeek(r.at, zzz.checklist.reset, 1), caps.zzz.week, 'a read was made in the week it is stored under');
  assert.ok(new Date(caps.zzz.reads.ridu.at).getUTCFullYear() === 2026, 'fixture reads are dated 2026');
  assert.deepEqual(migrate({ weeklyCaps: [] }).weeklyCaps, {}, 'a wrong type falls back to {}');
});

test('scanner games: scanned defaults to empty and the fixture keeps its reads; old log entries get a game', () => {
  const Scanned = require('../electron/scanned.cjs');
  const ScanLog = require('../electron/scanlog.cjs');
  assert.deepEqual(EMPTY.scanned, {});
  assert.deepEqual(migrate({ scanned: [] }).scanned, {}, 'a wrong type falls back to empty');
  assert.deepEqual(load('0.1.86-ranks.json').store.data.scanned, {});
  const d = load('0.1.96-scanner-games.json').store.data;
  const hsr = { id: 'hsr', characters: ['march-7th'], gear: { props: [{ id: 'hp' }, { id: 'crit-rate' }] } };
  assert.equal(Scanned.read(d.scanned, [hsr]).hsr['march-7th'].weapon.name, 'Made-up Cone');
  const log = ScanLog.read(d.scanlog, 1797800000000);
  assert.deepEqual(log.entries.map((e) => e.game), ['hsr', 'genshin'], 'the entry without a game is stamped as a Genshin read');
  assert.equal(ScanLog.forGame(log, 'genshin').entries.length, 1);
  assert.deepEqual(load('0.1.16-scanlog.json').store.data.scanlog.entries.map((e) => e.game), Array(6).fill('genshin'));
});

test('tracked artifacts survive restart while legacy gear loads without history', () => {
  const Gear = require('../electron/gear.cjs');
  assert.deepEqual(Gear.cleanGear(load('0.1.9-gear.json').store.data.gear).genshin.tracked, []);
  const file = '0.1.97-gear-tracked.json';
  const { store, dir } = load(file);
  const original = raw(file).gear.genshin.tracked;
  assert.deepEqual(Gear.cleanGear(store.data.gear).genshin.tracked, original);
  assert.equal(original[0].pending.relic.level, 12);
  const next = Gear.applyGear(store.data.gear, ['genshin'], 'genshin', { follow: original[0].pending.relic });
  store.data.gear = next;
  store.save();
  store.flush();
  const disk = JSON.parse(fs.readFileSync(path.join(dir, 'atlas-data.json'), 'utf8'));
  assert.equal(disk.gear.genshin.tracked.length, 2);
  const after = Gear.cleanGear(new Store(dir).data.gear).genshin;
  assert.deepEqual(after.tracked, next.genshin.tracked);
  assert.equal(after.tracked[0].pending, null);
  assert.equal(after.tracked[1].snaps[0].level, 12);
  assert.equal(after.tracked[1].wearers[0].unknown, true);
  assert.equal(after.tracked[0].wearers[0].unknown, undefined);
});

test('unknown wearer and pending owner survive cleaning without changing a confirmed null', () => {
  const Gear = require('../electron/gear.cjs');
  const file = '0.1.98-gear-unknown-owner.json';
  const { store } = load(file);
  const [history] = Gear.cleanGear(store.data.gear).genshin.tracked;
  assert.deepEqual(history, raw(file).gear.genshin.tracked[0]);
  assert.deepEqual(history.wearers.map(w => w.unknown), [undefined, true]);
  assert.equal(history.pending.unknown, true);
});

test('score and cycle history survives a real save and reload next to legacy runs', () => {
  const Log = require('../electron/endgame-log.cjs');
  const { store, dir } = load('0.1.100-endgame-score.json');
  const original = store.data.endgameLog.hsr.runs;
  const legacy = raw('0.1.87-endgame-log.json').endgameLog.genshin;
  store.data.endgameLog = Log.cleanLog({ ...store.data.endgameLog, genshin: legacy });
  store.flush();
  const after = new Store(dir).data.endgameLog;
  assert.deepEqual(after.hsr.runs, original);
  assert.equal(after.hsr.runs[0].cycles, 0);
  assert.equal(after.hsr.runs[1].score, 13200);
  assert.deepEqual(after.genshin.runs, legacy.runs.map(r => ({ ...r, score: null, cycles: null })));
});

test('First clear and recorded results survive saving and reopening one log', () => {
  const Log = require('../electron/endgame-log.cjs');
  const file = '0.1.99-first-clear.json';
  const { store, dir } = load(file);
  const all = raw(file).endgameLog;
  assert.deepEqual(Log.cleanLog(store.data.endgameLog), {
    genshin: { ...all.genshin, runs: all.genshin.runs.map(r => ({ ...r, score: null, cycles: null })) },
  });
  assert.equal(all.genshin.targets[0].attempts.at(-1).won, true);
  store.data.endgameLog = Log.applyTarget(all, ['genshin'], 'genshin', { undo: 't1' }, 10);
  store.flush();
  const after = new Store(dir).data.endgameLog.genshin;
  assert.equal(after.targets[0].attempts.length, 1);
  assert.deepEqual(after.runs, all.genshin.runs);
});

test('tracking rules (spec 206): the 0.1.100 fixture keeps idle stretches, the paused flag and both settings', () => {
  const file = '0.1.100-idle.json';
  assert.deepEqual(Object.keys(raw(file)), ['idle', 'sessions', 'settings'], 'sparse fixture: only this PR\'s keys');
  const d = load(file).store.data;
  assert.deepEqual(d.idle['genshin:1766163600000'], [{ from: 1766165400000, to: 1766167200000 }]);
  assert.equal(d.sessions[1].paused, true);
  assert.equal('paused' in d.sessions[0], false, 'older sessions have no flag');
  const s = settings.read(d);
  assert.equal(s.minSession, 3);
  assert.equal(s.idleTimeout, 10);
  // Older files have no idle key and read the defaults.
  const old = load('0.1.99-first-clear.json').store.data;
  assert.deepEqual(old.idle, {});
  assert.equal(settings.read(old).minSession, 1);
  assert.equal(settings.read(old).idleTimeout, 0);
  assert.equal(settings.read(old).mergeGap, 15);
});

test('a wrong type for idle becomes an empty object', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-mig-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ idle: [1, 2] }));
  assert.deepEqual(new Store(dir).data.idle, {});
});

test('switching demo and games across restarts keeps personal results, First clear targets and weekly caps separate', () => {
  const Log = require('../electron/endgame-log.cjs');
  const demo = require('../electron/demo.cjs');
  const { store, dir } = load('0.1.99-first-clear.json');
  const original = raw('0.1.99-first-clear.json').endgameLog.genshin;
  const caps = raw('0.1.97-weekly-caps.json').weeklyCaps;
  const hsr = raw('0.1.100-endgame-score.json').endgameLog.hsr;
  const ids = ['genshin', 'hsr', 'zzz'];
  const now = Date.UTC(2026, 11, 17, 12);
  store.data.weeklyCaps = structuredClone(caps);
  const overlay = data => demo.withDemoData(data, true, now);
  const preview = overlay(store.data);
  assert.equal(preview.endgameLog.hsr.runs.length, 12);
  assert.deepEqual(preview.endgameLog.genshin, original);
  assert.equal(preview.weeklyCaps, undefined);
  assert.equal(demo.withDemoData(store.data, false, now).endgameLog, undefined);
  store.data.endgameLog = Log.applyTarget(store.data.endgameLog, ids, 'genshin', { undo: 't1' }, 20);
  store.flush();
  const second = new Store(dir);
  assert.equal(second.data.endgameLog.hsr, undefined, 'sample scores were never persisted');
  assert.deepEqual(second.data.endgameLog.genshin.runs, original.runs);
  assert.equal(second.data.endgameLog.genshin.targets[0].attempts.length, 1);
  for (const r of hsr.runs) second.data.endgameLog = Log.record(second.data.endgameLog, ids, 'hsr', r, r.at).all;
  assert.equal(overlay(second.data).endgameLog, undefined);
  second.data.endgameLog = Log.applyTarget(second.data.endgameLog, ids, 'genshin', { remove: 't1' }, 21);
  second.flush();
  const third = new Store(dir);
  assert.deepEqual(third.data.endgameLog.hsr, hsr);
  assert.deepEqual(third.data.endgameLog.genshin, { runs: original.runs, targets: [] });
  assert.equal(overlay(third.data).endgameLog, undefined, 'explicitly cleared targets stay empty');
  assert.deepEqual(third.data.weeklyCaps, caps);
  assert.equal(third.data.endgameLog.zzz, undefined);
});

test('personal companion edits survive a restart without replacing weapons or storing demo entries', () => {
  const Gear = require('../electron/gear.cjs');
  const games = [require('../electron/games/zzz.cjs')];
  const { store, dir } = load('0.1.102-gear-companions.json');
  const { companions, weapons } = store.data.gear.zzz;
  assert.equal(companions[0].level, null);
  const editCompanion = { id: companions[0].id, level: 30, squad: false };
  store.data.gear = Gear.rendererChange(store.data.gear, games, 'zzz', { editCompanion }).gear;
  store.flush();
  const after = Gear.cleanGear(new Store(dir).data.gear).zzz;
  assert.deepEqual(after.weapons, weapons);
  assert.equal(after.companions.length, 1);
  assert.equal(after.companions[0].id, editCompanion.id);
  assert.equal(after.companions[0].level, 30);
  assert.equal(after.companions[0].squad, false);
});
