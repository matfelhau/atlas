import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { render } from './helpers/render.mjs';
import { snapDate } from '../src/compare.js';
import { endLabel } from '../src/events.js';
import { dateIn } from '../src/updateDay.js';
import { staleText } from '../src/scanFeed.js';
import { when } from '../src/scannerHealth.js';
import games from '../electron/games/index.cjs';
import { MONTHS, uiDate } from '../src/labels.js';

test('September is Sep in UI dates, timestamps and server-zone dates', () => {
  const day = +new Date(2026, 8, 8, 12);
  const utc = Date.UTC(2026, 8, 30, 23, 30);
  assert.equal(MONTHS[8], 'Sep');
  assert.equal(uiDate(day, { month: 'short' }), 'Sep');
  assert.equal(uiDate(day, { month: 'long' }), 'September');
  assert.equal(snapDate(day), '8 Sep 2026');
  assert.equal(staleText({ last: day }), 'Last read 8 Sep');
  assert.match(when(day), /^8 Sep.*12:00$/);
  assert.match(dateIn(utc, 'UTC'), /^Wed,? 30 Sep$/);
  assert.match(dateIn(utc, 'Asia/Tokyo'), /^Thu,? 1 Oct$/);
  assert.equal(endLabel(utc, 0, 'UTC'), 'Ends 30 Sep 23:30');
});

// Only check literal options inside this call, including those split across lines.
const directShortMonth = (source) =>
  /(?:\bDateTimeFormat|\.toLocale(?:Date)?String)\s*\([^);]*?\bmonth\b["']?\s*:\s*["']short["']/.test(source);

test('short month check detects multiline calls without matching unrelated formats', () => {
  for (const fn of ['new Intl.DateTimeFormat', 'day.toLocaleDateString', 'day.toLocaleString']) {
    assert.ok(directShortMonth(fn + '("en-GB", { month: "short" })'));
    assert.ok(directShortMonth(fn + "(\n  'en-GB', {\n    day: 'numeric',\n    month: 'short'\n  })"));
    for (const options of ['weekday: "short"', 'month: "numeric"', 'month: "long"', 'hour: "2-digit"']) {
      assert.ok(!directShortMonth(fn + '(undefined, { ' + options + ' }); uiDate(t, { month: "short" })'));
    }
  }
  assert.ok(!directShortMonth('amount.toLocaleString("en-GB")'));
});

test('UI short month formatters use the shared date formatter', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const offenders = readdirSync(src, { recursive: true })
    .filter((file) => /\.jsx?$/.test(file) && file !== 'labels.js')
    .filter((file) => directShortMonth(readFileSync(join(src, file), 'utf8')));
  assert.deepEqual(offenders, []);
});

test('compact game legends use registry short names, with full names in titles and as fallback', async () => {
  const list = [...games.filter((g) => ['hsr', 'zzz'].includes(g.id)), { id: 'x', name: 'Example', accent: '#ffffff' }];
  const html = await render('../../src/StackChart.jsx', { games: list, by: { hsr: 60000, zzz: 60000, x: 60000 } }, 'Legend');
  for (const g of list) {
    assert.ok(html.includes('title="' + g.name + '"'));
    assert.ok(html.includes((g.short || g.name) + '<b>1m</b>'));
  }
});
