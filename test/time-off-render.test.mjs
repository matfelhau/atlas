import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
const view = props => render('../../src/TimeOff.jsx', { now: +new Date(2026,11,18), games: [], ...props }, 'TimeOffView');
test('widget controls, hints and current trip', async () => {
  const html = await view({});
  for (const s of ['widget','w-head','w-note','empty','No time off planned','btn small','Plan time off','Take today off']) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /primary/);
  assert.match(await view({ playedToday: true }), /already played/);
  assert.match(await view({ breaks: { rest: ['2026-12-18'] } }), /already a rest day/);
  assert.match(await view({ breaks: { rest: [11,12,13,14].map(d => '2026-12-'+d) } }), /All 4/);
  const active = await view({ breaks: { trips: [{ id:'a', name:'Trip', game:null, from:'2026-12-18', to:'2026-12-19' }] } });
  for (const s of ['kv-row','chip strong','Now','btn ghost small']) assert.ok(active.includes(s));
  for (const [from,to,msg] of [['12-18','01-18','31 days'],['12-10','12-18','7 days'],['12-14','12-17','today or later']]) {
    assert.ok((await view({ draft: { name:'Trip', from:'2026-'+from, to:(to.startsWith('01')?'2027-':'2026-')+to } })).includes(msg));
  }
});

test('the page uses main\'s playedToday, so a hidden game session disables Take today off', async () => {
  const page = state => render('../../src/TimeOff.jsx', { state }, 'default');
  const base = { games: [], sessions: [], playing: [], breaks: { rest: [], trips: [] }, settings: {} };
  const off = await page({ ...base, playedToday: true });
  assert.match(off, /already played/);
  assert.match(off, /<button[^>]*disabled[^>]*>Take today off/);
  assert.doesNotMatch(await page({ ...base, playedToday: false }), /already played/);
});
