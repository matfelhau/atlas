const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Banners = require('../electron/banners.cjs');
const { parse } = Banners;

const SAMPLE = `export const banners = {
  standard: [{ name: 'Wanderlust Invocation', start: '2020-09-28 10:00:00', end: '2099-01-01 00:00:00', featured: [] }],
  characters: [
    {
      name: 'Harmonious Abundance',
      start: '2026-11-24 18:00:00',
      end: '2026-12-15 14:59:59',
      featured: ['zibai', 'linnea'],
      featuredRare: ['illuga', 'aino', 'ningguang'],
      version: '7.2',
    },
    // {
    //   name: 'Hidden',
    //   start: '2026-11-24 18:00:00',
    //   end: '2026-12-15 14:59:59',
    //   featured: ['nobody'],
    // },
    {
      name: "Darkest Night Turns to Dawn",
      start: '2026-12-16 06:00:00',
      end: '2027-01-05 17:59:59',
      featured: ['anastasya', 'danica'],
      featuredRare: ['alyosha', 'layla', 'sucrose'],
      version: '7.3',
      timezoneDependent: true,
    },
    {
      name: 'Old style',
      start: '2026-12-20 18:00:00',
      end: '2026-12-31 05:59:59',
      featured: ['eula'],
      timezoneDependentEnd: true,
    },
  ],
  weapons: [{ name: 'Epitome', start: '2026-12-16 06:00:00', end: '2027-01-05 17:59:59', featured: ['sword'] }],
};`;
const NOW = Date.UTC(2026, 11, 17);

test('parse reads character banners only, skips commented ones, and converts server time', () => {
  const list = parse(SAMPLE, NOW);
  assert.deepEqual(list.map((b) => b.name), ['Harmonious Abundance', 'Darkest Night Turns to Dawn', 'Old style']);
  assert.equal(list[2].end, Date.UTC(2026, 11, 30, 21, 59, 59));
  // Start er servertid (UTC+1), men UTC+8 med timezoneDependent; slutt er servertid.
  assert.equal(list[0].start, Date.UTC(2026, 10, 24, 17));
  assert.equal(list[0].end, Date.UTC(2026, 11, 15, 13, 59, 59));
  assert.equal(list[1].start, Date.UTC(2026, 11, 15, 22));
  assert.equal(list[1].end, Date.UTC(2027, 0, 5, 16, 59, 59));
  assert.deepEqual(list[1].featured, ['anastasya', 'danica']);
  assert.deepEqual(list[1].featuredRare, ['alyosha', 'layla', 'sucrose']);
  assert.equal(list[1].version, '7.3');
});

test('parse drops old banners and survives junk', () => {
  assert.equal(parse(SAMPLE, Date.UTC(2027, 6, 1)).length, 0);
  assert.deepEqual(parse('nope'), []);
  assert.deepEqual(parse(null), []);
});

test('refresh saves a good list and keeps the old one when the fetch fails', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-banners-'));
  let changed = 0;
  const ok = new Banners(dir, async () => ({ ok: true, text: async () => SAMPLE.replace(/2026-|2027-/g, (y) => (y === '2026-' ? '2098-' : '2099-')) }), () => changed++);
  assert.equal(await ok.refresh(), true);
  assert.equal(changed, 1);
  assert.equal(new Banners(dir, null).data.genshin.length, 3);
  const down = new Banners(dir, async () => { throw new Error('offline'); });
  assert.equal(await down.refresh(), false);
  assert.equal(down.data.genshin.length, 3);
  const empty = new Banners(dir, async () => ({ ok: true, text: async () => '' }));
  assert.equal(await empty.refresh(), false);
});

test('falls back to the bundled snapshot', () => {
  const b = new Banners(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-banners-')), null);
  assert.ok(b.data.genshin.length > 0);
});

test('uses the bundled snapshot when it is newer than the cache', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-banners-'));
  const snap = path.join(dir, 'snap.json');
  const old = { genshin: [{ name: 'old' }], updated: 1000 };
  const fresh = { genshin: [{ name: 'fresh' }], updated: 2000 };
  fs.writeFileSync(path.join(dir, 'banners.json'), JSON.stringify(old));
  fs.writeFileSync(snap, JSON.stringify(fresh));
  assert.equal(new Banners(dir, null, null, snap).data.genshin[0].name, 'fresh');
  // Og omvendt: en nyere cache vinner over kopien.
  fs.writeFileSync(path.join(dir, 'banners.json'), JSON.stringify({ ...old, updated: 3000 }));
  assert.equal(new Banners(dir, null, null, snap).data.genshin[0].name, 'old');
  // Ødelagt cache: bruk kopien.
  fs.writeFileSync(path.join(dir, 'banners.json'), '{oops');
  assert.equal(new Banners(dir, null, null, snap).data.genshin[0].name, 'fresh');
  // Uten "updated" brukes fortsatt det som finnes.
  assert.equal(Banners.newest({ genshin: [{ name: 'x' }] }).genshin[0].name, 'x');
  assert.deepEqual(Banners.newest(null, null).genshin, []);
});

