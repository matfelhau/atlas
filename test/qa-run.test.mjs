import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const moduleSpecifier = url => JSON.stringify(url.href);

test('fixture imports quote checkout URLs containing an apostrophe', () => {
  const url = new URL("file:///O'Brien/Atlas QA/scripts/qa/lib.mjs");
  assert.equal(moduleSpecifier(url), `"file:///O'Brien/Atlas%20QA/scripts/qa/lib.mjs"`);
});

// Run the unmodified CLI in a disposable project. Only the fake Playwright
// package is present there, even if the CLI exits before the first launch.
function run(t, args, scenario = '', status = 0) {
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'run-480-')));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 }));
  const write = (name, data) => {
    const file = path.join(cwd, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  const source = name => new URL('../scripts/qa/' + name, import.meta.url);
  for (const name of ['run.mjs', 'budget.json', 'page-info.mjs'])
    write('scripts/qa/' + name, fs.readFileSync(source(name)));
  write('scripts/qa/lib.mjs', `export * from ${moduleSpecifier(source('lib.mjs'))}`);
  write('scripts/qa/navigation.mjs', `
    export { qaRoot } from ${moduleSpecifier(source('navigation.mjs'))};
    export const clickRail = page => page.trace('rail');
    export const checkSelectionAcrossResize = () => [];
    import { checkBarTitle as check } from ${moduleSpecifier(source('navigation.mjs'))};
    export const checkBarTitle = () => check({
      setViewportSize: async () => {},
      evaluate: async (_, top) => ({
        title: top ? 'Characters' : null,
        gameVisible: false,
        edges: [top && process.env.QA_SCENARIO === 'bar-shift' ? 101 : 100, 330, 350, 700],
      }),
    }, async () => {}, [[900, 620]]);
    export const checkHallOfFameResize = () => process.env.QA_SCENARIO === 'hall'
      ? [{ kind: 'menu', hash: '#/game/genshin/hall-of-fame', detail: 'clipped at 1280x560' }] : [];
  `);
  write('scripts/qa/collection.mjs', 'export const checkCollection = () => [];');
  write('scripts/qa/today-focus.mjs', 'export const profile = { today: true }, checkTodayFocus = () => [];');
  write('scripts/qa/gallery.mjs', 'export const capture = null, gallery = null, openGallery = null;');
  write('node_modules/axe-core/axe.min.js', '');
  write('node_modules/playwright-core/package.json', '{"type":"module","exports":"./index.mjs"}');
  write('node_modules/playwright-core/index.mjs', fs.readFileSync(new URL('./helpers/qa-launch.mjs', import.meta.url)));
  const child = spawnSync(process.execPath, ['scripts/qa/run.mjs', ...args], {
    cwd, encoding: 'utf8', timeout: 15000,
    env: { ...process.env, TEMP: cwd, TMP: cwd, TMPDIR: cwd, QA_SCENARIO: scenario },
  });
  assert.ifError(child.error);
  assert.equal(child.status, status, child.stderr + child.stdout);
  const read = file => fs.existsSync(path.join(cwd, file)) ? fs.readFileSync(path.join(cwd, file), 'utf8') : '';
  const trace = read('trace').trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
  const events = key => trace.filter(e => e[0] === key).map(e => e[1]);
  // On failure the exit handler also retries previously closed apps.
  assert.deepEqual(new Set(events('close')), new Set(events('launch')));
  assert.deepEqual(fs.readdirSync(cwd).filter(f => f.startsWith('atlas-qa-')), []);
  return { events, cwd, report: read('report.md'), ...child };
}

test('modifiers alone run all checks, respect --app, --max and --widths, and write Markdown', t => {
  const { events, cwd, report } = run(t, ['--app', 'build', '--click', '--report', 'report.md', '--max', '2', '--widths', '960,1280']);
  assert.deepEqual(events('root'), Array(4).fill(path.join(cwd, 'build')));
  assert.equal(new Set(events('launch')).size, 4);
  assert.equal(events('rail').length, 2);
  assert.deepEqual(events('read'), Array(3).fill(['#/', '#/settings']).flat());
  assert.match(report, /^### Startup and memory \(start 10 ms, memory 1 MB\)/);
  assert.match(report, /Smoke test with demo data \(2 pages, 1280, 960 px wide\)/);
  assert.match(report, /### Accessibility/);
  assert.match(report, /### First run without data \(2 pages\)/);
  assert.match(report, /### Almost no data, one short session per game \(2 pages\)\nNo problems found\.\n$/);
});

test('smoke reports bar title geometry and fails only when the search box moves', t => {
  const args = ['--smoke', '--widths', 'none', '--report', 'report.md'];
  assert.match(run(t, args).report, /### Game title on scroll\nNo problems found\./);
  const { report } = run(t, args, 'bar-shift', 1);
  assert.match(report, /### Game title on scroll\n1 problem:[\s\S]*?\*\*bar-title\*\* `#\/game\/genshin\/characters` 900px: Search or status moved/);
});

test('smoke follows extra button routes once and blocks on a repeated app log entry', t => {
  const { events, report } = run(t, ['--smoke', '--widths', 'none', '--report', 'report.md'], 'log', 1);
  assert.deepEqual(events('read'), ['#/', '#/settings', '#/home/week', '#/game/genshin/characters/friendship']);
  assert.match(report, /4 pages, 1280 px wide/);
  assert.match(report, /- \*\*error-log\*\* `#\/settings` store: synthetic failure \(x3\)/);
  assert.doesNotMatch(report, /First run|Accessibility|Startup and memory/);
});

test('smoke blocks on a clipped Hall of fame link', t => {
  const { report } = run(t, ['--smoke', '--widths', 'none', '--report', 'report.md'], 'hall', 1);
  assert.match(report, /hall-of-fame.*clipped at 1280x560/);
});

test('first-run blocks on sparse profile page errors and keeps the empty run clean', t => {
  const { report } = run(t, ['--first-run', '--report', 'report.md'], 'sparse', 1);
  assert.match(report, /First run without data \(4 pages\)\nNo problems found/);
  assert.match(report, /Almost no data[^\n]+\n1 problem:[\s\S]*synthetic page error/);
});

test('slow launches trigger three measurements and block on the startup median', t => {
  const { events, stdout } = run(t, ['--perf'], 'slow', 1);
  assert.equal(events('launch').length, 3);
  assert.match(stdout, /median 60000 ms/);
  assert.match(stdout, /startupMs 60000 is over the budget/);
});

test('performance is blocking but accessibility findings are report only', t => {
  assert.match(run(t, ['--perf'], 'memory', 1).stdout, /memoryMB .* over the budget/);
  assert.match(run(t, ['--a11y'], 'axe').stdout, /a11y #\/settings synthetic-rule/);
});

test('shots alone crawl without a smoke gate, including a missing --max fallback', t => {
  const { events, stdout } = run(t, ['--shots', 'shots', '--max'], 'blank');
  assert.equal(events('read').length, 4);
  assert.ok(events('shot').includes('home.png'));
  assert.doesNotMatch(stdout, /Smoke test/);
});

test('only demo Home checks slim pins and takes a separate card shot without moving regular shots', t => {
  for (const args of [['--shots', 'shots'], ['--smoke', '--first-run', '--shots', 'shots']]) {
    const { events } = run(t, args);
    assert.deepEqual(events('pins'), ['#/']);
    assert.deepEqual(events('restored'), [137]);
    assert.deepEqual(events('shot').filter(name => name.startsWith('home_') || name === 'home.png'),
      ['home.png', 'home_pins_slim.png', 'home_860x560.png', 'home_week.png']);
  }
  const smoke = run(t, ['--smoke', '--widths', 'none']);
  assert.deepEqual(smoke.events('pins'), ['#/']);
  assert.deepEqual(smoke.events('shot'), []);
  assert.deepEqual(run(t, ['--first-run']).events('pins'), []);
});

test('missing slim pins blocks demo QA but still allows older comparison builds', t => {
  for (const args of [['--smoke'], ['--shots', 'shots'], ['--app', 'build', '--smoke']]) {
    const { stdout } = run(t, args, 'no-pins', 1);
    assert.match(stdout, /slim-pins #\//);
  }
  const base = run(t, ['--app', 'base', '--shots', 'before'], 'no-pins');
  assert.ok(base.events('shot').includes('home.png'));
  assert.ok(!base.events('shot').includes('home_pins_slim.png'));
});

test('a failed pins capture restores the scroll position', t => {
  const { events, stderr } = run(t, ['--shots', 'shots'], 'pins-error', 1);
  assert.match(stderr, /synthetic card capture failure/);
  assert.deepEqual(events('restored'), [137]);
});

test('missing CLI values preserve current fallbacks and --app fails before launch', t => {
  for (const flag of ['--shots', '--report']) {
    const { events, stdout } = run(t, flag === '--report' ? ['--perf', flag] : [flag]);
    if (flag === '--report') assert.match(stdout, /perf: start 10 ms, memory 1 MB/);
    assert.equal(events('launch').length, flag === '--report' ? 1 : 0);
  }
  const { stderr, events } = run(t, ['--app'], '', 1);
  assert.match(stderr, /ERR_INVALID_ARG_TYPE/);
  assert.deepEqual(events('launch'), []);
});

test('a thrown check closes the launched app and removes its populated profile before exit', t => {
  const { events, stderr } = run(t, ['--first-run'], 'throw', 1);
  assert.match(stderr, /synthetic check failure/);
  assert.equal(events('launch').length, 2);
});
