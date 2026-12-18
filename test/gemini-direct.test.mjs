import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { command, report } from '../scripts/gemini-direct.mjs';

const event = { action:'created', repository:{full_name:'matfelhau/atlas'}, issue:{number:310,state:'open'},
  comment:{body:'/gemini G03 sync',user:{login:'matfelhau',type:'User'}} };
test('only exact new owner commands in the open pilot issue work', () => {
  for (const topic of ['restore','sync','profiles']) {
    assert.deepEqual(command({...event,comment:{...event.comment,body:'/gemini G03 '+topic}}), {id:'G03',topic});
  }
  for (const bad of [{action:'edited'}, {repository:{full_name:'other/atlas'}}, {issue:{number:210,state:'open'}},
    {issue:{...event.issue,pull_request:{}}}, {issue:{...event.issue,state:'closed'}},
    {comment:{...event.comment,user:{login:'other',type:'User'}}},
    {comment:{...event.comment,user:{login:'matfelhau',type:'Bot'}}}]) assert.equal(command({...event,...bad}),null);
  for (const body of ['/gemini G01 sync','/gemini G02 restore','/gemini G03 other','/gemini G03 sync\nprivate','/gemini G04 sync $()']) {
    assert.equal(command({...event,comment:{...event.comment,body}}),null);
  }
});
test('advice is bounded inert text, not mentions or rendered images', () => {
  const out = report('G03','sync','~~~\n@someone ![x](https://example.org)\n'+'y'.repeat(80000));
  assert.ok(out.startsWith('**Gemini · G03 · sync**'));
  assert.ok(out.length < 16000);
  assert.doesNotMatch(out, /@/);
  assert.ok(out.includes('    ~~~\n    ＠someone ![x]'));
  assert.match(out,/avkortet/);
});
test('direct workflow avoids reruns, arbitrary text, duplicate IDs and token persistence', () => {
  const y = readFileSync(new URL('../.github/workflows/gemini-direct.yml', import.meta.url),'utf8');
  assert.match(y,/issue_comment:\s+types: \[created\]/);
  for (const token of ['github.run_attempt == 1','github.event.issue.number == 310','persist-credentials: false','pending(context.payload, pages)','listComments','createComment','issues: write']) assert.ok(y.includes(token),token);
  assert.equal(y.match(/secrets\.GEMINI_API_KEY/g)?.length,1);
  assert.doesNotMatch(y,/\$\{\{[^}]*comment.body|contents: write|schedule:/);
});

test('duplicate command or earlier answer on later page suppresses the API call', async () => {
  const {pending} = await import('../scripts/gemini-direct.mjs');
  async function* pages(c) { yield {data:[]}; yield {data:[c]}; }
  const current = {...event,comment:{...event.comment,id:123}};
  assert.equal(await pending(current,pages({...event.comment,id:100})),null);
  assert.equal(await pending(current,pages({user:{login:'github-actions[bot]'},body:'**Gemini · G03 · sync**'})),null);
  assert.deepEqual(await pending(current,pages(current.comment)), {id:'G03',topic:'sync'});
});
