// Render-test for Version-day mode (#93): hvilke deler som vises, og at Do first lenker til selve raden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const page = '../../src/pages/VersionDay.jsx';
const game = {
  id: 'genshin', pulls: { rate: 160 },
  patches: { open: '11:00 UTC+8', known: [['7.4', '2027-01-05', { maintenance: { start: '06:00', end: '11:00', confirmed: true }, compensation: 600 }]] },
};
const mod = { characters: [{ id: 'hu-tao', name: 'Hu Tao' }] };
const day = { version: '7.4', daysIn: 0, maintenanceEnd: Date.parse('2027-01-05T03:00:00Z'), estimated: false };
const banners = [{ version: '7.4', start: Date.parse('2027-01-05T03:00:00Z'), featured: ['hu_tao'] }];
const props = (o = {}) => ({ game, mod, day, owned: [], currency: 'primogems', hasPlan: false, state: { banners: { genshin: banners }, wishlist: { genshin: [] }, updateDay: {} }, ...o });
const view = (o) => render(page, props(o), 'VersionDayView');

test('an empty roster, wishlist and plan shows only the version line and Do first', async () => {
  const html = await view();
  assert.match(html, /Version 7\.4 is live/);
  assert.match(html, /Do first/);
  assert.doesNotMatch(html, />What is new for you</);
  assert.doesNotMatch(html, /Changes to your plan/);
});

test('Changes to your plan shows only when the plan has content', async () => {
  assert.match(await view({ hasPlan: true }), /Changes to your plan[\s\S]*3 more pulls/);
  assert.doesNotMatch(await view({ hasPlan: false }), /Changes to your plan/);
});

test('wishlist matches show even with an empty roster', async () => {
  const html = await view({ state: { banners: { genshin: banners }, wishlist: { genshin: ['hu-tao'] }, updateDay: {} } });
  assert.match(html, />What is new for you</);
  assert.match(html, /Hu Tao/);
  assert.match(html, /<span class="chip">Wishlist<\/span>/);
});

test('Do first is a text link and reaches the row through the focus key', async () => {
  const html = await view();
  assert.match(html, /<a class="text-btn vd-link" href="#\/game\/genshin\/versions\/update">/);
  const done = await view({ state: { banners: {}, wishlist: {}, updateDay: { genshin: { '7.4': { download: true } } } } });
  assert.match(done, /Claim maintenance compensation/);
});
