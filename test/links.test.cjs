const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isSafeExternal } = require('../electron/links.cjs');

test('isSafeExternal: ordinary web links open in the browser', () => {
  assert.equal(isSafeExternal('https://genshin.hoyoverse.com/en/news'), true);
  assert.equal(isSafeExternal('http://example.com/a?b=c#d'), true);
});

test('isSafeExternal: other protocols are blocked', () => {
  for (const url of ['file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'smb://host/share', 'ms-settings:privacy', 'atlas://x', 'data:text/html,hi', 'vbscript:x', 'mailto:a@b.c']) {
    assert.equal(isSafeExternal(url), false, url);
  }
});

test('isSafeExternal: bad input, credentials and absurd lengths are blocked', () => {
  for (const url of [null, undefined, 42, '', 'not a url', 'https://', 'https://user:pw@example.com', `https://example.com/${'a'.repeat(3000)}`]) {
    assert.equal(isSafeExternal(url), false, String(url).slice(0, 40));
  }
});
