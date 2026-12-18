import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const y = readFileSync(new URL('../.github/workflows/pr.yml', import.meta.url),'utf8');
const review = y.split('\n  review:')[1].split('runs-on:')[0];
const merge = y.split('\n  merge:')[1];

test('only explicitly designated Codex branches can use the manual reserve route',()=>{
  assert.ok(review.includes("!(startsWith(github.event.pull_request.head.ref, 'codex/') && contains(github.event.pull_request.labels.*.name, 'codex-reserve'))"));
  assert.match(review,/head.repo.full_name == github.repository/);
  assert.match(review,/!github.event.pull_request.draft/);
});
test('reserve is never automatic approval, all QA jobs remain required',()=>{
  assert.ok(merge.includes("!contains(github.event.pull_request.labels.*.name, 'codex-reserve')"));
  assert.match(merge,/needs: \[test, qa, windows-qa, review\]/);
  assert.match(merge,/needs.review.outputs.verdict == 'approve'/);
  assert.ok(merge.includes('grep -Exq \'hold|codex-reserve\''));
});
