import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';
import { createTargetSync } from '../src/firstClear.js';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window();
globalThis.window = win;
globalThis.document = win.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { FirstClearView } = await import('../src/pages/FirstClear.jsx');

const target = id => ({ id, name: id, attempts: [] });
const slots = [{ key: 'one', label: 'First' }, { key: 'two', label: 'Second' }];

async function setup(t, ids) {
  const el = document.createElement('div');
  const root = createRoot(el);
  t.after(() => act(async () => root.unmount()));
  let state = { games: [{ id: 'g', firstClearSlots: ['one', 'two'] }],
    endgameLog: { g: { runs: [], targets: ids.map(target) } } };
  let reply;
  const sync = createTargetSync(() => new Promise(resolve => { reply = resolve; }), update => {
    state = update(state);
    render();
  });
  function render() {
    root.render(createElement(FirstClearView, {
      targets: state.endgameLog.g.targets, slots, onAction: value => sync(state, 'g', value),
    }));
  }
  await act(async () => render());
  const input = label => el.querySelector('[aria-label="' + label + '"]');
  const button = label => [...el.querySelectorAll('button')].find(b => b.textContent === label);
  const click = label => act(async () => {
    if (label === 'Save') el.querySelector('form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    else button(label).click();
  });
  const type = (value, label = 'Attempt note') => act(async () => {
    const field = input(label);
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(field, value);
    field.dispatchEvent(new win.Event('input', { bubbles: true }));
  });
  const pick = id => act(async () => {
    const select = el.querySelector('select');
    select.value = id;
    select.dispatchEvent(new win.Event('change', { bubbles: true }));
  });
  const check = (note, slot) => {
    assert.equal(input('Attempt note').value, note);
    assert.equal(button(slot).getAttribute('aria-pressed'), 'true');
  };
  const waitingForId = () => {
    assert.equal(!!input('Attempt note'), false);
    assert.equal(!!button('Second'), false);
    assert.equal(!!button('Remove target'), false);
  };
  const assignId = () => act(async () => {
    const targets = state.endgameLog.g.targets;
    const temp = targets.at(-1);
    const permanent = { ...target('t' + (Number(temp.id.slice(1)) + 25)), name: temp.name };
    state.endgameLog.g.targets = [...targets.slice(0, -1), permanent];
    render();
  });
  const answer = ok => act(async () => { reply(ok); });
  const replace = ids => act(async () => {
    state.endgameLog.g.targets = ids.map(target);
    render();
  });
  await click('Second');
  await type('Keep this');
  check('Keep this', 'Second');
  return { click, type, pick, check, answer, replace, assignId, waitingForId };
}

test('a refused optimistic add restores the original note and slot', async t => {
  const ui = await setup(t, ['t1']);
  await ui.click('Add target');
  await ui.type('New boss', 'Boss or challenge name');
  await ui.click('Save');
  ui.waitingForId();
  await ui.answer(false);
  ui.check('Keep this', 'Second');
});

test('switching away from a refused win preserves both drafts independently', async t => {
  const ui = await setup(t, ['t1', 't2']);
  await ui.click('Log win');
  await ui.pick('t1');
  await ui.type('Other');
  await ui.answer(false);
  await ui.pick('t2');
  ui.check('Keep this', 'Second');
  await ui.pick('t1');
  ui.check('Other', 'First');
});

test('late success only clears the submitted draft, including across target switches', async t => {
  const ui = await setup(t, ['t1', 't2']);
  await ui.click('Log failed attempt');
  await ui.type('Updated');
  await ui.pick('t1');
  await ui.type('Other');
  await ui.answer(true);
  await ui.pick('t2');
  ui.check('Updated', 'Second');
  await ui.click('Log failed attempt');
  await ui.pick('t1');
  await ui.answer(true);
  ui.check('Other', 'First');
  await ui.pick('t2');
  ui.check('', 'Second');
});

test('a refused removal keeps the draft but a confirmed deletion retires the ID', async t => {
  const ui = await setup(t, ['t1']);
  await ui.click('Remove target');
  await ui.answer(false);
  ui.check('Keep this', 'Second');
  await ui.click('Remove target');
  await ui.answer(true);
  await ui.replace(['t1']);
  ui.check('', 'First');
});

for (const replyFirst of [true, false]) {
  test('no edits against temporary IDs when main assigns the ID ' + (replyFirst ? 'after' : 'before') + ' the IPC reply', async t => {
    const ui = await setup(t, ['t1']);
    await ui.click('Add target');
    await ui.type('New boss', 'Boss or challenge name');
    await ui.click('Save');
    ui.waitingForId();
    if (replyFirst) {
      await ui.answer(true);
      ui.waitingForId();
    }
    await ui.assignId();
    ui.check('', 'First');
    await ui.click('Second');
    await ui.type('New note');
    if (!replyFirst) await ui.answer(true);
    ui.check('New note', 'Second');
    await ui.pick('t1');
    ui.check('Keep this', 'Second');
  });
}
