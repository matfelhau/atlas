// Stamina-matte (src/stamina.js): verdi nå, full-tidspunkt, overflow, dagsetiketter og skjema.
process.env.TZ = 'Europe/Oslo'; // fast tidssone med sommertid, så dagsgrensene testes likt overalt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { current, fullAt, overflowSince, format, summary, atFromClock, fromForm, clockText, reserveReady, reserveStart, reserveNow, reserveFullAt, reserveSummary, reserveValue, num } from '../src/stamina.js';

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

// ---- Reserve (spec 140): fixture numbers only ----
const rcfg = { max: 200, minutes: 8, reserve: { name: 'Reserve', max: 2400, minutes: 18 } };
const ncfg = { max: 200, minutes: 8, reserve: { name: 'Reserve', max: null, minutes: null } };
const at0 = d(2026, 12, 18, 12, 0);
const RMIN = 18 * MIN;

test('reserveReady: only with both rates positive', () => {
  assert.equal(reserveReady(rcfg), true);
  assert.equal(reserveReady(ncfg), false);
  assert.equal(reserveReady(resin), false);
  assert.equal(reserveReady(null), false);
  assert.equal(reserveReady({ ...rcfg, reserve: { name: 'R', max: 10, minutes: 0 } }), false);
});

test('reserveStart: below the cap it is the full time, typed full it is the read time', () => {
  assert.equal(reserveStart({ value: 190, at: at0, reserve: 5 }, rcfg), at0 + 10 * 8 * MIN);
  assert.equal(reserveStart({ value: 200, at: at0, reserve: 5 }, rcfg), at0);
  assert.equal(reserveStart({ value: 190, at: at0 }, rcfg), at0 + 80 * MIN, 'does not need the reserve value');
  assert.equal(reserveStart({ value: 190, at: at0, reserve: 5 }, resin), null);
  assert.equal(reserveStart(null, rcfg), null);
});

test('reserveNow: unchanged before the start, +1 per interval, capped at max', () => {
  const e = { value: 190, at: at0, reserve: 100 };
  const start = at0 + 80 * MIN;
  assert.equal(reserveNow(e, at0, rcfg), 100);
  assert.equal(reserveNow(e, start - 1, rcfg), 100);
  assert.equal(reserveNow(e, start, rcfg), 100);
  assert.equal(reserveNow(e, start + RMIN - 1, rcfg), 100);
  assert.equal(reserveNow(e, start + RMIN, rcfg), 101);
  assert.equal(reserveNow(e, start + 10 * RMIN, rcfg), 110);
  assert.equal(reserveNow(e, start + 99999 * RMIN, rcfg), 2400);
  assert.equal(reserveNow({ ...e, reserve: 2400 }, start + RMIN, rcfg), 2400);
});

test('reserveNow: null without reserve, unchanged with unknown rates', () => {
  assert.equal(reserveNow({ value: 100, at: at0 }, at0, rcfg), null);
  assert.equal(reserveNow({ value: 100, at: at0, reserve: 7 }, at0, resin), null);
  assert.equal(reserveNow({ value: 100, at: at0, reserve: 1960 }, at0 + 9e9, ncfg), 1960);
});

test('reserveFullAt: fixed time, already full, unknown rates and missing reserve', () => {
  const e = { value: 200, at: at0, reserve: 2000 };
  assert.equal(reserveFullAt(e, rcfg), at0 + 400 * RMIN);
  assert.equal(reserveFullAt(e, rcfg), reserveFullAt(e, rcfg), 'does not depend on now');
  assert.equal(reserveFullAt({ ...e, reserve: 2400 }, rcfg), at0);
  assert.equal(reserveFullAt({ value: 190, at: at0, reserve: 2400 }, rcfg), at0, 'typed at the cap: the reading time, even when stamina fills later (spec 140)');
  assert.equal(reserveFullAt({ value: 190, at: at0, reserve: 2300 }, rcfg), at0 + 80 * MIN + 100 * RMIN, 'below the cap: starts when stamina is full');
  assert.equal(reserveFullAt(e, ncfg), null);
  assert.equal(reserveFullAt({ value: 200, at: at0 }, rcfg), null);
  assert.equal(reserveFullAt(e, resin), null);
});

