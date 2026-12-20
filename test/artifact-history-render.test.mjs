import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import demo from '../electron/demo.cjs';
import G from '../electron/gear.cjs';
import * as gear from '../src/gear.js';

const page = '../../src/pages/GearArtifacts.jsx';
const nameOf = id => id.toUpperCase();
const show = props => render(page, { nameOf, ...props }, 'UpgradeHistory');
const game = { id: 'genshin', features: ['gear'] };
const games = [game];
const last = demo.gearLast();
const follow = { follow: last.relic, char: last.char };

test('history messages, newest signature, wearer change and cap', () => {
  const [a, b] = demo.gearTracked();
  assert.equal(gear.followState(last.relic, []), 'free');
  assert.equal(gear.followState(last.relic, Array(20).fill(b)), 'full');
  assert.equal(gear.followState({ ...a.base, ...a.snaps.at(-1) }, [a]), 'following');
  assert.match(gear.trackedTitle({ ...a, base: { ...a.base, setName: null } }), /^Unknown set /);
  assert.deepEqual(gear.wearerLines(a, nameOf), { now: nameOf(a.wearers[1].char),
    earlier: [{ name: nameOf(a.wearers[0].char), until: a.wearers[0].last }] });
  assert.deepEqual(gear.wearerLines({ wearers: [{ char: null }] }, nameOf), { now: 'Not equipped', earlier: [] });
  assert.equal(gear.pendingText(b, nameOf), 'Read at level ' + b.pending.relic.level + ' on ' + nameOf(b.pending.char) + '. Is this the same piece?');
  assert.equal(gear.pendingText({ ...b, pending: { ...b.pending, char: null } }), 'Read at level ' + b.pending.relic.level + '. Is this the same piece?');
});

