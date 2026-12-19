// Lett tilgjengelighet (docs/QA.md): søkefelt har et navn, og bjella sier om panelet er åpent og får fokus tilbake ved Esc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const inputs = (s) => [...s.matchAll(/<input\b[^]*?\/>/g)].map((m) => m[0]);

test('search fields have an accessible name, not only a placeholder', () => {
  for (const f of ['TopBar.jsx', 'pages/Characters.jsx', 'pages/Teams.jsx', 'pages/Settings.jsx']) {
    const found = inputs(src(f)).filter((t) => /placeholder="Search/.test(t));
    assert.ok(found.length > 0, `${f} has a search field`);
    for (const t of found) assert.match(t, /aria-label="[A-Z][^"]+"/, `${f}: ${t.slice(0, 60)}`);
  }
});

test('the bell tells if its panel is open and takes focus back on Escape', () => {
  const s = src('Bell.jsx');
  assert.match(s, /<button ref=\{button\} [^\n]*aria-expanded=\{open\}/);
  assert.match(s, /e\.key === 'Escape'\) \{ setOpen\(false\); button\.current\?\.focus\(\); \}/);
});

test('Edit layout moves focus to Done, so the keyboard does not start from the top', () => {
  assert.match(src('pages/Home.jsx'), /<button className="btn primary" autoFocus onClick=\{done\}>Done<\/button>/);
});