test('summary: no reserve config gives reserve null and lost equal to over, with the old text', () => {
  const a = summary({ value: 199, at: at0 }, at0 + 3 * 3600e3, resin);
  assert.equal(a.reserve, null);
  assert.equal(a.over, true);
  assert.equal(a.lost, true);
  assert.match(a.text, /^Overflowing since /);
  const b = summary({ value: 10, at: at0 }, at0, resin);
  assert.equal(b.lost, false);
  assert.equal(b.over, false);
});

test('summary: reserve not set, unknown rates and growing', () => {
  const none = summary({ value: 100, at: at0 }, at0, rcfg);
  assert.deepEqual(none.reserve, { name: 'Reserve', set: false, current: null, max: 2400, pct: null, full: false, text: '' });
  const unk = summary({ value: 100, at: at0, reserve: 1960 }, at0, ncfg);
  assert.deepEqual(unk.reserve, { name: 'Reserve', set: true, current: 1960, max: null, pct: null, full: false, text: 'Fill time unknown' });
  const grow = summary({ value: 100, at: at0, reserve: 1200 }, at0, rcfg);
  assert.equal(grow.reserve.current, 1200);
  assert.equal(grow.reserve.max, 2400);
  assert.equal(grow.reserve.pct, 50);
  assert.equal(grow.reserve.full, false);
  assert.equal(grow.reserve.text, `Reserve full ${format(at0 + 100 * 8 * MIN + 1200 * RMIN, at0)} if you spend nothing`);
  assert.equal(grow.lost, false);
});

test('summary: stamina full and reserve not full reads "Full since" and nothing is lost', () => {
  const now = at0 + 3 * 3600e3;
  const s = summary({ value: 199, at: at0, reserve: 100 }, now, rcfg);
  assert.equal(s.over, true);
  assert.equal(s.lost, false);
  assert.match(s.text, /^Full since /);
  assert.equal(s.reserve.full, false);
});

test('summary: reserve full gives lost true, a full line and Overflowing since', () => {
  const now = at0 + 3 * 3600e3;
  const s = summary({ value: 200, at: at0, reserve: 2399 }, now, rcfg);
  assert.equal(s.reserve.full, true);
  assert.equal(s.reserve.pct, 100);
  assert.equal(s.reserve.text, `Reserve full since ${format(at0 + RMIN, now)}`);
  assert.equal(s.lost, true);
  assert.equal(s.over, true);
  assert.match(s.text, /^Overflowing since /);
});

test('summary: unknown rates or no typed reserve keep the stamina line as today', () => {
  const now = at0 + 3 * 3600e3;
  for (const e of [{ value: 199, at: at0 }, { value: 199, at: at0, reserve: 5 }]) {
    const s = summary(e, now, e.reserve === undefined ? rcfg : ncfg);
    assert.match(s.text, /^Overflowing since /);
    assert.equal(s.lost, true);
  }
});

test('summary: the reserve fill time across midnight reads Tomorrow', () => {
  const now = d(2026, 12, 18, 22, 0);
  const s = summary({ value: 200, at: now, reserve: 2400 - 10 }, now, rcfg);
  assert.equal(s.reserve.text, 'Reserve full Tomorrow 01:00 if you spend nothing');
  assert.doesNotMatch(s.reserve.text, /[+—–]|in \d|\d+ ?h/);
});

test('reserveSummary: null without config, empty without entry', () => {
  assert.equal(reserveSummary(null, at0, resin), null);
  assert.deepEqual(reserveSummary(null, at0, ncfg), { name: 'Reserve', set: false, current: null, max: null, pct: null, full: false, text: '' });
});

test('reserveValue and num: separators and fallbacks', () => {
  assert.equal(num(1960), '1,960');
  assert.equal(num(214), '214');
  assert.equal(num(0), '0');
  assert.equal(reserveValue({ set: false }, 'Not set'), 'Not set');
  assert.equal(reserveValue({ set: true, current: 1960, max: null }, 'x'), '1,960');
  assert.equal(reserveValue({ set: true, current: 1960, max: 2400 }, 'x'), '1,960 / 2,400');
});

