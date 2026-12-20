// Spec 194: reset times on this PC's clock (src/serverClocks.js).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneText, offsetText, resetRow, resetRows, movedResets, changeText, serverNote, dayStartText, clockNotice } from '../src/serverClocks.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const EU = { id: 'europe', name: 'Europe', utcOffset: 1 };
const AS = { id: 'asia', name: 'Asia', utcOffset: 8 };
const cl = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: 'W' }] };
const full = { id: 'g', name: 'Game', short: 'G', servers: [EU], checklist: cl,
  resets: [{ name: 'Abyss', monthly: 16, at: '04:00 UTC+1' }, { name: 'Theater', monthly: 1, at: '04:00 UTC+1' }] };
const dec = at(2026, 12, 10);

test('offsetText for zero, positive, negative and half hours', () => {
  assert.equal(offsetText(0), 'UTC+0');
  assert.equal(offsetText(1), 'UTC+1');
  assert.equal(offsetText(-5), 'UTC-5');
  assert.equal(offsetText(5.5), 'UTC+5:30');
});

test('zoneText names the zone and its offset at that moment', () => {
  assert.equal(zoneText(dec, 'Europe/Oslo'), 'Europe/Oslo (UTC+1)');
  assert.equal(zoneText(at(2026, 7, 1), 'Europe/Oslo'), 'Europe/Oslo (UTC+2)');
});

test('resetRow for a full game: local and server time, weekly, one next line per mode', () => {
  const r = resetRow(full, {}, dec);
  assert.deepEqual(r.server, { id: 'europe', name: 'Europe', offset: 'UTC+1', choices: null });
  assert.deepEqual(r.daily, { local: '04:00', server: '04:00' });
  assert.deepEqual(r.weekly, { local: 'Mon 04:00' });
  assert.deepEqual(r.next, [{ name: 'Abyss', text: 'Wed 16 Dec 04:00' }, { name: 'Theater', text: 'Fri 1 Jan 04:00' }]);
  assert.equal(r.name, 'G');
});

test('in July the local times read one hour later', () => {
  const r = resetRow(full, {}, at(2026, 7, 10));
  assert.deepEqual(r.daily, { local: '05:00', server: '04:00' });
  assert.equal(r.weekly.local, 'Mon 05:00');
});

test('a game without data gives null everywhere (Unknown)', () => {
  assert.deepEqual(resetRow({ id: 'n', name: 'NTE' }, {}, dec), { id: 'n', name: 'NTE', server: null, daily: null, weekly: null, next: null });
});

test('without a checklist or without resets only those cells are null', () => {
  const noList = resetRow({ ...full, checklist: undefined }, {}, dec);
  assert.deepEqual([noList.daily, noList.weekly], [null, null]);
  assert.equal(noList.next.length, 2);
  const noResets = resetRow({ ...full, resets: undefined }, {}, dec);
  assert.equal(noResets.next, null);
  assert.ok(noResets.daily);
  const noWeekly = resetRow({ ...full, checklist: { ...cl, weekly: [] } }, {}, dec);
  assert.equal(noWeekly.weekly, null);
});

test('a mode whose until has passed is not listed, and none left means null', () => {
  const r = resetRow({ ...full, resets: [{ name: 'Old', every: 14, from: '2026-11-01', until: '2026-12-10', at: '04:00 UTC+1' }, { name: 'Abyss', monthly: 16, at: '04:00 UTC+1' }] }, {}, dec);
  assert.deepEqual(r.next.map((n) => n.name), ['Abyss']);
  const none = resetRow({ ...full, resets: [{ name: 'Old', every: 14, from: '2026-11-01', until: '2026-12-10', at: '04:00 UTC+1' }] }, {}, dec);
  assert.equal(none.next, null);
});

test('two servers give a choice list, and picking the second moves the daily reset by the offset difference', () => {
  const two = { ...full, servers: [EU, AS] };
  const a = resetRow(two, {}, dec);
  assert.deepEqual(a.server.choices, [{ id: 'europe', name: 'Europe' }, { id: 'asia', name: 'Asia' }]);
  const b = resetRow(two, { g: 'asia' }, dec);
  assert.equal(b.server.name, 'Asia');
  assert.deepEqual(b.daily, { local: '21:00', server: '04:00' }); // 04:00 UTC+8 is 20:00 UTC the day before, 21:00 in Oslo
  assert.equal(b.next[0].text, 'Tue 15 Dec 21:00');
});

test('resetRows keeps game order and changes only the game that chose', () => {
  const two = { ...full, servers: [EU, AS] };
  const other = { ...full, id: 'h', name: 'H', short: 'H' };
  const rows = resetRows([two, other], { g: 'asia' }, dec);
  assert.deepEqual(rows.map((r) => r.id), ['g', 'h']);
  assert.equal(rows[1].daily.local, '04:00');
  assert.equal(rows[0].daily.local, '21:00');
});

test('movedResets and changeText: later in spring, earlier in autumn, 30 minutes', () => {
  const spring = clockNotice([full, { id: 'n', name: 'NTE' }], at(2027, 3, 20));
  assert.deepEqual(spring.moved.map((m) => m.id), ['g']);
  assert.equal(spring.text.head, 'Clocks change on Sun 28 Mar');
  assert.equal(spring.text.text, 'Game servers do not follow daylight saving. From that day these resets are 1 hour later on your clock: G.');
  assert.equal(spring.text.line, 'Clocks change on Sun 28 Mar. Resets move 1 hour later on your clock.');
  const autumn = clockNotice([full], at(2026, 10, 20));
  assert.match(autumn.text.text, /1 hour earlier/);
  const change = { at: at(2027, 4, 4, 3), day: at(2027, 4, 4, 0), minutes: 30 };
  assert.match(changeText(change, [{ name: 'A' }, { name: 'B' }, { name: 'C' }]).text, /30 minutes later on your clock: A, B and C\.$/);
  assert.match(changeText({ ...change, minutes: -120 }, [{ name: 'A' }]).text, /2 hours earlier/);
});

test('no notice without moved games, outside 14 days or without a change', () => {
  assert.equal(clockNotice([full], at(2027, 3, 1)).text, null);
  assert.equal(clockNotice([{ id: 'n', name: 'NTE' }], at(2027, 3, 20)).text, null);
  assert.equal(changeText(null, []), null);
  assert.deepEqual(movedResets([full], null), []);
});

test('serverNote with and without a server', () => {
  assert.equal(serverNote(full, {}), 'Europe server');
  assert.equal(serverNote({ ...full, servers: [EU, AS] }, { g: 'asia' }), 'Asia server');
  assert.equal(serverNote({ id: 'n' }, {}), '');
});

test('dayStartText for midnight and 04:00', () => {
  assert.equal(dayStartText(0), 'Days change at midnight. Game resets and deadlines are not moved.');
  assert.equal(dayStartText(4), 'Play before 04:00 counts for the day before. Game resets and deadlines are not moved.');
});
