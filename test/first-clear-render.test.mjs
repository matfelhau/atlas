import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const fail = { at: 100, won: false, team: ['a','b'], note: 'Test note' };
const win = { ...fail, won: true, team: ['a','c'] };
const target = (attempts, id = 't1') => ({ id, name: 'Goal ' + id, attempts });
const view = (targets, props = {}) => render('../../src/pages/FirstClear.jsx', {
  targets, slots: [{ key:'one', label:'One' }], find: id => ({ name:id.toUpperCase(), icon:'mock.png' }), ...props,
}, 'FirstClearView');

test('attempt note survives refusal and a rejected write, and clears only on success', async () => {
  const { submitAttempt } = await import('../src/pages/FirstClear.jsx');
  let draft = { note: 'Keep this' };
  const setDraft = update => { draft = update(draft); };
  const attempt = { id: 't1', won: false, slot: 'one' };
  await submitAttempt(() => Promise.resolve(false), attempt, draft, setDraft);
  assert.equal(draft.note, 'Keep this');
  await submitAttempt(() => Promise.reject(new Error('offline')), attempt, draft, setDraft);
  assert.equal(draft.note, 'Keep this');
  let sent;
  await submitAttempt(value => { sent = value; return true; }, attempt, draft, setDraft);
  assert.deepEqual(sent, { attempt: { ...attempt, note: 'Keep this' } });
  assert.equal(draft.note, '');
});

test('late success preserves a newer note even when the same words were retyped', async () => {
  const { submitAttempt } = await import('../src/pages/FirstClear.jsx');
  for (const note of ['Second note', 'First note']) {
    let draft = { note: 'First note' };
    let resolve;
    const reply = new Promise(done => { resolve = done; });
    const pending = submitAttempt(() => reply, { id: 't1', won: false, slot: 'one' }, draft, update => { draft = update(draft); });
    assert.equal(draft.note, 'First note');
    draft = { note };
    resolve(true);
    await pending;
    assert.equal(draft.note, note);
  }
});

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

test('Endgame embeds First clear for games with team slots only', async () => {
  const page = '../../src/pages/Endgame.jsx';
  const props = { game: { id: 'test' }, mod: {}, targets: [target([])] };
  assert.doesNotMatch(await render(page, props), /First clear/);
  props.mod.teams = { groups: [{ title: 'Trial', slots: [{ key: 'test' }] }] };
  assert.match(await render(page, props), /First clear.*Goal t1.*Trial.*Log win/);
});

test('the Results widget precedes First clear and missing portraits use the shared empty placeholder', async () => {
  const game = (await import('../electron/games/genshin.cjs')).default;
  const { ENDGAME } = await import('../src/games/genshin-endgame.js');
  const { TEAMS } = await import('../src/games/genshin-teams.js');
  const mod = { teams: TEAMS, endgame: ENDGAME, find: () => null };
  const html = await render('../../src/pages/Endgame.jsx', { game, mod, targets: [target([fail])] });
  assert.match(html, /Results.*First clear.*class="sf-chars".*class="ph" title="a"><\/span>/);
});
