const { test } = require('node:test');
const assert = require('node:assert/strict');
const Scanner = require('../electron/scanner.cjs');

for (const sink of ['record', 'emit', 'idle']) {
  test(`disabling screen reading during OCR discards the pending ${sink} result`, async () => {
    const entered = Promise.withResolvers();
    const reply = Promise.withResolvers();
    const events = [];
    let enabled = true;
    const frame = { width: 320, height: 180, bgra: Buffer.alloc(320 * 180 * 4, 80) };
    const layout = {
      sink, confirmed: ['level'], slots: [],
      regions: { head: [0, 0, 1, 0.2], panel: [0, 0.2, 1, 1] },
      ocr: { head: ['bright', 'head'], panel: [['bright', 'panel']] },
      anchor: () => sink === 'idle' ? null : { id: 'hero' },
      detect: () => 'level',
      parse: (_, [text]) => ({ level: Number(text) }),
      summary: () => 'Level',
      idle: [{ handler: 'result', async run(s) {
        const value = await s.text(frame.bgra, frame.width, frame.height, 'bright', 'panel');
        s.emit('result', value);
        s.onRead({ status: 'saved' });
      } }],
    };
    const scanner = new Scanner(null, {
      layout, game: { id: 'test' }, data: { characters: [{ id: 'hero', name: 'Hero' }] },
      enabled: () => enabled, capture: async () => [frame], encode: b => b,
      ocr: async (_, mode) => {
        if (mode === 'head') return 'Hero';
        entered.resolve();
        return reply.promise;
      },
      handlers: { result: () => { events.push('emit'); return 'saved'; } },
      onChange: () => events.push('change'), onValues: () => events.push('history'),
      onRead: () => events.push('log'), onReview: () => events.push('review'),
    });
    scanner.save = () => events.push('save');
    if (sink !== 'idle') await scanner.tick(1); // First frame establishes the panel signature.
    const pending = scanner.tick(2);
    await entered.promise;
    enabled = false;
    reply.resolve('90');
    await pending;
    assert.deepEqual(events, []);
    assert.deepEqual(scanner.chars, {});
    assert.equal(scanner.last, null);
    assert.equal(scanner.busy, false);
    assert.equal(scanner.collect, null);

    enabled = true;
    await scanner.tick(3);
    assert.ok(events.includes(sink === 'record' ? 'save' : 'emit'));
    assert.ok(events.includes('log'));
  });
}