test('lastRuns keeps the newest ended banner per character, 5- and 4-stars', () => {
  const { lastRuns } = Banners;
  const now = Date.UTC(2026, 11, 17);
  const b = (end, featured, featuredRare, version) => ({ start: end - 20 * 864e5, end, featured, featuredRare, version });
  const r = lastRuns([b(now - 100, ['furina'], ['bennett'], '7.2'), b(now - 900, ['furina'], [], '6.0'), b(now + 100, ['furina', 'nahida'], [], '7.3')], now);
  assert.deepEqual(r.furina, { end: now - 100, version: '7.2' });
  assert.deepEqual(r.bennett, { end: now - 100, version: '7.2' });
  assert.equal(r.nahida, undefined); // banneret er ikke over ennå
  assert.deepEqual(lastRuns([], now), {});
});

test('refresh stores last runs from the whole history', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-banners-'));
  const old = SAMPLE.replace("start: '2026-11-24 18:00:00'", "start: '2020-01-01 18:00:00'").replace("end: '2026-12-15 14:59:59'", "end: '2020-01-20 14:59:59'");
  const b = new Banners(dir, async () => ({ ok: true, text: async () => old }), null, path.join(dir, 'none.json'));
  assert.equal(await b.refresh(), true);
  assert.ok(b.data.last.zibai, 'an old banner outside the 60-day list still gives a last run');
  assert.ok(!b.data.genshin.some((x) => x.featured.includes('zibai')));
});

test('allRuns lists every ended run with start and end, per character', () => {
  const now = Date.UTC(2026, 11, 17);
  const b = (start, end, featured, featuredRare = []) => ({ start, end, featured, featuredRare });
  const r = Banners.allRuns([b(1, 5, ['furina'], ['bennett']), b(10, 15, ['furina']), b(now + 1, now + 9, ['nahida'])], now);
  assert.deepEqual(r.furina, [{ start: 1, end: 5 }, { start: 10, end: 15 }]);
  assert.deepEqual(r.bennett, [{ start: 1, end: 5 }]);
  assert.equal(r.nahida, undefined);
});

test('refresh stores the full run history', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-banners-'));
  const old = SAMPLE.replace("start: '2026-11-24 18:00:00'", "start: '2020-01-01 18:00:00'").replace("end: '2026-12-15 14:59:59'", "end: '2020-01-20 14:59:59'");
  const b = new Banners(dir, async () => ({ ok: true, text: async () => old }), null, path.join(dir, 'none.json'));
  await b.refresh();
  assert.equal(b.data.runs.zibai.length, 1);
  assert.ok(b.data.runs.zibai[0].start < b.data.runs.zibai[0].end);
});

test('checkedAt: null with only the snapshot, the cache time with a cache, the fetch time after refresh', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-banners-'));
  const snap = path.join(dir, 'snap.json');
  fs.writeFileSync(snap, JSON.stringify({ genshin: [{ name: 's' }], updated: 5000 }));
  assert.equal(new Banners(dir, null, null, snap).checkedAt, null);
  fs.writeFileSync(path.join(dir, 'banners.json'), JSON.stringify({ genshin: [{ name: 'c' }], updated: 1234 }));
  assert.equal(new Banners(dir, null, null, snap).checkedAt, 1234);
  fs.writeFileSync(path.join(dir, 'banners.json'), '{oops');
  assert.equal(new Banners(dir, null, null, snap).checkedAt, null);
  const b = new Banners(dir, async () => ({ ok: true, text: async () => SAMPLE.replace(/2026-|2027-/g, (y) => (y === '2026-' ? '2098-' : '2099-')) }), null, snap);
  const before = Date.now();
  assert.equal(await b.refresh(), true);
  assert.ok(b.checkedAt >= before);
  const kept = b.checkedAt;
  b.fetcher = async () => { throw new Error('offline'); };
  assert.equal(await b.refresh(), false);
  assert.equal(b.checkedAt, kept);
});
