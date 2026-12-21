const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// screenshots() i main.cjs leser hver rute som [name, hash]. En rute nestet inn i en annen blir aldri tatt.
test('screenshot routes are flat [name, hash] pairs with unique names', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8');
  const line = src.split('\n').find((l) => l.trim().startsWith('const routes = [['));
  assert.ok(line, 'routes line found');
  const routes = JSON.parse(line.trim().replace(/^const routes = /, '').replace(/;$/, '').replace(/'/g, '"'));
  for (const r of routes) {
    assert.equal(r.length, 2, `route ${JSON.stringify(r)} must be [name, hash]`);
    assert.ok(typeof r[0] === 'string' && r[1].startsWith('#/'), `route ${JSON.stringify(r)}`);
  }
  const names = routes.map((r) => r[0]);
  assert.equal(new Set(names).size, names.length, 'route names are unique');
  assert.ok(names.includes('restore-preview'));
  assert.ok(routes.some((r) => r[0] === 'pair-hsr' && r[1] === '#/game/hsr/pulls/pair'));
  assert.ok(routes.some((r) => r[0] === 'pair-genshin' && r[1] === '#/game/genshin/pulls/pair'));
});
