import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requestAdvice } from '../scripts/gemini-advice.mjs';

test('missing credentials and non-catalogue tasks never trigger a request', async () => {
  let calls = 0;
  const send = () => { calls++; };
  await assert.rejects(requestAdvice('restore', '', send), /GEMINI_API_KEY/);
  for (const task of ['unknown', 'constructor', '../data', '']) {
    await assert.rejects(requestAdvice(task, 'test', send), /Unknown/);
  }
  assert.equal(calls, 0);
});

test('one stateless request per selected scenario, with no tools or credentials in body', async () => {
  for (const task of ['restore', 'sync', 'profiles']) {
    let calls = 0;
    const result = await requestAdvice(task, 'dummy-key', async (url, init) => {
      calls++;
      assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
      assert.equal(init.headers['x-goog-api-key'], 'dummy-key');
      assert.equal(init.redirect, 'error');
      assert.ok(!init.body.includes('dummy-key'));
      const body = JSON.parse(init.body);
      assert.equal(body.store, false);
      assert.deepEqual(Object.keys(body).sort(), ['input', 'model', 'store']);
      return Response.json({ status: 'completed', steps: [
        { type: 'thought', content: [{ type: 'text', text: 'ignore' }] },
        { type: 'model_output', content: [{ type: 'text', text: 'Advice' }] },
      ] });
    });
    assert.equal(result, 'Advice');
    assert.equal(calls, 1);
  }
});

test('HTTP errors and missing responses fail without exposing private error details', async () => {
  await assert.rejects(requestAdvice('restore', 'test', async () => new Response('private', { status: 429 })), /^Error: Gemini HTTP 429$/);
  for (const data of [{}, { status: 'completed', steps: [] }, { status: 'failed' }]) {
    await assert.rejects(requestAdvice('restore', 'test', async () => Response.json(data)), /No completed/);
  }
});

test('manual main-only workflow keeps credentials limited to one step', () => {
  const y = readFileSync(new URL('../.github/workflows/gemini-advice.yml', import.meta.url), 'utf8');
  assert.match(y, /on:\s+workflow_dispatch:/);
  assert.match(y, /github.ref == 'refs\/heads\/main'/);
  assert.match(y, /persist-credentials: false/);
  assert.equal(y.match(/secrets\./g)?.length, 1);
  assert.doesNotMatch(y, /write|pull_request|schedule:|push:|npm (ci|install)/);
});

test('invalid JSON and oversized reports never expose response excerpts', async () => {
  for (const body of ['private invalid json', 'x'.repeat(1048577),
    JSON.stringify({status: 'completed', steps: [{type: 'model_output', content: [{type: 'text', text: 'x'.repeat(65537)}]}]})]) {
    await assert.rejects(requestAdvice('restore', 'test', async () => new Response(body)), /^Error: Invalid Gemini response$/);
  }
});

test('G03 allows a slow response within the four minute job without retrying', async t => {
  const timeout = t.mock.method(AbortSignal, 'timeout', () => new AbortController().signal);
  let calls = 0;
  await assert.rejects(requestAdvice('sync','dummy',async (url,init)=>{
    calls++;
    assert.match(JSON.parse(init.body).input,/180 words/);
    throw new DOMException('timeout','TimeoutError');
  }), /TimeoutError/);
  assert.equal(calls,1);
  assert.equal(timeout.mock.calls[0].arguments[0],180000);
});
