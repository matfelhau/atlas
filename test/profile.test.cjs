// Felles profilvalidering (electron/profile.cjs) og lagring i store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../electron/profile.cjs');
const Store = require('../electron/store.cjs');

const GAMES = [{ id: 'genshin' }, { id: 'hsr', uidLength: [9, 9] }];
const OWNED = { genshin: ['furina', 'raiden', 'kazuha', 'nahida', 'bennett', 'xingqiu', 'xiangling', 'yelan'], hsr: ['kafka'] };

test('applyProfile: gyldig profil lagres, input endres ikke', () => {
  const before = { name: 'Old' };
  const snap = JSON.stringify(before);
  const r = P.applyProfile(before, GAMES, OWNED, {
    name: '  Aster ', avatar: { game: 'genshin', id: 'furina' }, banner: 'hsr',
    favourites: [{ game: 'genshin', id: 'raiden' }, { game: 'hsr', id: 'kafka' }], uids: { genshin: '712340981', hsr: '702118455' },
  });
  assert.deepEqual(r, {
    version: 1, name: 'Aster', avatar: { game: 'genshin', id: 'furina' }, banner: 'hsr',
    favourites: [{ game: 'genshin', id: 'raiden' }, { game: 'hsr', id: 'kafka' }], uids: { genshin: '712340981', hsr: '702118455' },
  });
  assert.equal(JSON.stringify(before), snap);
});

test('applyProfile: ikke-objekt gir null, tom verdi gir tom profil', () => {
  for (const v of [null, undefined, 'x', 5, [], true]) assert.equal(P.applyProfile({}, GAMES, OWNED, v), null);
  assert.equal(P.applyProfile({}, null, OWNED, {}), null);
  assert.deepEqual(P.applyProfile({ name: 'A' }, GAMES, OWNED, {}), P.emptyProfile());
});

test('navn: trimmes, kontrolltegn og doble mellomrom fjernes, maks lengde', () => {
  assert.equal(P.cleanName('  A\tB\n  C  '), 'A B C');
  assert.equal(P.cleanName('x'.repeat(100)).length, P.NAME_MAX);
  assert.equal(P.cleanName('  '), '');
  for (const v of [null, 5, {}, undefined]) assert.equal(P.cleanName(v), '');
  assert.equal(P.cleanName('😀'.repeat(30)), '😀'.repeat(P.NAME_MAX));
});

test('UID: bare sifre, 9–10 som standard, per-spill lengde, tom fjerner', () => {
  assert.equal(P.uidError({}, ''), null);
  assert.equal(P.uidError({}, '   '), null);
  assert.equal(P.uidError({}, undefined), null);
  assert.equal(P.uidError({}, '123456789'), null);
  assert.equal(P.uidError({}, '1234567890'), null);
  assert.equal(P.uidError({}, '12345678'), '9–10 digits');
  assert.equal(P.uidError({}, '12345678901'), '9–10 digits');
  assert.equal(P.uidError({}, '12345678a'), 'Digits only');
  assert.equal(P.uidError({}, '-12345678'), 'Digits only');
  assert.equal(P.uidError({ uidLength: [9, 9] }, '1234567890'), '9 digits');
  assert.equal(P.uidError({ uidLength: [5, 3] }, '12345'), '9–10 digits'); // ugyldig overstyring faller tilbake
});

test('applyProfile: ugyldige UID-er og ukjente spill droppes, andre beholdes', () => {
  const r = P.applyProfile({}, GAMES, OWNED, { uids: { genshin: '12345', hsr: '702118455', zzz: '123456789', x: 5 } });
  assert.deepEqual(r.uids, { hsr: '702118455' });
  assert.deepEqual(P.applyProfile({}, GAMES, OWNED, { uids: { hsr: '1234567890' } }).uids, {});
  assert.deepEqual(P.applyProfile({}, GAMES, OWNED, { uids: { genshin: ' 712340981 ' } }).uids, { genshin: '712340981' });
  assert.deepEqual(P.applyProfile({}, GAMES, OWNED, { uids: 'x' }).uids, {});
  assert.deepEqual(P.applyProfile({}, GAMES, OWNED, { uids: { genshin: 712340981 } }).uids, {}); // tall, ikke tekst
});

test('applyProfile: maks 6 favoritter, duplikater og ukjente/ikke-eide figurer droppes', () => {
  const all = ['furina', 'raiden', 'kazuha', 'nahida', 'bennett', 'xingqiu', 'xiangling'].map((id) => ({ game: 'genshin', id }));
  const r = P.applyProfile({}, GAMES, OWNED, { favourites: [all[0], all[0], { game: 'genshin', id: 'ghost' }, { game: 'zzz', id: 'x' }, null, 'x', ...all.slice(1)] });
  assert.deepEqual(r.favourites.map((f) => f.id), ['furina', 'raiden', 'kazuha', 'nahida', 'bennett', 'xingqiu']);
  assert.deepEqual(P.applyProfile({}, GAMES, OWNED, { favourites: 'x' }).favourites, []);
});

test('applyProfile: avatar må være eid, banner må være kjent spill', () => {
  assert.equal(P.applyProfile({}, GAMES, OWNED, { avatar: { game: 'genshin', id: 'ghost' } }).avatar, null);
  assert.equal(P.applyProfile({}, GAMES, OWNED, { avatar: { game: 'zzz', id: 'furina' } }).avatar, null);
  assert.equal(P.applyProfile({}, GAMES, {}, { avatar: { game: 'genshin', id: 'furina' } }).avatar, null);
  assert.equal(P.applyProfile({}, GAMES, OWNED, { avatar: 'furina' }).avatar, null);
  assert.equal(P.applyProfile({}, GAMES, OWNED, { banner: 'zzz' }).banner, null);
  assert.equal(P.applyProfile({}, GAMES, OWNED, { banner: 'genshin' }).banner, 'genshin');
});

test('readProfile: manglende, gammel eller skadet profil blir et komplett objekt', () => {
  for (const v of [undefined, null, {}, 'x', []]) assert.deepEqual(P.readProfile(v), P.emptyProfile());
  const r = P.readProfile({ name: 'A', favourites: 'x', uids: [] });
  assert.deepEqual([r.name, r.favourites, r.uids, r.version], ['A', [], {}, 1]);
});

test('store: gammel datafil uten profile laster, og profilen overlever lagre/last', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const a = new Store(dir);
  assert.deepEqual(a.data.profile, {});
  assert.deepEqual(P.readProfile(a.data.profile), P.emptyProfile());
  a.data.profile = P.applyProfile(a.data.profile, GAMES, OWNED, { name: 'Aster', avatar: { game: 'genshin', id: 'furina' }, uids: { genshin: '712340981' } });
  a.flush();
  const b = new Store(dir);
  assert.equal(b.data.profile.name, 'Aster');
  assert.deepEqual(b.data.profile.avatar, { game: 'genshin', id: 'furina' });
  assert.deepEqual(b.data.profile.uids, { genshin: '712340981' });
  assert.equal(b.data.profile.version, 1);
});
