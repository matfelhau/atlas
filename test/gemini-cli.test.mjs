import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reserve } from '../scripts/gemini-direct.mjs';
import { prepare, publish } from '../scripts/gemini-cli.mjs';

const now = new Date('2026-12-18T17:00Z');
const owner = {login:'matfelhau', type:'User'};
function fixture(pr=false) {
  const event = {action:'created',repository:{full_name:'matfelhau/atlas',private:false},
    issue:{number:14,state:'open',title:'App',body:'offline',...(pr?{pull_request:{}}:{})},
    comment:{user:owner,id:123,body:'@gemini-cli '+(pr?'/review':'/triage'),created_at:'t',updated_at:'t'}};
  const items=[], replies=[];
  const queue={active:async()=>true,async *comments(){yield* items;},async post(body){
    items.push({user:{type:'Bot',login:'github-actions[bot]'},body,created_at:now.toISOString()});
    return 99;
  }};
  const api={async getComment(){return {data:{...event.comment,issue_url:'https://api.github.com/repos/matfelhau/atlas/issues/14'}};},
    async listFiles(){return {data:[{filename:'src/a.js',patch:'+fix'},{filename:'.env',patch:'hidden'}]};},
    async get(){return {data:{...event.issue,head:{sha:'a'.repeat(40),repo:{full_name:'matfelhau/atlas'}}}};},
    async createComment(args){replies.push(args);}};
  return {event,queue,items,replies,api,github:{rest:{issues:api,pulls:api}}};
}
test('only explicit owner commands on open public Atlas threads',async()=>{
  for(const mutate of [e=>e.comment.user={login:'guest'},e=>e.issue.state='closed',e=>e.action='edited',
    e=>e.repository.private=true,e=>e.repository.full_name='fork/atlas',e=>e.comment.body='/gemini G03 sync',
    e=>e.comment.body+='\nother',e=>e.comment.body='@gemini-cli /review',e=>e.comment.updated_at='edit']) {
    const f=fixture(); mutate(f.event);
    assert.equal(await prepare(f.github,f.event,f.queue,now),null);
    assert.equal(f.items.length,0);
  }
});
test('one receipt per request, answers posted as inert text to original thread',async()=>{
  const f=fixture();
  const t=await prepare(f.github,f.event,f.queue,now);
  assert.match(t.prompt,/offline/);
  assert.equal(await prepare(f.github,f.event,f.queue,now),null);
  await publish(f.github,f.event,'@user ![example](https://bad.example)');
  assert.equal(f.replies[0].issue_number,14);
  assert.match(f.replies[0].body,/    ＠user/);
});
test('review uses same-repo supported patches only, excludes secrets and rejects stale source',async()=>{
  const f=fixture(true);
  const t=await prepare(f.github,f.event,f.queue,now);
  assert.match(t.prompt,/\+fix/);
  assert.doesNotMatch(t.prompt,/hidden/);
  for(const bad of ['source','fork','key']){
    const b=fixture(true);
    if(bad==='source') b.api.getComment=async()=>({data:{body:'withdrawn'}});
    if(bad==='fork') b.api.get=async()=>({data:{head:{repo:{full_name:'fork/atlas'}}}});
    if(bad==='key') b.event.issue.body='AIza'+'A'.repeat(35);
    assert.equal(await prepare(b.github,b.event,b.queue,now),null);
  }
});
test('both routes respect the same rolling limit including failed reservations',async()=>{
  const f=fixture();
  for(const id of [1,2,3]) {
    f.event.comment.id=id;
    assert.ok(await prepare(f.github,f.event,f.queue,now));
  }
  f.event.comment.id=4;
  assert.equal(await prepare(f.github,f.event,f.queue,now),null);
  f.items.push({id:10,user:owner,body:'/gemini G11 sync'});
  assert.equal(await reserve(f.queue,now),null);
  const b=fixture();
  for(const id of [11,12,13]) await b.queue.post('**Gemini · G'+id+' · sync**');
  assert.equal(await prepare(b.github,b.event,b.queue,now),null);
});
test('isolated model job has no repo checkout or write token and never runs on a schedule',()=>{
  const y=readFileSync(new URL('../.github/workflows/gemini-cli.yml',import.meta.url),'utf8');
  const model=y.split('\n  analyze:')[1].split('\n  reply:')[0];
  assert.match(model,/permissions: \{\}/);
  assert.match(model,/google-github-actions\/run-gemini-cli@[a-f0-9]{40}/);
  assert.doesNotMatch(model,/checkout|github.token|GITHUB_TOKEN|issues: write/);
  assert.match(y,/github.run_attempt == 1/);
  assert.doesNotMatch(y,/schedule:|pull_request_target|contents: write/);
  assert.equal(y.match(/secrets\./g).length,1);
});

