// Installed as the only playwright-core in the temporary CLI fixture (#480).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const scenario = process.env.QA_SCENARIO;
// Only this disposable CLI child uses a synthetic clock.
let now = Date.UTC(2026, 11, 20, 12);
Date.now = () => now;
const trace = (...event) => fs.appendFileSync('trace', JSON.stringify(event) + '\n');

async function launch({ args, cwd, env }) {
  now += scenario === 'slow' ? 60_000 : 10;
  const home = env.APPDATA;
  assert.equal(path.dirname(home), process.cwd());
  assert.equal(env.XDG_CONFIG_HOME, home);
  assert.ok(args.includes('--user-data-dir=' + home));
  assert.equal(args[0], cwd);
  trace('launch', home);
  trace('root', cwd);
  const file = path.join(home, 'atlas-data.json');
  const sparse = fs.existsSync(file) && JSON.parse(fs.readFileSync(file)).sessions?.length;
  let hash, width;
  let scrollTop = 137;
  const listeners = {};
  const buttons = { first: () => buttons, getByRole: () => buttons, count: () => 0, click() {} };
  const page = {
    trace,
    on(name, fn) { listeners[name] = fn; },
    waitForSelector() {}, waitForTimeout() {},
    setViewportSize(size) { width = size.width; },
    locator(selector) {
      if (selector === 'main.main') return {
        evaluate(fn, arg) {
          const main = { scrollTop };
          const result = fn(main, arg);
          scrollTop = main.scrollTop;
          if (arg !== undefined) trace('restored', scrollTop);
          return result;
        },
      };
      if (selector === '.home-cols [data-id="pins"] > .widget.slim') return {
        isVisible() {
          trace('pins', hash);
          return scenario !== 'no-pins';
        },
        screenshot(opts) {
          assert.equal(hash, '#/');
          scrollTop = 900;
          trace('shot', path.basename(opts.path));
          if (scenario === 'pins-error') throw Error('synthetic card capture failure');
        },
      };
      return buttons;
    },
    keyboard: { press() {} },
    screenshot(opts) {
      assert.equal(scrollTop, 137, 'regular screenshots keep the original scroll position');
      trace('shot', path.basename(opts.path));
    },
    evaluate(fn, arg) {
      if (typeof fn === 'string') return; // axe injection
      if (arg?.startsWith('#/')) { hash = arg; return; }
      if (arg === 'main' || arg === 'side') return { one: true, box: 900, col: 900 };
      if (fn.name === 'readPage') {
        if (width === 1280) trace('read', hash);
        if (sparse && scenario === 'throw') throw Error('synthetic check failure');
        if (sparse && scenario === 'sparse' && hash === '#/settings' && width === 1280)
          listeners.pageerror(Error('synthetic page error'));
        return { hash, textLength: scenario === 'blank' ? 0 : 100, links: ['#/settings', '#/settings/', '#/'] };
      }
      if (String(fn).includes('atlas.errors')) return scenario === 'log' && hash
        ? [{ where: '#/settings', kind: 'store', message: 'synthetic failure', count: 3 }] : [];
      if (String(fn).includes('axe.run')) return { violations: scenario === 'axe' ? [{ id: 'synthetic-rule' }] : [] };
      return { visible: true, ring: true };
    },
  };
  return {
    firstWindow: () => page,
    evaluate: () => [{ memory: { workingSetSize: scenario === 'memory' ? 1024 ** 3 : 1024 } }],
    close: () => trace('close', home),
  };
}

export const _electron = { launch };
