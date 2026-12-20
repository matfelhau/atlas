// Weekly caps (spec 141): record() trusts each read's `at`, never the stored week label. Run in Oslo and New York.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const BODY = `
const assert = require('node:assert/strict');
const W = require('./electron/weeklycaps.cjs');
const CL = { reset: { hour: 4, utcOffset: 1 }, daily: [], weekly: [{ id: 'hunt', label: 'Hunt' }] };
const games = [{ id: 'g', checklist: CL, weeklyCaps: [{ id: 'hunt', name: 'Hunt', max: null }, { id: 'ridu', name: 'Ridu', max: null }, { id: 'bounty', name: 'Bounty', max: null }] }];
const RESET = Date.UTC(2026, 11, 21, 3, 0); // Monday 04:00 UTC+1
const OLD = '2026-12-14', NEW = '2026-12-21';
const rd = (at) => ({ value: 1, max: null, at, conf: null });
// Hunt just before reset, stored under a wrong label (the new week).
const wrong = { g: { week: NEW, reads: { hunt: rd(RESET - 1) } } };
// Ridu 1 ms after reset: the old Hunt read is not carried into the new week, the label is repaired.
const after = W.record(wrong, games, 'g', 'ridu', { value: 2, max: null }, RESET + 1);
assert.equal(after.g.week, NEW);
assert.deepEqual(Object.keys(after.g.reads), ['ridu']);
// Another read in the Hunt week keeps Hunt although the label is wrong, and the label becomes the true week.
const same = W.record(wrong, games, 'g', 'bounty', { value: 3, max: null }, RESET - 1);
assert.equal(same.g.week, OLD);
assert.deepEqual(Object.keys(same.g.reads).sort(), ['bounty', 'hunt']);
// Wrong label pointing at an older week: a valid read of this week must not be dropped.
const stale = { g: { week: '2026-12-07', reads: { hunt: rd(RESET - 1) } } };
const kept = W.record(stale, games, 'g', 'bounty', { value: 3, max: null }, RESET - 1);
assert.deepEqual(Object.keys(kept.g.reads).sort(), ['bounty', 'hunt']);
assert.equal(kept.g.week, OLD);
// A right label with an old read inside is still cleaned by the read's own time.
const mixed = { g: { week: NEW, reads: { hunt: rd(RESET - 1), ridu: rd(RESET + 5) } } };
const m = W.record(mixed, games, 'g', 'bounty', { value: 3, max: null }, RESET + 10);
assert.deepEqual(Object.keys(m.g.reads).sort(), ['bounty', 'ridu']);
`;

for (const tz of ['Europe/Oslo', 'America/New_York']) {
  test(`record uses each read's time, not the stored week label (${tz})`, () => {
    execFileSync(process.execPath, ['-e', BODY], { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, TZ: tz }, stdio: 'pipe' });
  });
}
