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
