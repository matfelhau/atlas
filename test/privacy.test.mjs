import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, LEVELS, defaultPrivacy, privacyOk, normalize, withLevel, canSee, hiddenReason, localData, preview, summary } from '../src/privacy.js';

const NOW = new Date(2026, 5, 10, 12).getTime();
const HOUR = 3_600_000;
const games = [{ id: 'genshin', name: 'Genshin Impact' }, { id: 'hsr', name: 'Honkai: Star Rail' }];

test('defaults are nobody for every item', () => {
  assert.deepEqual(ITEMS, ['status', 'playtime', 'roster', 'uid']);
  assert.deepEqual(defaultPrivacy(), { status: 'nobody', playtime: 'nobody', roster: 'nobody', uid: 'nobody' });
  assert.equal(privacyOk(defaultPrivacy()), true);
  assert.equal(summary(defaultPrivacy()), 'Nothing is shared');
});

test('default means nobody sees anything, whoever looks', () => {
  for (const v of ['friend', 'group', 'stranger']) for (const i of ITEMS) assert.equal(canSee(defaultPrivacy(), i, v), false);
});

test('friends level shows to a friend only, groups level to a group member only', () => {
  const p = { status: 'friends', playtime: 'groups', roster: 'friends', uid: 'nobody' };
  assert.equal(canSee(p, 'status', 'friend'), true);
  assert.equal(canSee(p, 'status', 'group'), false);
  assert.equal(canSee(p, 'playtime', 'group'), true);
  assert.equal(canSee(p, 'playtime', 'friend'), false);
  assert.equal(canSee(p, 'uid', 'friend'), false);
  assert.equal(canSee(p, 'uid', 'group'), false);
  for (const i of ITEMS) assert.equal(canSee(p, i, 'stranger'), false);
  assert.equal(summary(p), '3 of 4 items shared');
});

test('invalid values and viewers never reveal anything', () => {
  assert.equal(canSee({ status: 'everyone' }, 'status', 'friend'), false);
  assert.equal(canSee(null, 'status', 'friend'), false);
  assert.equal(canSee({ status: 'friends' }, 'status', 'admin'), false);
  assert.equal(canSee({ status: 'friends' }, 'bogus', 'friend'), false);
  assert.equal(canSee({ status: 'friends' }, 'status', undefined), false);
});

test('validation: exact keys, known levels only', () => {
  assert.equal(privacyOk({ ...defaultPrivacy(), status: 'friends' }), true);
  for (const bad of [null, [], 'nobody', {}, { status: 'nobody' }, { ...defaultPrivacy(), status: 'public' }, { ...defaultPrivacy(), extra: 'nobody' }, { ...defaultPrivacy(), uid: 1 }]) assert.equal(privacyOk(bad), false);
});

test('normalize fills and repairs, drops unknown keys', () => {
  assert.deepEqual(normalize(undefined), defaultPrivacy());
  assert.deepEqual(normalize({ status: 'friends', playtime: 'loud', junk: 'friends' }), { ...defaultPrivacy(), status: 'friends' });
  assert.deepEqual(normalize([]), defaultPrivacy());
});

test('withLevel changes one item and rejects bad input', () => {
  const p = withLevel(defaultPrivacy(), 'roster', 'groups');
  assert.deepEqual(p, { ...defaultPrivacy(), roster: 'groups' });
  assert.equal(withLevel(p, 'roster', 'public'), null);
  assert.equal(withLevel(p, 'nope', 'friends'), null);
  assert.equal(withLevel(null, 'uid', 'friends').uid, 'friends');
  for (const l of LEVELS) assert.equal(withLevel(defaultPrivacy(), 'status', l).status, l);
});

test('hidden reasons explain why', () => {
  const p = { status: 'groups', playtime: 'friends', roster: 'nobody', uid: 'nobody' };
  assert.equal(hiddenReason(p, 'status', 'friend'), 'Hidden · only groups');
  assert.equal(hiddenReason(p, 'playtime', 'group'), 'Hidden · only friends');
  assert.equal(hiddenReason(p, 'roster', 'friend'), 'Hidden');
  assert.equal(hiddenReason(p, 'status', 'group'), null);
});

test('localData takes real data and leaves missing data as null', () => {
  const d = localData({ games, playing: ['hsr', 'gone'], sessions: [{ game: 'genshin', start: NOW - 2 * HOUR, end: NOW - HOUR }], owned: { genshin: ['a', 'b'], hsr: [] }, uids: { genshin: ' 123456789 ', hsr: '' } }, NOW);
  assert.deepEqual(d.playing, ['Honkai: Star Rail']);
  assert.equal(d.playMs, HOUR);
  assert.equal(d.roster, 2);
  assert.deepEqual(d.uids, [{ game: 'Genshin Impact', uid: '123456789' }]);
  const none = localData({}, NOW);
  assert.deepEqual(none, { playing: [], playMs: null, roster: null, uids: null });
  assert.equal(localData({ owned: null, uids: 5, sessions: null }, NOW).uids, null);
});

test('preview for a friend only shows what friends may see', () => {
  const p = { status: 'friends', playtime: 'groups', roster: 'friends', uid: 'nobody' };
  const data = { playing: ['Genshin Impact'], playMs: 5 * HOUR, roster: 12, uids: [{ game: 'Genshin Impact', uid: '123456789' }] };
  const rows = preview(p, 'friend', data);
  assert.deepEqual(rows.map((r) => [r.id, r.shown, r.value]), [
    ['status', true, 'Playing Genshin Impact'],
    ['playtime', false, 'Hidden · only groups'],
    ['roster', true, '12 characters'],
    ['uid', false, 'Hidden'],
  ]);
  assert.equal(preview(p, 'group', data).find((r) => r.id === 'playtime').value, '5.0h this week');
  assert.ok(preview(p, 'stranger', data).every((r) => !r.shown));
});

test('preview never leaks hidden values into the text', () => {
  const rows = preview(defaultPrivacy(), 'friend', { playing: ['Secret'], playMs: HOUR, roster: 3, uids: [{ game: 'g', uid: '999999999' }] });
  assert.ok(rows.every((r) => !r.shown && !/Secret|999999999|3 char/.test(r.value)));
});

test('preview with missing data says so instead of inventing', () => {
  const all = { status: 'friends', playtime: 'friends', roster: 'friends', uid: 'friends' };
  assert.deepEqual(preview(all, 'friend', {}).map((r) => r.value), ['No data yet', 'No data yet', 'No data yet', 'No data yet']);
  assert.deepEqual(preview(all, 'friend', null).map((r) => r.value), ['No data yet', 'No data yet', 'No data yet', 'No data yet']);
  assert.equal(preview(all, 'friend', { playing: [] })[0].value, 'Not playing');
  assert.equal(preview(all, 'friend', { roster: 1 }).find((r) => r.id === 'roster').value, '1 character');
  assert.equal(preview(all, 'friend', { roster: 0, playMs: -5 }).find((r) => r.id === 'roster').value, 'No data yet');
  assert.equal(preview(all, 'friend', { playMs: -5 }).find((r) => r.id === 'playtime').value, 'No data yet');
});
