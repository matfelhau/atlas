// Render-test for Correct play time (#154): panelet bruker de delte klassene fra docs/specs/154.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Journal.jsx';
const local = (h, m = 0) => new Date(2026, 11, 17, h, m).getTime();
const M = 60_000;
const s = { game: 'genshin', start: local(17, 40), end: local(20, 10), away: [], played: 150 * M };
const props = { s, rows: [s], onSave() {}, onCancel() {}, onRemove() {} };

test('panel is a widget with w-head, w-note, kpis and exactly one primary button', async () => {
  const html = await render(page, props, 'CorrectPanel');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'statbar', 'kpis', 'stat', 'big', 'label', 'search', 'meter', 'btn', 'primary']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/btn primary/g) || []).length, 1);
  assert.match(html, /<span class="w-note">[^<]*17:40 to 20:10<\/span>/);
  assert.match(html, /type="time"/);
  for (const t of ['Away from', 'Away to', 'This session', 'Week of', 'Save correction', 'Cancel', 'The recorded session, tags and note are kept\. You can remove the correction later\.']) assert.ok(html.includes(t), t);
  assert.equal(/[+▲]/.test(html.replace(/<[^>]*>/g, '')), false, 'no plus or arrow in text');
});

test('no Was chip and no Remove button before a time is picked', async () => {
  const html = await render(page, props, 'CorrectPanel');
  assert.equal(html.includes('Was '), false);
  assert.equal(html.includes('Remove correction'), false);
  assert.match(html, /<div class="big">2h 30m<\/div>/);
});

test('18:20 to 19:05 shows 1h 45m with Was 2h 30m, and day and week 45 minutes lower', async () => {
  const html = await render(page, { ...props, initial: { from: '18:20', to: '19:05' } }, 'CorrectPanel');
  assert.match(html, /<div class="big">1h 45m<\/div>/);
  assert.equal((html.match(/<span class="chip">Was 2h 30m<\/span>/g) || []).length, 3, 'session, day and week each have a Was chip');
  assert.match(html, /class="away"/);
});

test('errors show their text and nothing can be saved', async () => {
  const cases = [
    [{ from: '19:10', to: '18:30' }, 'The end must be after the start.'],
    [{ from: '18:00', to: '23:00' }, 'Pick a time inside the session.'],
    [{ from: '17:40', to: '20:10' }, 'At least one minute of play must remain.'],
  ];
  for (const [initial, text] of cases) {
    const html = await render(page, { ...props, initial }, 'CorrectPanel');
    assert.ok(html.includes(text), text);
    assert.match(html, /<button class="btn primary small" disabled=""/);
    assert.equal(html.includes('Was '), false);
  }
});

test('a corrected session has Remove correction, and the row shows Corrected, the away text and the played time', async () => {
  const corrected = { ...s, away: [{ from: local(18, 20), to: local(19, 5) }], played: 105 * M };
  const panel = await render(page, { ...props, s: corrected, rows: [corrected] }, 'CorrectPanel');
  assert.match(panel, /<button class="btn ghost small">Remove correction<\/button>/);
  assert.ok(panel.indexOf('Save correction') < panel.indexOf('Cancel') && panel.indexOf('Cancel') < panel.indexOf('Remove correction'));
  const html = await render(page, { game: { id: 'genshin' }, sessions: [{ ...s, ...corrected }], journal: {}, away: {}, setJournal() {}, setAway() {} }, 'default');
  assert.match(html, /<span class="chip strong">Corrected<\/span>/);
  assert.match(html, /Away 18:20 to 19:05/);
  assert.match(html, /<b class="jr-len">1h 45m<\/b>/);
});

test('demo rows have no tag or correction button', async () => {
  const demo = { game: 'genshin', start: local(17, 40), end: local(20, 10), demo: true };
  const html = await render(page, { game: { id: 'genshin' }, sessions: [demo], journal: {}, away: {}, setJournal() {}, setAway() {} }, 'default');
  assert.equal(html.includes('Correct play time'), false);
  assert.equal(html.includes('jr-add'), false);
});