test('empty view and history without scanner or character details', async () => {
  const html = await render(page, { view: 'history', game, tracked: [] });
  assert.match(html, /No artifact followed yet/);
  assert.match(html, /href="#\/game\/genshin\/gear\/artifacts">Open artifacts/);
  assert.equal(html.match(/class="btn/g).length, 1);
});

test('selection, missed roll, pending and inline removal', async () => {
  const tracked = demo.gearTracked();
  const html = await show({ tracked });
  for (const text of ['2 of 20', 'chip down">Check', 'row-btn', 'aria-pressed="true"', 'roster-wrap flat', 'chip strong',
    'Level 16 was not read. Its roll stays unknown.', 'Unknown', 'None', 'Worn by ', 'Seen on ', 'Stop following']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /\+|btn primary|Remove this history/);
  assert.doesNotMatch(html.split('Level 20</td>').at(-1), /chip strong/);
  const second = await show({ tracked, picked: tracked[1].id });
  for (const text of ['Same piece', 'Not the same', 'First read at level', 'Level it in the game']) assert.ok(second.includes(text), text);
  const confirm = await render(page, {}, 'ConfirmRemoval');
  for (const text of ['Remove this history?', 'btn danger small">Remove', 'btn small">Keep']) assert.ok(confirm.includes(text), text);
  const [a] = tracked;
  const snaps = a.snaps.slice(-2).map(s => ({ ...s, subs: s.subs.map(sub => ({ ...sub, value: s.level })) }));
  assert.match(await show({ tracked: [{ ...a, snaps }] }), /colSpan="4".*Unknown/);
});

test('scan and inventory both offer follow, show the chip or disable at capacity', async () => {
  const props = { game, mod: { find: () => null }, last, pieces: [{ ...last, id: 'p-x' }] };
  const html = tracked => render(page, { ...props, tracked }, 'Artifacts');
  assert.equal((await html([])).match(/Follow upgrades/g)?.length, 2);
  const { tracked } = G.applyGear({}, ['genshin'], 'genshin', follow).genshin;
  assert.equal((await html(tracked)).match(/>Following</g)?.length, 2);
  assert.equal((await html(Array(20).fill(demo.gearTracked()[1]))).match(/You follow 20 pieces. Stop following one first./g)?.length, 2);
});

test('set-gear saves history independently and rejects mixed requests', async () => {
  const change = value => G.rendererChange({}, games, 'genshin', value);
  for (const v of [{ ...follow, link: 'x' }, { owner: 'a', follow: last.relic }, { follow: {} }]) assert.equal(change(v), null);
  assert.equal(G.rendererAction([{ id: 'zzz', features: ['gear'] }], 'zzz', follow), null);
  let state = { games, gear: { genshin: { weapons: ['saved'] } } };
  let stored = {};
  const sync = gear.createGearSync((id, value) => {
    const result = G.rendererChange(stored, games, id, value);
    stored = result.gear;
    return result.reply;
  }, update => { state = update(state); });
  assert.equal(await sync(state, 'genshin', follow, 'personal'), true);
  const [a] = state.gear.genshin.tracked;
  assert.deepEqual(state.gear.genshin.weapons, ['saved']);
  assert.equal(await sync(state, 'genshin', { unfollow: a.id }), true);
  assert.deepEqual(state.gear.genshin.tracked, []);
});

test('sample actions never go to main, personal follows still do', async () => {
  const { gear: data } = demo.withDemoData({}, true);
  let state = { games, gear: data, gearDemo: { last: true, pieces: true } };
  const sync = gear.createGearSync(() => assert.fail('demo write'), update => { state = update(state); });
  const id = data.genshin.tracked[1].id;
  for (const action of [{ link: gear.pendingId(data.genshin.tracked[1]) }, { unfollow: id }, { follow: structuredClone(data.genshin.pieces[0].relic) }, { follow: structuredClone(data.genshin.last.relic) }]) {
    assert.equal(await sync(state, 'genshin', action, action.follow ? 'demo' : undefined), true);
  }
  assert.equal(gear.planGearChange(state, 'genshin', { follow: { ...last.relic, level: 13 } }, 'personal').persist, true);
});

test('direct gear history route renders persisted rows with scanner off', async () => {
  const state = { sessions: [], owned: {}, gear: { genshin: { tracked: demo.gearTracked() } } };
  const html = await render('../../src/pages/Game.jsx', { game: { ...game, genre: 'gacha' }, state, tab: 'gear', item: 'history' });
  assert.match(html, /Level 16 was not read/);
  assert.doesNotMatch(html, /Open settings|Just scanned/);
});

test('saved link and rejection return tracked rows without touching weapons or inventory', () => {
  const piece = { ...demo.gearTracked()[1], id: 'mine' };
  const entry = { tracked: [piece], weapons: ['test'], pieces: ['test'] };
  for (const action of ['link', 'reject']) {
    const result = G.rendererChange({ genshin: entry }, games, 'genshin', { [action]: gear.pendingId(piece) });
    assert.equal(result.reply[0].pending, null);
    assert.equal(result.reply[0].snaps.length, action === 'link' ? 2 : 1);
    assert.equal(result.reply[0].rejected.length, action === 'link' ? 0 : 1);
    assert.deepEqual(result.gear.genshin, { ...entry, tracked: result.reply });
  }
});

test('a stale demo follow cannot cross IPC after changing demo mode, even with identical personal gear', async () => {
  const piece = demo.withDemoData({}, true).gear.genshin.pieces[0];
  const shown = { games, gear: { genshin: { pieces: [piece], last: { relic: structuredClone(piece.relic) } } } };
  const source = gear.followSource(shown, 'genshin', piece.id);
  const current = { games, settings: { demo: false }, gear: { genshin: { pieces: [] } } };
  const op = { follow: piece.relic, char: null };
  const calls = [];
  let visible = current;
  const sync = gear.createGearSync((...args) => { calls.push(args); return []; }, update => { visible = update(visible); });
  await sync(current, 'genshin', op, source);
  assert.equal(visible, current);
  assert.deepEqual(calls, []);
  assert.ok(!gear.planGearChange(current, 'genshin', op)?.persist);
  assert.equal(gear.planGearChange(shown, 'genshin', op, source).persist, false);
  const personal = gear.followSource(shown, 'genshin', null);
  assert.equal(gear.planGearChange(shown, 'genshin', op, personal).persist, true);
  const reversed = { ...shown, gearDemo: { last: true }, gear: { genshin: { ...shown.gear.genshin, pieces: [{ ...piece, id: 'p-real' }] } } };
  assert.equal(gear.planGearChange(reversed, 'genshin', op, gear.followSource(reversed, 'genshin', null)).persist, false);
  await sync(reversed, 'genshin', op, gear.followSource(reversed, 'genshin', 'p-real'));
  assert.deepEqual(calls, [['genshin', op]]);
  assert.equal(gear.followSource({ builds: { genshin: { demo: true } } }, 'genshin', 'p-build'), 'demo');
});

test('follow from scan and inventory preserves unknown, unused and confirmed owners through reload', async () => {
  const { relic } = last;
  const builds = { a: { relics: [relic] }, b: { relics: [relic] } };
  for (const [scan, byChar, expected] of [
    [{ relic, char: null, unknown: true }, {}, 'Unknown owner'],
    [{ relic, char: 'a' }, builds, 'Unknown owner'],
    [{ relic, char: null }, {}, 'Not equipped'],
    [{ relic, char: 'a', owner: 'b' }, {}, 'Worn by B'],
  ]) {
    const { owner, known } = gear.pieceOwner(scan, byChar);
    const [row] = gear.inventory([{ ...scan, id: 'p-a', at: 1 }], byChar, nameOf, scan);
    for (const [char, isKnown] of [[owner, known], [row.wearer, row.wearerKnown]]) {
      const op = gear.followRequest(relic, char, isKnown);
      const saved = G.rendererChange({}, games, 'genshin', op);
      const { tracked } = G.cleanGear(JSON.parse(JSON.stringify(saved.gear))).genshin;
      assert.ok((await show({ tracked })).includes('class="chip">' + expected + '</span>'), expected);
    }
  }
});

test('an unmatched scan remains distinct from a confirmed empty slot even on a pending answer', () => {
  const base = { ...last.relic, level: 4 };
  const start = G.rendererChange({}, games, 'genshin', { follow: base, char: null }).gear;
  const read = (all, level, unknownOwner, at) => G.recordScan(all, ['genshin'], 'genshin',
    { patch: { relic: { ...base, level } }, char: null, unknownOwner }, at);
  const at = start.genshin.tracked[0].seen + 1;
  const unknown = read(start, 4, true, at);
  assert.equal(gear.wearerLines(unknown.genshin.tracked[0]).now, 'Unknown owner');
  const empty = read(unknown, 4, false, at + 1);
  assert.equal(gear.wearerLines(empty.genshin.tracked[0]).now, 'Not equipped');
  assert.equal(empty.genshin.tracked[0].wearers.length, 3);
  const waiting = G.cleanGear(read(empty, 8, true, at + 2));
  const token = G.pendingId(waiting.genshin.tracked[0]);
  const confirmed = read(waiting, 8, false, at + 2);
  assert.equal(G.rendererChange(confirmed, games, 'genshin', { link: token }), null);
  const linked = G.rendererChange(waiting, games, 'genshin', { link: token });
  assert.equal(gear.wearerLines(G.cleanGear(linked.gear).genshin.tracked[0]).now, 'Unknown owner');
});

test('an unmatched equipped name does not promote the last cached character to a new confirmed wearer', () => {
  const { relic } = last;
  const start = G.rendererChange({}, games, 'genshin', follow).gear;
  const at = start.genshin.tracked[0].seen + 1;
  const known = G.recordScan(start, ['genshin'], 'genshin', { patch: { relic }, char: last.char }, at);
  const next = G.recordScan(known, ['genshin'], 'genshin', { patch: { relic }, char: null, unknownOwner: true }, at + 1);
  assert.equal(next.genshin.last.char, last.char);
  const lines = gear.wearerLines(G.cleanGear(next).genshin.tracked[0]);
  assert.equal(lines.now, 'Unknown owner');
  assert.deepEqual(lines.earlier, [{ name: last.char, until: at }]);
});

for (const source of ['Just scanned', 'Inventory']) {
  test(source + ': a matching demo build cannot assign its wearer to a personal artifact', async () => {
    const id = 'raiden-shogun';
    const relic = G.cleanRelic(demo.SCANS.mualani.relics[0]);
    const builds = { [id]: { relics: [structuredClone(relic)] } };
    for (const [buildDemo, sample, expected] of [
      [true, false, 'Unknown owner'],
      [false, false, 'Worn by Raiden'],
      [true, true, 'Worn by Raiden'],
    ]) {
      const gearDemo = { last: sample, pieces: sample, builds: buildDemo };
      const scan = { relic, char: null, unknown: true, at: 100 };
      const pieces = [{ ...scan, id: sample ? 'demo-p0' : 'p-0' }];
      const mod = { find: () => ({ name: 'Raiden' }) };
      const html = await render(page, { game, mod, last: scan, pieces, builds, gearDemo, owned: [id] }, 'Artifacts');
      const card = source === 'Just scanned';
      const row = gear.inventory(pieces, builds, nameOf, scan, gearDemo)[0];
      const { owner, known } = card
        ? gear.pieceOwner(scan, builds, gearDemo)
        : { owner: row.wearer, known: row.wearerKnown };
      let state = { games, gearDemo, builds: { genshin: { demo: buildDemo } }, gear: { genshin: { last: scan, pieces } } };
      const origin = gear.followSource(state, game.id, card ? null : row.id);
      let saved = {};
      const sync = gear.createGearSync((gameId, value) => {
        const result = G.rendererChange(saved, games, gameId, value);
        saved = result.gear;
        return result.reply;
      }, update => { state = update(state); });
      assert.equal(await sync(state, game.id, gear.followRequest(relic, owner, known), origin), true);
      const reloaded = G.cleanGear(JSON.parse(JSON.stringify(saved)));
      if (sample) assert.deepEqual(saved, {});
      const { tracked } = sample ? state.gear.genshin : reloaded.genshin;
      assert.ok((await show({ tracked, nameOf: () => 'Raiden' })).includes('class="chip">' + expected + '</span>'), expected);
      if (expected === 'Unknown owner') {
        assert.equal(html.match(/Unknown owner/g)?.length, 2);
        assert.doesNotMatch(html, /Wears it now|Worn by Raiden|Mark as Raiden/);
        assert.equal(row.removable, false);
        assert.equal(tracked[0].wearers[0].char, null);
      } else {
        assert.match(html, /Worn by Raiden/);
        assert.equal(row.wearer, id);
      }
    }
  });
}

test('a character-level demo marker is respected even when the outer builds flag is absent', async () => {
  const relic = last.relic;
  const scan = { relic, unknown: true, char: null, at: 1 };
  const builds = { sample: { demo: true, relics: [relic] } };
  const pieces = [{ ...scan, id: 'p-mine' }];
  assert.equal(gear.pieceOwner(scan, builds).known, false);
  assert.equal(gear.inventory(pieces, builds, nameOf, scan)[0].wearerKnown, false);
  const [sample] = gear.inventory([], builds);
  assert.equal(gear.followSource({}, game.id, sample.id), 'demo');
  assert.equal(sample.wearer, 'sample');
  const html = await render(page, { game, mod: { find: () => null }, last: scan, pieces, builds }, 'Artifacts');
  assert.equal(html.match(/Unknown owner/g)?.length, 2);
  assert.equal(gear.pieceOwner(scan, { ...builds, real: { relics: [relic] } }).owner, 'real');
});
