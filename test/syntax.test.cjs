// A bad merge can leave a CommonJS file unparsable while module-only tests still pass: parse every electron file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test('every electron .cjs file parses', () => {
  const files = walk(path.join(__dirname, '../electron')).filter((f) => f.endsWith('.cjs'));
  assert.ok(files.length > 10);
  for (const f of files) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${path.relative(path.join(__dirname, '..'), f)}: ${r.stderr}`);
  }
});
