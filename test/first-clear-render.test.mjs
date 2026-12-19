import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const fail = { at: 100, won: false, team: ['a','b'], note: 'Test note' };
const win = { ...fail, won: true, team: ['a','c'] };
const target = (attempts, id = 't1') => ({ id, name: 'Goal ' + id, attempts });
const view = (targets, props = {}) => render('../../src/pages/FirstClear.jsx', {
  targets, slots: [{ key:'one', label:'One' }], find: id => ({ name:id.toUpperCase(), icon:'mock.png' }), ...props,
}, 'FirstClearView');

test('empty widget, add form and open target', async () => {
  const empty = await view([]);
  assert.match(empty, /class="widget".*class="w-head".*class="w-note".*class="empty".*Add target/);
  assert.equal(empty.match(/<button/g).length, 1);
  assert.match(await view([], { form: { adding:true } }), /Boss or challenge name.*Save.*Cancel/);
  const open = await view([target([])]);
  assert.match(open, /No attempts logged yet.*chip on.*aria-pressed="true".*Log failed attempt.*Log win/);
  assert.doesNotMatch(open, /<select|btn primary|Undo last/);
  assert.match(await view([target([{ ...fail, team: [] }])]), /Unknown.*Test note.*chip">Failed/);
});

test('newest by default, compare one swap, first try, caps', async () => {
  const goals = [target([win]),target([...Array(6).fill(fail),win],'t2')];
  const html = await view(goals);
  assert.match(html, /select class="btn".*kpis.*1 character.*Changed.*Attempt 6.*sf-chars.*title="A".*chip">Failed.*Attempt 7.*chip up">First clear.*In: C. Out: B./);
  assert.doesNotMatch(html, /Log win|Log failed|btn primary|chip down/);
  const first = await view(goals, { picked:'t1' });
  assert.match(first, /Cleared on the first logged attempt/);
  assert.doesNotMatch(first, /Changed/);
  const capped = await view(Array.from({length:20},(_,i)=>target(Array(200).fill(fail),'t'+i)));
  assert.doesNotMatch(capped, /Add target|Log failed|Log win/);
  assert.match(capped, /Undo last attempt/);
});
