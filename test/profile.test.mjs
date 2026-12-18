// Rene profilhjelpere i src/profile.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topStats, milestones, toggleFavourite, isFavourite, ownedChars, withUid, profileView, findChar, applyProfile, FAVOURITES_MAX } from '../src/profile.js';

const H = 3600000;
const at = (d, h = 12) => new Date(2026, 2, d, h).getTime();
const ses = (game, d, hrs = 1) => ({ game, start: at(d), end: at(d) + hrs * H });

test('topStats: tom liste gir nuller', () => {
  assert.deepEqual(topStats([], {}), { hours: 0, games: 0, characters: 0, bestStreak: 0, daysPlayed: 0 });
  assert.deepEqual(topStats(undefined, undefined), { hours: 0, games: 0, characters: 0, bestStreak: 0, daysPlayed: 0 });
});

test('topStats: timer, spill, figurer, streak og dager', () => {
  const s = [ses('a', 1, 2), ses('a', 2), ses('b', 3), ses('a', 10)];
  const r = topStats(s, { a: ['x', 'y'], b: ['z'], c: 'bad' });
  assert.deepEqual(r, { hours: 5, games: 2, characters: 3, bestStreak: 3, daysPlayed: 4 });
});

test('topStats: negative økter teller ikke, og en økt over midnatt gir to dager', () => {
  const r = topStats([{ game: 'a', start: at(1, 23), end: at(2, 1) }, { game: 'a', start: 100, end: 50 }], {});
  assert.equal(r.hours, 2);
  assert.equal(r.bestStreak, 2);
});

test('milestones: tomt uten økter, ellers bare utregnede tall', () => {
  assert.deepEqual(milestones([]), []);
  const m = milestones([ses('a', 1, 4), ses('b', 5, 1)]);
  assert.deepEqual(m.map((x) => x.label), ['Next', 'Days played', 'Games tracked']);
  assert.deepEqual([m[0].value, m[0].note, m[1].value, m[2].value], ['10h', '5h to go', '2', '2']);
});

test('toggleFavourite: av/på, maks 6, ingen duplikater, endrer ikke input', () => {
  let l = [];
  for (let i = 0; i < 9; i++) l = toggleFavourite(l, 'g', 'c' + i);
  assert.equal(l.length, FAVOURITES_MAX);
  assert.equal(isFavourite(l, 'g', 'c0'), true);
  assert.equal(isFavourite(l, 'g', 'c8'), false);
  const snap = JSON.stringify(l);
  const off = toggleFavourite(l, 'g', 'c0');
  assert.equal(off.length, 5);
  assert.equal(JSON.stringify(l), snap);
  assert.equal(toggleFavourite(off, 'h', 'c0').length, 6); // samme id i annet spill er en annen figur
  assert.deepEqual(toggleFavourite(undefined, 'g', 'a'), [{ game: 'g', id: 'a' }]);
});

test('ownedChars: bare eide, per spill, tåler manglende eierliste', () => {
  const groups = [{ game: { id: 'g' }, characters: [{ id: 'a', name: 'A', icon: 'a.png' }, { id: 'b', name: 'B', remote: 'b.png' }] }, { game: { id: 'h' }, characters: [{ id: 'a', name: 'A2' }] }];
  assert.deepEqual(ownedChars(groups, { g: ['b'] }).map((c) => [c.game, c.id, c.icon]), [['g', 'b', 'b.png']]);
  assert.deepEqual(ownedChars(groups, undefined), []);
  assert.deepEqual(ownedChars([], { g: ['a'] }), []);
});

test('withUid: setter og fjerner uten å endre utkastet', () => {
  const d = { uids: { g: '123456789' } };
  assert.deepEqual(withUid(d, 'h', '987654321').uids, { g: '123456789', h: '987654321' });
  assert.deepEqual(withUid(d, 'g', '  ').uids, {});
  assert.deepEqual(d.uids, { g: '123456789' });
  assert.deepEqual(withUid({}, 'g', '1').uids, { g: '1' });
});

test('profileView: standardnavn, ukjente figurer og spill hoppes over', () => {
  const mods = (id) => (id === 'g' ? { find: (c) => (c === 'a' ? { id: 'a', name: 'A' } : null) } : null);
  const games = [{ id: 'g', art: 'x.webp' }];
  const v = profileView({ name: '', avatar: { game: 'g', id: 'a' }, banner: 'g', favourites: [{ game: 'g', id: 'a' }, { game: 'g', id: 'gone' }, { game: 'zz', id: 'a' }] }, games, mods);
  assert.equal(v.name, 'Player');
  assert.equal(v.avatar.name, 'A');
  assert.equal(v.banner.id, 'g');
  assert.equal(v.favourites.length, 1);
  const e = profileView(undefined, games, mods);
  assert.deepEqual([e.avatar, e.banner, e.favourites, e.uids], [null, null, [], {}]);
  assert.equal(findChar(null, mods), null);
});

test('applyProfile i renderer er samme som i main', () => {
  const r = applyProfile({}, [{ id: 'g' }], { g: ['a'] }, { name: 'X', favourites: [{ game: 'g', id: 'a' }, { game: 'g', id: 'b' }] });
  assert.deepEqual(r.favourites, [{ game: 'g', id: 'a' }]);
});
