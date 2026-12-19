import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeByTag, entryFor, entryStart, toggleTag, recentNotes, applyJournal, sessionKey, tagsFor, GENERIC_TAGS, MAX_NOTE } from '../src/journal.js';
import { features } from '../src/games/registry.js';

const H = 3_600_000;
const T0 = Date.UTC(2026, 11, 1);
const S = (start, hrs, extra = {}) => ({ game: 'genshin', start: T0 + start * H, end: T0 + (start + hrs) * H, ...extra });
const games = [{ id: 'genshin', tags: ['Story', 'Dailies'] }, { id: 'nte' }];
const key = (s) => sessionKey(s.game, s.start);

test('sessionKey is game:start', () => assert.equal(sessionKey('genshin', 5), 'genshin:5'));

test('tagsFor: game tags, else the generic list', () => {
  assert.deepEqual(tagsFor(games[0]), ['Story', 'Dailies']);
  assert.deepEqual(tagsFor(games[1]), GENERIC_TAGS);
  assert.deepEqual(tagsFor(null), GENERIC_TAGS);
});

test('timeByTag: sums per tag, splits multi-tag sessions, untagged last', () => {
  const a = S(0, 2), b = S(3, 1), c = S(5, 3);
  const j = { [key(a)]: { tags: ['Story'], note: '' }, [key(b)]: { tags: ['Story', 'Dailies'], note: '' } };
  assert.deepEqual(timeByTag([a, b, c], j, {}), [
    { tag: 'Story', ms: 2.5 * H }, { tag: 'Dailies', ms: 0.5 * H }, { tag: null, ms: 3 * H },
  ]);
});

test('timeByTag: empty, bad input and no journal', () => {
  assert.deepEqual(timeByTag([], {}, {}), []);
  assert.deepEqual(timeByTag(null, null), []);
  assert.deepEqual(timeByTag([null, { game: 'g', start: 5, end: 5 }, { game: 'g', start: 9, end: 2 }], {}, {}), []);
  assert.deepEqual(timeByTag([S(0, 1)], undefined, {}), [{ tag: null, ms: H }]);
});

test('timeByTag: only the part inside the range counts (day boundaries)', () => {
  const a = S(0, 4);
  const j = { [key(a)]: { tags: ['Story'], note: '' } };
  assert.deepEqual(timeByTag([a], j, { from: T0 + 3 * H, to: T0 + 10 * H }), [{ tag: 'Story', ms: H }]);
  assert.deepEqual(timeByTag([a], j, { from: T0 + 4 * H }), []);
  assert.deepEqual(timeByTag([a], j, { to: T0 + 2 * H }), [{ tag: 'Story', ms: 2 * H }]);
});

test('timeByTag: demo sessions are ignored, even with a matching journal key', () => {
  const d = S(0, 2, { demo: true });
  assert.deepEqual(timeByTag([d], { [key(d)]: { tags: ['Story'], note: 'x' } }, {}), []);
  assert.equal(entryFor({ [key(d)]: { tags: ['Story'], note: '' } }, d), null);
});

test('toggleTag adds and removes without mutating', () => {
  const e = { tags: ['Story'], note: 'n' };
  assert.deepEqual(toggleTag(e, 'Dailies'), { tags: ['Story', 'Dailies'], note: 'n' });
  assert.deepEqual(toggleTag(e, 'Story'), { tags: [], note: 'n' });
  assert.deepEqual(toggleTag(null, 'Story'), { tags: ['Story'], note: '' });
  assert.deepEqual(e, { tags: ['Story'], note: 'n' });
});

test('recentNotes: newest first, only sessions with a note', () => {
  const a = S(0, 1), b = S(30, 1), c = S(60, 1);
  const j = { [key(a)]: { tags: [], note: 'old' }, [key(b)]: { tags: ['Story'], note: '' }, [key(c)]: { tags: [], note: 'new' } };
  assert.deepEqual(recentNotes([a, b, c], j).map((n) => n.note), ['new', 'old']);
  assert.equal(recentNotes([a, b, c], j, 1).length, 1);
});

test('applyJournal: stores a clean entry, other entries untouched, input not mutated', () => {
  const s = S(0, 1);
  const all = { 'hsr:1': { tags: ['Story'], note: 'keep' } };
  const before = JSON.stringify(all);
  const r = applyJournal(all, games, [s], 'genshin', s.start, { tags: ['Story', 'Story', 'Nope', 7, 'Dailies'], note: '  two   words  ' });
  assert.deepEqual(r[key(s)], { tags: ['Story', 'Dailies'], note: 'two words' });
  assert.deepEqual(r['hsr:1'], all['hsr:1']);
  assert.equal(JSON.stringify(all), before);
});

test('applyJournal: note is capped, generic tags for games without tags', () => {
  const s = { game: 'nte', start: 10, end: 20 };
  const r = applyJournal({}, games, [s], 'nte', 10, { tags: ['Event', 'Story'], note: 'x'.repeat(500) });
  assert.equal(r['nte:10'].note.length, MAX_NOTE);
  assert.deepEqual(r['nte:10'].tags, ['Event', 'Story']);
});

