// Stamina-matte (src/stamina.js): verdi nå, full-tidspunkt, overflow, dagsetiketter og skjema.
process.env.TZ = 'Europe/Oslo'; // fast tidssone med sommertid, så dagsgrensene testes likt overalt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { current, fullAt, overflowSince, format, summary, atFromClock, fromForm, clockText } from '../src/stamina.js';

const MIN = 60_000;
const resin = { max: 200, minutes: 8 };
const d = (y, mo, da, h = 0, mi = 0) => new Date(y, mo - 1, da, h, mi).getTime();

test('current: regenererer hele punkter og ignorerer delvise', () => {
  const at = d(2026, 12, 18, 12, 0);
  assert.equal(current(100, at, at, resin), 100);
  assert.equal(current(100, at, at + 7 * MIN, resin), 100);
  assert.equal(current(100, at, at + 8 * MIN, resin), 101);
  assert.equal(current(100, at, at + 80 * MIN, resin), 110);
});

test('current: aldri over taket, også lenge etterpå', () => {
  const at = d(2026, 12, 18, 12, 0);
  assert.equal(current(199, at, at + 10_000 * MIN, resin), 200);
  assert.equal(current(200, at, at + 5 * MIN, resin), 200);
});

test('current: avlesning i fremtiden (klokkeavvik) gir lest verdi', () => {
  const at = d(2026, 12, 18, 12, 0);
  assert.equal(current(50, at, at - 60 * MIN, resin), 50);
});

test('fullAt er fast og uavhengig av nå', () => {
  const at = d(2026, 12, 18, 20, 0);
  assert.equal(fullAt(160, at, resin), at + 40 * 8 * MIN);
  assert.equal(format(fullAt(160, at, resin), at), 'Tomorrow 01:20');
  assert.equal(fullAt(200, at, resin), at);
});

test('overflowSince: null før full, full-tidspunktet etterpå', () => {
  const at = d(2026, 12, 18, 12, 0);
  const full = fullAt(190, at, resin);
  assert.equal(overflowSince(190, at, full - 1, resin), null);
  assert.equal(overflowSince(190, at, full, resin), full);
  assert.equal(overflowSince(190, at, full + 500 * MIN, resin), full);
});

test('format: Today, Tomorrow, Yesterday og ukedag over midnatt', () => {
  const now = d(2026, 12, 18, 23, 50);
  assert.equal(format(d(2026, 12, 18, 21, 40), now), 'Today 21:40');
  assert.equal(format(d(2026, 12, 19, 0, 5), now), 'Tomorrow 00:05');
  assert.equal(format(d(2026, 12, 17, 23, 59), now), 'Yesterday 23:59');
  assert.equal(format(d(2026, 12, 21, 3, 12), now), 'Mon 03:12');
  assert.equal(format(d(2026, 12, 18, 21, 40), now, true), '21:40');
  assert.equal(format(NaN, now), '');
});

test('format: sommertid (Oslo 29. mars 2026) gir riktig dag', () => {
  const now = d(2026, 3, 28, 22, 0);
  assert.equal(format(d(2026, 3, 29, 3, 30), now), 'Tomorrow 03:30');
  assert.equal(format(d(2026, 3, 30, 0, 30), now), 'Mon 00:30');
  // 23 timer etter midnatt natt til søndag er fortsatt samme dag selv om døgnet har 23 timer
  assert.equal(format(d(2026, 3, 29, 23, 30), d(2026, 3, 29, 0, 10)), 'Today 23:30');
  const fall = d(2026, 10, 24, 23, 0);
  assert.equal(format(d(2026, 10, 25, 23, 30), fall), 'Tomorrow 23:30');
});

test('summary: Full at, Overflowing since og tall', () => {
  const at = d(2026, 12, 18, 12, 0);
  const s = summary({ value: 180, at }, at + 16 * MIN, resin);
  assert.equal(s.current, 182);
  assert.equal(s.over, false);
  assert.equal(s.text, 'Full at Today 14:40');
  assert.equal(s.pct, 91);
  const o = summary({ value: 180, at }, d(2026, 12, 19, 8, 0), resin);
  assert.equal(o.over, true);
  assert.equal(o.current, 200);
  assert.equal(o.text, 'Overflowing since Yesterday 14:40');
  assert.equal(o.pct, 100);
});

test('bad input gir null, ikke NaN eller krasj', () => {
  const at = d(2026, 12, 18);
  for (const bad of [undefined, null, NaN, Infinity, 'x', -1]) {
    assert.equal(current(bad, at, at, resin), null);
    assert.equal(fullAt(bad, at, resin), null);
  }
  assert.equal(current(10, NaN, at, resin), null);
  assert.equal(current(10, at, at, null), null);
  assert.equal(current(10, at, at, { max: 0, minutes: 8 }), null);
  assert.equal(current(10, at, at, { max: 200, minutes: 0 }), null);
  assert.equal(overflowSince(10, at, at, undefined), null);
  assert.equal(summary(null, at, resin), null);
  assert.equal(summary({ value: 'x', at }, at, resin), null);
  assert.equal(summary({ value: 1, at }, at, null), null);
});

test('atFromClock: i dag, eller i går hvis klokkeslettet ligger frem i tid', () => {
  const now = d(2026, 12, 18, 10, 30);
  assert.equal(atFromClock('09:15', now), d(2026, 12, 18, 9, 15));
  assert.equal(atFromClock('23:50', now), d(2026, 12, 17, 23, 50));
  assert.equal(atFromClock('10:30', now), now);
  assert.equal(clockText(now), '10:30');
  for (const bad of ['', '24:00', '12:60', 'abc', '1230', null, undefined]) assert.equal(atFromClock(bad, now), null);
});

test('fromForm: gyldig, over taket, tomt og tull', () => {
  const now = d(2026, 12, 18, 10, 30);
  assert.deepEqual(fromForm('143', '10:00', now, resin), { value: 143, at: d(2026, 12, 18, 10, 0) });
  assert.equal(fromForm('201', '10:00', now, resin), null);
  assert.equal(fromForm('', '10:00', now, resin), null);
  assert.equal(fromForm('-5', '10:00', now, resin), null);
  assert.equal(fromForm('1.5', '10:00', now, resin), null);
  assert.equal(fromForm('50', 'xx', now, resin), null);
  assert.equal(fromForm('50', '10:00', now, null), null);
  assert.deepEqual(fromForm('0', '10:00', now, resin).value, 0);
});
