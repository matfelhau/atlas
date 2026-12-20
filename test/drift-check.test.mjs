import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from '../scripts/drift-check.mjs';

test('the current operating instructions agree with the team roster and tracked files', () => {
  assert.deepEqual(audit().errors, []);
});

test('missing files and commands are reported, stale timestamps are not treated as job failures', () => {
  const result = audit({ extra: '[missing](docs/missing-487.md) and `npm run missing-command`',
    now: Date.UTC(2099, 0) });
  assert.ok(result.errors.some(e => e.includes('docs/missing-487.md')));
  assert.ok(result.errors.some(e => e.includes('missing-command')));
  assert.ok(result.overdue.length > 0);
  assert.deepEqual(audit({now: 0}).overdue, []);
});
