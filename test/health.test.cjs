const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../scripts/health.cjs');

test('parseExports: ESM declarations, lists and re-exports', () => {
  const t = `export function a() {}\nexport const b = 1;\nexport async function c() {}\nexport class D {}\nconst e = 1, f = 2;\nexport { e, f as g };\nexport { h } from './h.js';\nexport default function x() {}`;
  assert.deepEqual(H.parseExports(t).sort(), ['D', 'a', 'b', 'c', 'e', 'g', 'h']);
});

test('parseExports: only top-level keys of module.exports', () => {
  const t = `module.exports = {\n  id: 'genshin',\n  pulls: { rate: 1, banners: [{ hard: 90 }] },\n  read,\n  write,\n};`;
  assert.deepEqual(H.parseExports(t).sort(), ['id', 'pulls', 'read', 'write']);
  assert.deepEqual(H.parseExports('module.exports = Store;'), []);
  assert.deepEqual(H.parseExports('exports.x = 1;\nmodule.exports.y = 2;').sort(), ['x', 'y']);
});

test('parseImports: ESM named, namespace, default, bare and dynamic', () => {
  const t = `import { a, b as c } from './x.js';\nimport * as ns from './y.js';\nimport Def from './z.cjs';\nimport './styles.css';\nconst m = import('./lazy.json');`;
  const r = H.parseImports(t);
  assert.deepEqual(r[0], { from: './x.js', names: ['a', 'b'], ns: null, all: false });
  assert.equal(r[1].ns, 'ns');
  assert.equal(r[2].ns, 'Def');
  assert.ok(r.some((i) => i.from === './styles.css'));
  assert.ok(r.some((i) => i.from === './lazy.json' && i.all));
});

test('parseImports: require with destructuring, binding, member and template', () => {
  const t = "const { a, b: bb } = require('./x.cjs');\nconst M = require('./m.cjs');\nconst v = require('./v.cjs').val;\nrequire('./side.cjs');\nconst g = require(`./games/${id}.cjs`);";
  const r = H.parseImports(t);
  assert.deepEqual(r.find((i) => i.from === './x.cjs').names, ['a', 'b']);
  assert.equal(r.find((i) => i.from === './m.cjs').ns, 'M');
  assert.deepEqual(r.find((i) => i.from === './v.cjs').names, ['val']);
  assert.equal(r.find((i) => i.from === './side.cjs').all, true);
  assert.ok(r.some((i) => i.prefix && i.from === './games/'));
});

test('resolve: adds extensions and index files, ignores packages', () => {
  const known = new Set(['src/a.js', 'src/games/index.js', 'electron/x.cjs']);
  assert.equal(H.resolve('src/b.js', './a', known), 'src/a.js');
  assert.equal(H.resolve('src/b.js', './games', known), 'src/games/index.js');
  assert.equal(H.resolve('src/pages/P.jsx', '../../electron/x.cjs', known), 'electron/x.cjs');
  assert.equal(H.resolve('src/b.js', 'react', known), null);
});

test('analyze: finds unused exports, test-only code, unimported and large files', () => {
  const files = {
    'src/main.jsx': "import { used } from './lib.js';\nimport * as ns from './ns.js';\nns.one();",
    'src/lib.js': 'export const used = 1;\nexport const dead = 2;\nexport const inner = 3;\nconst x = inner + inner;\nexport const forTests = 4;',
    'src/ns.js': 'export function one() {}\nexport function two() {}',
    'src/orphan.js': 'export const z = 1;',
    'src/big.js': 'x\n'.repeat(10),
    'test/lib.test.mjs': "import { forTests } from '../src/lib.js';",
  };
  const r = H.analyze(files, { entries: ['src/main.jsx'], maxLines: 5 });
  const names = r.unusedExports.map((x) => `${x.file}:${x.name}`);
  assert.ok(names.includes('src/lib.js:dead'));
  assert.ok(names.includes('src/ns.js:two'));
  assert.ok(!names.includes('src/lib.js:used'));
  assert.ok(!names.includes('src/ns.js:one'));
  assert.equal(r.unusedExports.find((x) => x.name === 'inner').usedInFile, true);
  assert.deepEqual(r.testOnlyExports.map((x) => x.name), ['forTests']);
  assert.ok(r.unimported.includes('src/orphan.js'));
  assert.ok(!r.unimported.includes('src/lib.js'));
  assert.deepEqual(r.large.map((x) => x.file), ['src/big.js']);
});

test('analyze: a namespace passed on whole counts as using everything', () => {
  const files = {
    'src/main.jsx': "import * as all from './all.js';\nrender(all);",
    'src/all.js': 'export const a = 1;\nexport const b = 2;',
  };
  assert.deepEqual(H.analyze(files, { entries: ['src/main.jsx'] }).unusedExports, []);
});

test('analyze: files loaded by a template require are used and reachable', () => {
  const files = {
    'electron/main.cjs': "const games = require('./games/index.cjs');",
    'electron/games/index.cjs': 'const g = require(`./${id}.cjs`);\nmodule.exports = g;',
    'electron/games/genshin.cjs': "module.exports = { id: 'genshin' };",
  };
  const r = H.analyze(files, { entries: ['electron/main.cjs'] });
  assert.deepEqual(r.unimported, []);
  assert.deepEqual(r.unusedExports, []);
});

test('the real tree: the report runs', () => {
  const r = H.analyze(H.readTree());
  assert.ok(Array.isArray(r.unusedExports));
  assert.ok(typeof H.format(r) === 'string');
});

test('analyze: files only npm scripts load are not unimported', () => {
  const files = {
    'src/main.jsx': '',
    'scripts/check.cjs': "const { run } = require('../electron/check.cjs');",
    'electron/check.cjs': 'module.exports = { run };',
  };
  const r = H.analyze(files, { entries: ['src/main.jsx'] });
  assert.deepEqual(r.unimported, []);
  assert.deepEqual(r.unusedExports, []);
});

test('analyze: an export used once inside its own file counts as used in the file', () => {
  const files = {
    'src/main.jsx': "import { run } from './lib.js';\nrun();",
    'src/lib.js': 'export const LIMIT = 3;\nexport const run = () => LIMIT;\nexport const dead = 1;',
  };
  const r = H.analyze(files, { entries: ['src/main.jsx'] });
  assert.equal(r.unusedExports.find((x) => x.name === 'LIMIT').usedInFile, true);
  assert.equal(r.unusedExports.find((x) => x.name === 'dead').usedInFile, false);
});
