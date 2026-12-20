import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { pageIssues } from '../scripts/qa/lib.mjs';

const { CHARACTERS, loadDetails } = await import('../src/games/genshin.js');
const data = await loadDetails();
const c = CHARACTERS.find(x => x.id === 'furina');
const id = data.characters[c.id].enka;
const dash = '<span class="muted" role="img" aria-label="Unknown">—</span>';

async function view(tab, build) {
  const builds = { chars: { [id]: { id, level: 90, ...build } } };
  const html = await render('../../src/pages/Character.jsx', {
    game: { id: 'genshin' }, c, tab, builds, owned: [c.id], data,
  }, 'CharacterView');
  const text = html.replace(/<[^>]+>/g, ' ');
  const hash = '#/game/genshin/characters/furina/' + tab;
  assert.deepEqual(pageIssues(hash, { hash, text, textLength: text.length }), []);
  return html;
}

test('level-only Furina has no assumed constellation count or locks after details load', async () => {
  const html = await view('constellations', {});
  assert.ok(html.includes('<div class="big muted">' + dash));
  assert.match(html, /cons-title.*aria-label="Unknown"/);
  assert.doesNotMatch(html, /Locked|sky-lock|of 6 unlocked|>C0</);
  assert.equal(html.match(/class="sky-node/g)?.length, 6);
  assert.doesNotMatch(await view('constellations', { cons: null, ascension: 3 }), /sky-lock|Locked|of 6 unlocked/);
});

test('unknown ascension gives a reason, neither a full shopping list nor a completed state', async () => {
  for (const build of [{}, { ascension: null, cons: 2 }]) {
    const html = await view('materials', build);
    const section = html.split('>Ascension ')[1].split('</section>')[0];
    assert.ok(section.includes(dash));
    assert.match(section, /Not recorded|not recorded|[Ss]hows after/);
    assert.doesNotMatch(section, /class="mat"|Fully ascended|From level 1|0 \/ 6/);
  }
});

test('About also distinguishes missing values from known zeroes', async () => {
  const html = await view('about', { cons: null, ascension: null });
  for (const name of ['Constellation', 'Ascension']) assert.ok(html.includes(name + '</span><span>' + dash));
  const zero = await view('about', { cons: 0, ascension: 0 });
  assert.match(zero, /Constellation<\/span><span>C0</);
  assert.match(zero, /Ascension<\/span><span>0 \/ 6</);
});

test('known zero keeps C0, the locks and costs, and a complete build stays complete', async () => {
  const zero = { level: 1, cons: 0, ascension: 0 };
  const cons = await view('constellations', zero);
  assert.match(cons, />C0</);
  assert.match(cons, /0 of 6 unlocked/);
  assert.equal(cons.match(/class="sky-lock"/g)?.length, 6);
  assert.match(await view('materials', zero), /Ascension .*0 \/ 6.*class="mat"/);
  const full = { cons: 6, ascension: 6, talents: [10, 13, 13] };
  const unlocked = await view('constellations', full);
  assert.match(unlocked, /6 of 6 unlocked/);
  assert.doesNotMatch(unlocked, /sky-lock|Locked/);
  assert.match(await view('materials', full), /Ascension .*6 \/ 6.*Fully ascended/);
});
