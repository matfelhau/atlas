// Main-process files are not all loaded by other tests (main.cjs needs Electron),
// so a bad merge there would only show when the app starts. Parse each one here.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const dir = path.join(__dirname, '..', 'electron');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.cjs'));

test('every electron/*.cjs file parses', () => {
  assert.ok(files.includes('main.cjs'));
  for (const f of files) {
    assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', path.join(dir, f)], { stdio: 'pipe' }), f);
  }
});
