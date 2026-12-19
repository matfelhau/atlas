const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerEvents } = require('../electron/events-ipc.cjs');
const { archiveEnded } = require('../electron/eventlog.cjs');

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

test('set-events archives the claim and pushes state so the recap sees it', async () => {
  const data = { events: {}, eventLog: {} };
  const pushed = [];
  const handlers = {};
  const archive = () => {
    const next = archiveEnded(data.eventLog, ['genshin'], 'genshin', [], data.events.genshin, NOW);
    if (next) data.eventLog = next;
  };
  registerEvents({
    ipcMain: { handle: (n, cb) => { handlers[n] = (...a) => cb(null, ...a); } },
    gameIds: ['genshin'], data: () => data, save() {}, strip: (v) => v, archive,
    push: () => pushed.push(JSON.stringify(data.eventLog)), now: () => NOW,
  });
  const manual = [{ id: 'm-1', name: 'Check-in', end: NOW - DAY, reward: 250 }];
  assert.equal(await handlers['set-events']('genshin', { manual, claimed: ['m-1'] }), true);
  assert.equal(pushed.length, 1, 'renderer is told about the new state');
  assert.equal(data.eventLog.genshin[0].claimed, true);
  assert.equal(data.eventLog.genshin[0].reward, 250);
  assert.match(pushed[0], /"claimed":true/, 'push happens after the archive update');
});
