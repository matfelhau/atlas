import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { mergeSessions, gapMs } from '../electron/sessionmerge.cjs';
import * as journal from '../src/journal.js';

const game = { id: 'nte' };
const minute = 60_000;
const start = Date.now() - 60 * minute;
const a = { game: game.id, start, end: start + 10 * minute };
const b = { game: game.id, start: start + 15 * minute, end: start + 25 * minute };
const ka = journal.sessionKey(a.game, a.start);
const kb = journal.sessionKey(b.game, b.start);
const entries = { [ka]: { tags: ['Story'], note: 'First note' }, [kb]: { tags: ['Event'], note: 'Second note' } };

test('a chain preserves each original end, even when a shorter session overlaps', () => {
  const nested = { game: a.game, start: a.start + minute, end: a.start + 2 * minute };
  const grouped = mergeSessions([b, nested, a], gapMs());
  assert.equal(grouped.length, 1);
  assert.deepEqual(journal.journalSessions(grouped), [a, nested, b]);
  assert.equal(grouped[0].end, b.end);
  const demo = mergeSessions([a, b].map(s => ({ ...s, demo: true })), gapMs());
  assert.deepEqual(journal.recentNotes(demo, entries), []);
  assert.deepEqual(journal.timeByTag(demo, entries), []);
  assert.ok(journal.journalSessions(demo).every(s => s.demo));
});

for (const gap of [undefined, 0]) {
  const mode = gap === 0 ? 'joining off' : 'default joining';
  const sessions = mergeSessions([a, b], gapMs(gap));
  test(mode + ': both notes retain their keys and timestamps', () => {
    assert.equal(sessions.length, gap === 0 ? 2 : 1);
    assert.deepEqual(journal.recentNotes(sessions, entries), [
      { key: kb, start: b.start, note: 'Second note' },
      { key: ka, start: a.start, note: 'First note' },
    ]);
  });

  test(mode + ': time by tag excludes the break and clips each original interval', () => {
    assert.deepEqual(journal.timeByTag(sessions, entries), [
      { tag: 'Event', ms: 10 * minute }, { tag: 'Story', ms: 10 * minute },
    ]);
    assert.deepEqual(journal.timeByTag(sessions, entries, { from: a.end, to: b.start }), []);
    assert.deepEqual(journal.timeByTag(sessions, { [kb]: entries[kb] }, { from: a.end - minute }), [
      { tag: 'Event', ms: 10 * minute }, { tag: null, ms: minute },
    ]);
  });

  test(mode + ': Journal shows two editable rows and editing or clearing one leaves the other alone', async () => {
    const html = await render('../../src/pages/Journal.jsx', { game, sessions, journal: entries });
    assert.equal(html.match(/>Edit<\/button>/g)?.length, 2);
    const rows = journal.journalSessions(sessions);
    assert.deepEqual(rows, [a, b]);
    const edit = journal.applyJournal(entries, [game], [a, b], game.id, journal.entryStart(entries, rows[1]), { note: 'Changed' });
    assert.deepEqual(edit[ka], entries[ka]);
    assert.equal(edit[kb].note, 'Changed');
    const cleared = journal.applyJournal(edit, [game], [a, b], game.id, journal.entryStart(edit, rows[0]), null);
    assert.deepEqual(cleared, { [kb]: edit[kb] });
    assert.equal(journal.entryStart(cleared, rows[0]), a.start);
  });
}