test('withdrawn command, changed PR or closed source is skipped before analysis',async()=>{
  for(const change of ['withdraw','changed','closed']) {
    const f=fixture(true);
    if(change==='withdraw') f.queue.post=async()=>{f.event.comment.body='cancelled';return 99;};
    if(change==='closed') f.api.get=async()=>({data:{...f.event.issue,state:'closed',head:{sha:'a'.repeat(40),repo:{full_name:'matfelhau/atlas'}}}});
    if(change==='changed'){
      let count=0;
      f.api.get=async()=>({data:{...f.event.issue,head:{sha:String(++count).repeat(40),repo:{full_name:'matfelhau/atlas'}}}});
    }
    assert.equal(await prepare(f.github,f.event,f.queue,now),null,change);
  }
});
test('new CLI answer is never treated as a second reservation in the shared channel',async()=>{
  const f=fixture();
  await publish(f.github,f.event,'analysis');
  assert.doesNotMatch(f.replies[0].body,/^\*\*Gemini CLI · C\d+/);
  await publish(f.github,f.event,'AIza'+'z'.repeat(35));
  assert.doesNotMatch(f.replies[1].body,/AIza/);
});

test('quoted credentials in raw source never reach Gemini',async()=>{
  for(const patch of ['+const password = "example123456";','+"token": "example123456"']) {
    const f=fixture(true);
    f.api.listFiles=async()=>({data:[{filename:'src/example.js',patch}]});
    assert.equal(await prepare(f.github,f.event,f.queue,now),null);
    assert.equal(f.items.length,0);
  }
});
test('partial reruns cannot rerun either the paid step or comment job',()=>{
  const y=readFileSync(new URL('../.github/workflows/gemini-cli.yml',import.meta.url),'utf8');
  for(const job of ['prepare','analyze','reply']){
    const gate=y.split('\n  '+job+':')[1].split('runs-on:')[0];
    assert.match(gate,/github.run_attempt == 1/);
  }
});
test('moving PR head invalidates both reserved request and stale output',async()=>{
  const f=fixture(true);
  const move=()=>{f.api.get=async()=>({data:{...f.event.issue,head:{sha:'b'.repeat(40),repo:{full_name:'matfelhau/atlas'}}}});};
  f.queue.post=async()=>{move();return 99;};
  assert.equal(await prepare(f.github,f.event,f.queue,now),null);
  await publish(f.github,f.event,'stale','a'.repeat(40));
  assert.equal(f.replies.length,0);
});

test('reply can read the current revision but cannot write pull requests or code',()=>{
  const y=readFileSync(new URL('../.github/workflows/gemini-cli.yml',import.meta.url),'utf8');
  const job=y.split('\n  reply:')[1];
  assert.match(job,/pull-requests: read/);
  assert.doesNotMatch(job,/pull-requests: write|contents: write/);
});
test('CLI can start unattended only in its dedicated checkout-free job',()=>{
  const y=readFileSync(new URL('../.github/workflows/gemini-cli.yml',import.meta.url),'utf8');
  assert.equal(y.match(/GEMINI_CLI_TRUST_WORKSPACE/g)?.length,1);
  const model=y.split('\n  analyze:')[1].split('\n  reply:')[0];
  assert.match(model,/GEMINI_CLI_TRUST_WORKSPACE: 'true'/);
  assert.match(model,/"tools": \{"core": \[\]\}/);
  assert.doesNotMatch(model,/checkout|download-artifact/);
});