test('fromForm: empty, valid and invalid reserve text', () => {
  const now = d(2026, 12, 18, 12, 0);
  assert.deepEqual(fromForm('100', '10:00', now, rcfg, ''), { value: 100, at: d(2026, 12, 18, 10, 0) });
  assert.deepEqual(fromForm('100', '10:00', now, rcfg), { value: 100, at: d(2026, 12, 18, 10, 0) });
  assert.deepEqual(fromForm('100', '10:00', now, rcfg, ' 1960 '), { value: 100, at: d(2026, 12, 18, 10, 0), reserve: 1960 });
  assert.deepEqual(fromForm('100', '10:00', now, rcfg, '0').reserve, 0);
  for (const bad of ['-1', 'abc', '1.5', '2401', '12e3']) assert.equal(fromForm('100', '10:00', now, rcfg, bad), null, bad);
  assert.equal(fromForm('100', '10:00', now, ncfg, '100000').reserve, 100000);
  assert.equal(fromForm('100', '10:00', now, ncfg, '100001'), null);
  assert.deepEqual(fromForm('100', '10:00', now, resin, '999'), { value: 100, at: d(2026, 12, 18, 10, 0) }, 'a game without reserve ignores the field');
  assert.equal('reserve' in fromForm('100', '10:00', now, resin, '999'), false);
});

test('reserveSummary: a reserve typed at the cap is full since the reading time (Codex on #348)', () => {
  const e = { value: 100, at: d(2026, 12, 19, 12, 0), reserve: 2400 };
  const now = d(2026, 12, 19, 18, 0);
  const r = reserveSummary(e, now, rcfg);
  assert.equal(r.full, true);
  assert.equal(r.text, `Reserve full since ${format(e.at, now)}`);
  assert.notEqual(format(e.at, now), format(fullAt(e.value, e.at, rcfg), now), 'stamina fills later than the reading');
});

test('M39: stamina above the cap with a reserve reads "320 / 300", counts as full from at, and fromForm keeps it', () => {
  const at = d(2026, 12, 18, 12, 0);
  const cfg = { max: 300, minutes: 6, reserve: { name: 'Reserve', max: 2400, minutes: 18 } };
  const e = { value: 320, at, reserve: 500 };
  const s = summary(e, at + 60 * MIN, cfg);
  assert.equal(s.current, 320);
  assert.equal(s.max, 300);
  assert.equal(s.pct, 100);
  assert.equal(reserveStart(e, cfg), at);
  assert.equal(reserveNow(e, at + 36 * MIN, cfg), 502);
  assert.deepEqual(fromForm('320', '10:00', at, cfg, '500'), { value: 320, at: d(2026, 12, 18, 10, 0), reserve: 500 });
  assert.equal(fromForm('10000', '10:00', at, cfg, '500'), null);
  assert.equal(fromForm('320', '10:00', at, { max: 300, minutes: 6 }), null, 'no reserve: still rejected');
  assert.equal(current(320, at, at + 60 * MIN, { max: 300, minutes: 6 }), 300);
});

test('M39 model: 297 normal and 2398 reserve at 12:00 give normal full 12:18 and reserve full 12:54 (test config)', () => {
  const at = d(2026, 12, 18, 12, 0);
  const cfg = { max: 300, minutes: 6, reserve: { name: 'Reserve', max: 2400, minutes: 18 } };
  const e = { value: 297, at, reserve: 2398 };
  assert.equal(format(fullAt(297, at, cfg), at), 'Today 12:18');
  assert.equal(reserveStart(e, cfg), d(2026, 12, 18, 12, 18));
  assert.equal(reserveFullAt(e, cfg), d(2026, 12, 18, 12, 54));
  const s = summary(e, at, cfg);
  assert.equal(s.text, 'Full at Today 12:18');
  assert.equal(s.reserve.text, 'Reserve full Today 12:54 if you spend nothing');
  assert.equal(s.reserve.full, false);
});

test('canSubmit and openEdit: a disabled strip never saves and shows no open form', async () => {
  const { canSubmit, openEdit } = await import('../src/stamina.js');
  assert.equal(canSubmit(true, true), false);
  assert.equal(canSubmit(false, false), false);
  assert.equal(canSubmit(false, true), true);
  assert.equal(openEdit('genshin', true), null);
  assert.equal(openEdit('genshin', false), 'genshin');
});