test('applyJournal: empty or bad value removes the entry', () => {
  const s = S(0, 1);
  const all = { [key(s)]: { tags: ['Story'], note: '' }, other: { tags: ['Story'], note: '' } };
  for (const v of [{ tags: [], note: ' ' }, null, 'x', {}]) {
    const r = applyJournal(all, games, [s], 'genshin', s.start, v);
    assert.deepEqual(r, { other: all.other });
  }
});

test('applyJournal: unknown game, bad start, unknown or demo session give null', () => {
  const s = S(0, 1), d = S(5, 1, { demo: true });
  const v = { tags: ['Story'], note: '' };
  assert.equal(applyJournal({}, games, [s], 'nope', s.start, v), null);
  assert.equal(applyJournal({}, games, [s], 'genshin', NaN, v), null);
  assert.equal(applyJournal({}, games, [s], 'genshin', '5', v), null);
  assert.equal(applyJournal({}, games, [s], 'genshin', s.start + 1, v), null, 'no such session');
  assert.equal(applyJournal({}, games, [s, d], 'genshin', d.start, v), null, 'demo sessions are never saved');
  assert.equal(applyJournal({}, games, [{ ...s, game: 'hsr' }], 'genshin', s.start, v), null, 'session of another game');
  assert.equal(applyJournal({}, games, null, 'genshin', s.start, v), null);
});

test('journal tab is shown for games without a module, and for a missing module', () => {
  assert.deepEqual(features({ id: 'nte', features: ['journal'] }, {}), ['journal']);
  assert.deepEqual(features({ id: 'genshin', features: ['characters', 'journal'] }, {}), ['journal']);
  assert.deepEqual(features({ id: 'nte', features: [] }, {}), []);
});

test('emptyTagText: demo-only, untagged own sessions, nothing', async () => {
  const { emptyTagText } = await import('../src/journal.js');
  assert.match(emptyTagText([{ demo: true }, { demo: true }]), /^Demo sessions are not counted/);
  assert.equal(emptyTagText([{ demo: true }, { start: 1, end: 2 }]), 'Tag a session to see where the time went.');
  assert.equal(emptyTagText([]), 'Nothing to show yet.');
  assert.equal(emptyTagText(null), 'Nothing to show yet.');
});

test('a merged session finds the journal entry of a later part', () => {
  const later = { tags: ['Story'], note: 'part 2' };
  const merged = { game: 'genshin', start: 1000, end: 9000, starts: [5000] };
  assert.equal(entryFor({ [sessionKey('genshin', 5000)]: later }, merged), later);
  const first = { tags: [], note: 'part 1' };
  assert.equal(entryFor({ [sessionKey('genshin', 1000)]: first, [sessionKey('genshin', 5000)]: later }, merged), first);
  assert.equal(entryFor({}, merged), null);
  // lagring skal treffe delen som viste oppføringen
  assert.equal(entryStart({ [sessionKey('genshin', 5000)]: later }, merged), 5000);
  assert.equal(entryStart({}, merged), 1000);
  assert.equal(entryStart({ [sessionKey('genshin', 1000)]: first, [sessionKey('genshin', 5000)]: later }, merged), 1000);
});

// Korrigert spilletid (idé 154)
import { journalSessions } from '../src/journal.js';
import { cutSessions } from '../electron/away.cjs';
import { mergeSessions } from '../electron/sessionmerge.cjs';
{
  const M2 = 60_000;
  const rec = { game: 'genshin', start: T0, end: T0 + 150 * M2 };
  const away = { [`genshin:${T0}`]: [{ from: T0 + 40 * M2, to: T0 + 85 * M2 }] };
  const rows = (gap, extra = []) => journalSessions(mergeSessions(cutSessions([rec, ...extra], away), gap * M2), away);

  test('journalSessions: cut pieces give one row per recorded session', () => {
    const r = rows(15);
    assert.equal(r.length, 1);
    assert.deepEqual([r[0].start, r[0].end, r[0].played], [rec.start, rec.end, 105 * M2]);
    assert.deepEqual(r[0].away, away[`genshin:${T0}`]);
    assert.equal(rows(0).length, 1);
  });
  test('journalSessions: a piece joined with a following session still gives both rows', () => {
    const next = { game: 'genshin', start: rec.end + 5 * M2, end: rec.end + 35 * M2 };
    const r = rows(15, [next]);
    assert.deepEqual(r.map((s) => [s.start, s.end]), [[rec.start, rec.end], [next.start, next.end]]);
    assert.equal(r[1].played, undefined);
  });
  test('entryFor still finds the entry of a corrected session', () => {
    const [row] = rows(15);
    const j = { [sessionKey('genshin', T0)]: { tags: ['Story'], note: 'n' } };
    assert.deepEqual(entryFor(j, row), j[sessionKey('genshin', T0)]);
  });
  test('timeByTag counts only the played part of a corrected session', () => {
    const j = { [sessionKey('genshin', T0)]: { tags: ['Story'], note: '' } };
    const grouped = mergeSessions(cutSessions([rec], away), 15 * M2);
    assert.deepEqual(timeByTag(grouped, j, {}, away), [{ tag: 'Story', ms: 105 * M2 }]);
    assert.deepEqual(timeByTag(grouped, j, { from: T0 + 60 * M2 }, away), [{ tag: 'Story', ms: 65 * M2 }]);
    assert.deepEqual(timeByTag([rec], j, {}), [{ tag: 'Story', ms: 150 * M2 }]);
  });
}
