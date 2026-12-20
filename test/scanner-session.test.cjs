const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Scanner = require('../electron/scanner.cjs');
const settings = require('../electron/settings.cjs');

// Exercise the actual setting change and IPC handlers without starting Electron.
const main = fs.readFileSync(require.resolve('../electron/main.cjs'), 'utf8');
const source = [
  /^async function captureWindow\([\s\S]*?^\}/m,
  /^async function captureScreens\([\s\S]*?^\}/m,
  /^function change\(key, value\) \{[\s\S]*?^\}/m,
  /^ipcMain\.handle\('read-dex'[\s\S]*?^\}\);/m,
  /^ipcMain\.handle\('scan-test'[\s\S]*?^\}\);/m,
].map(pattern => main.match(pattern)[0]).join('\n');

function setup(stage) {
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const effects = [];
  const frame = { width: 320, height: 180, bgra: Buffer.alloc(320 * 180 * 4, 80) };
  const pause = async point => {
    if (point === stage) {
      entered.resolve();
      await release.promise;
    }
  };
  const store = { data: {}, save() {} };
  const layout = {
    confirmed: ['level'], slots: [], regions: { head: [0, 0, 1, 0.2], panel: [0, 0.2, 1, 1], dexHome: [0, 0, 1, 1] },
    ocr: { head: ['bright', 'head'], panel: [['bright', 'panel']] },
    anchor: () => ({ id: 'hero' }), detect: () => 'level', parse: () => ({ level: 90 }),
    summary: () => 'Level', show: (_, value) => String(value),
  };
  const make = sink => new Scanner(null, {
    layout: { ...layout, sink }, game: { id: sink }, data: { characters: [{ id: 'hero', name: 'Hero' }] },
    enabled: () => settings.read(store.data).scanner && sink === 'emit',
    capture: valid => captureScreens(valid),
    encode: b => b,
    ocr: async (_, mode) => {
      effects.push('ocr');
      if (mode === 'head') return 'Hero';
      await pause('ocr');
      return '90';
    },
    handlers: { result: () => { effects.push('emit'); return 'saved'; } },
    onRead: () => effects.push('log'),
  });
  const scanner = make('record');
  const other = make('emit');
  const ipc = {};
  const { change, captureScreens } = vm.runInNewContext(source + '\n({ change, captureScreens })', {
    ipcMain: { handle: (key, fn) => { ipc[key] = fn; } },
    settings, store, scanner, scanners: { record: scanner, emit: other },
    Startup: {}, push() {}, games: [{ id: 'dex', collections: { reader: true, categories: ['plants'] } }],
    tracker: { running: new Set(['dex', 'emit']) }, // The record scanner's game is not running.
    screen: { getAllDisplays: () => [{ size: frame, scaleFactor: 1 }] },
    desktopCapturer: { async getSources() {
      await pause('capture');
      return [{ thumbnail: {
        isEmpty: () => false, getSize: () => ({ width: frame.width, height: frame.height }),
        toBitmap() { effects.push('bitmap'); return frame.bgra; },
      } }];
    } },
    ScanHud: { parseDexHome: () => [] },
    Dex: { applyRead() { effects.push('apply'); return { all: {}, saved: ['plants'], status: 'saved' }; } },
  });
  change('scanner', true);
  return {
    effects, scanner, other, frame,
    probe: () => ipc['scan-test'](null, 'emit'),
    dex: () => ipc['read-dex'](null, 'dex'),
    pause, enable: () => change('scanner', true),
    async toggle(reenable = true) {
      await entered.promise;
      change('scanner', false);
      if (reenable) change('scanner', true);
      release.resolve();
    },
  };
}

for (const stage of ['capture', 'ocr']) {
  for (const action of ['probe', 'dex', 'tick']) {
    test(`${action} discards old results after off/on during ${stage}`, async () => {
      const s = setup(stage);
      const run = action === 'tick' ? () => s.other.tick() : s[action];
      if (action === 'tick' && stage === 'ocr') await run();
      const pending = run();
      await s.toggle();
      const result = await pending;
      if (stage === 'capture') assert.deepEqual(s.effects, []);
      assert.deepEqual(s.effects.filter(e => e !== 'ocr' && e !== 'bitmap'), []);
      if (action === 'tick') assert.equal(result, null);
      else assert.equal(result.ok, false);
      if (action === 'tick') {
        await run();
        await run();
        assert.ok(s.effects.includes('emit'));
      } else assert.equal((await run()).ok, true);
    });
  }
}

test('once discards old OCR words and releases the scanner for a new manual read', async () => {
  const s = setup('ocr');
  const read = () => s.scanner.once('dexHome', s.frame);
  const pending = read();
  await s.toggle();
  assert.equal(await pending, null);
  assert.equal(s.scanner.collect, null);
  assert.equal((await read()).text, '90');
});

// Run the production OCR adapter with a synthetic worker, no real timer or language data.
for (const stage of ['worker', 'setParameters', 'recognize']) {
  for (const reenable of [false, true]) {
    test(`Dex cancels pending ${stage} on ${reenable ? 'off/on' : 'off'}`, async () => {
      const s = setup(stage);
      const calls = [];
      const worker = {
        async setParameters() { calls.push('setParameters'); await s.pause('setParameters'); },
        async recognize() {
          calls.push('recognize');
          await s.pause('recognize');
          return { data: { text: '90', words: [{ text: '90', confidence: 99 }] } };
        },
      };
      const mockRequire = () => ({ createWorker: async () => { await s.pause('worker'); return worker; } });
      mockRequire.resolve = id => id;
      const ocr = vm.runInNewContext(`(${Scanner.tesseract})()`, {
        require: mockRequire, path: require('node:path'), IDLE: 1,
        clearTimeout() {}, setTimeout() {}, wordsOf: Scanner.wordsOf,
      });
      s.scanner.ocr = ocr;
      const pending = s.dex();
      await s.toggle(reenable);
      assert.equal((await pending).ok, false);
      assert.deepEqual(calls, stage === 'worker' ? [] : stage === 'setParameters' ? ['setParameters'] : ['setParameters', 'recognize']);
      assert.equal(ocr.words.length, 0);
      assert.ok(!s.effects.includes('apply'));
      if (!reenable) s.enable();
      assert.equal((await s.dex()).ok, true);
      assert.equal(ocr.words[0].text, '90');
    });
  }
}
