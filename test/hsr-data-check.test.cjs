const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkHsr } = require('../scripts/data-check.cjs');

const local = [{ name: 'Test One', element: 'Ice', path: 'To Be Announced', rarity: 5 }];
const row = (name, path) => ({
  name,
  filter_values: {
    character_rarity: { values: ['5-Star'] },
    character_combat_type: { values: ['Ice'] },
    ...(path && { character_paths: { values: [path] } }),
  },
});
const page = (list, total = list.length) => Response.json({ retcode: 0, data: { list, total } });

test('HoYoWiki check reads all pages, reports additions and path announcements', async () => {
  const seen = [];
  const issues = await checkHsr(local, async (url, options) => {
    assert.equal(url, 'https://sg-wiki-api.hoyolab.com/hoyowiki/hsr/wapi/get_entry_page_list');
    assert.equal(options.headers['x-rpc-language'], 'en-us');
    assert.equal(options.headers.Origin, 'https://wiki.hoyolab.com');
    assert.equal(options.headers.Referer, 'https://wiki.hoyolab.com/');
    const body = JSON.parse(options.body);
    assert.equal(body.menu_id, '104');
    seen.push(body.page_num);
    return page([body.page_num === 1 ? row('Test One', 'Harmony') : row('New • Hero')], 2);
  });
  assert.deepEqual(seen, [1, 2]);
  assert.match(issues.join(' '), /Test One/);
  assert.match(issues.join(' '), /New • Hero/);
});

test('unchanged catalogue accepts a still unannounced path', async () => {
  assert.deepEqual(await checkHsr(local, async () => page([row('Test One')])), []);
});

test('offline, invalid, duplicate and truncated responses never count as current', async () => {
  for (const request of [
    async () => { throw new Error('offline'); },
    async () => new Response('', { status: 503 }),
    async () => Response.json({ retcode: 1, data: null }),
    async () => page([{}]),
    async () => page([row('Test One'), row('Test One')]),
    async () => page([], 2),
  ]) await assert.rejects(checkHsr(local, request));
});
