// Copy builds skal bruke builds nøklet på karakter (buildsByChar), slik at kjente builds ikke blir "Unknown".
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildsByChar, rosterRows } from '../src/roster.js';
import { copyBuildsText } from '../src/multiselect.js';

const chars = [{ id: 'furina', name: 'Furina', element: 'Hydro', rarity: 5 }, { id: 'amber', name: 'Amber', rarity: 4 }];
const details = { furina: { enka: 10000089 } };
const builds = { chars: { 10000089: { level: 80, cons: 2, talents: [6, 7, 8], scanned: 1 } } };

test('copyBuildsText shows a known build (Lv. 80, C2, talents 6/7/8) and Unknown only without a build', () => {
  const text = copyBuildsText(['furina', 'amber'], chars, builds, (c) => details[c.id]);
  assert.equal(text, 'Furina: Lv. 80, C2, talents 6/7/8\nAmber: Unknown');
  // Gammel regning: rå builds ({ chars }) slått opp på spillets id gir ingenting.
  const old = rosterRows(chars, builds, { enkaOf: (c) => details[c.id]?.enka });
  assert.equal(old.length, 0);
  assert.equal(rosterRows(chars, buildsByChar(chars, builds, (c) => details[c.id]), { enkaOf: (c) => c.id }).length, 1);
});

test('Characters.jsx copies builds through copyBuildsText (buildsByChar), not raw builds', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/pages/Characters.jsx', import.meta.url), 'utf8');
  assert.match(src, /copyBuildsText\(orderedIds, CHARACTERS, builds,/);
  assert.doesNotMatch(src, /rosterRows\(CHARACTERS, builds/);
});
