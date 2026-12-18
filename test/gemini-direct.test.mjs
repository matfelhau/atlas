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

import { reserve, finish, runTask } from '../scripts/gemini-direct.mjs';
const now = new Date('2026-12-18T15:00Z');
const owner = (body,id=5) => ({body,id,user:event.comment.user,created_at:now.toISOString(),updated_at:now.toISOString()});
function queue(...items) {
  const posted = [];
  return {
    posted, items, open:true,
    async active() { return this.open; },
    async *comments() { for (const item of items) yield item; },
    async read(id) { return items.find(c=>c.id===id); },
    async post(body) {
      const entry = {...owner(body,100+posted.length), user:{login:'github-actions[bot]',type:'Bot'}};
      items.push(entry); posted.push(entry); return entry.id;
    },
    async update(id,body) { posted.find(x=>x.id===id).body=body; }
  };
}
test('oldest pending owner request wins across pages, independent of other conversations', async () => {
  const q=queue(owner('private discussion'), owner('/gemini G04 ask Test demo isolation?',8),
    owner('/gemini G03 sync',7),owner('/gemini G03 profiles',9));
  const first=await reserve(q,now);
  assert.equal(first.id,'G03');
  assert.equal(q.posted.length,1);
  await finish(q,first,'hello @someone');
  assert.match(q.posted[0].body,/hello ＠someone/);
  const second=await reserve(q,now);
  assert.equal(second.id,'G04');
  assert.equal(second.question,'Test demo isolation?');
  assert.equal(await reserve(q,now),null);
});
test('failure and interrupted runs count once and enforce rolling quota',async()=>{
  const q=queue(...[3,4,5,6].map(n=>owner('/gemini G0'+n+' restore',n)));
  await finish(q,await reserve(q,now),null);
  assert.match(q.posted[0].body,/feilet/);
  for (const id of ['G04','G05']) assert.equal((await reserve(q,now)).id,id);
  assert.equal(await reserve(q,now),null);
  assert.equal((await reserve(q,new Date(+now+86401000))).id,'G06');
});
test('closed queue, outsiders, forged replies, edited or sensitive input',async()=>{
  const q=queue({...owner('/gemini G03 sync'),user:{login:'somebody',type:'User'}},
    {...owner('/gemini G04 sync'),updated_at:'later'},owner('/gemini G05 ask API_KEY=abcd'),
    owner('/gemini G06 ask see https://example.org'),owner('/gemini G07 ask a@b.example'),
    owner('/gemini G08 ask '+ 'z'.repeat(601)),owner('/gemini G09 ask private\nmore'),
    owner('**Gemini · G10 · sync**'));
  assert.equal(await reserve(q,now),null);
  q.items.push(owner('/gemini G10 sync',10));
  q.open=false;
  assert.equal(await reserve(q,now),null);
  q.open=true;
  assert.equal((await reserve(q,now)).id,'G10');
});
test('one API request contains only selected question and no other issue data',async()=>{
  const q=queue(owner('never disclose'),owner('/gemini G11 ask Hvordan teste demo?',6));
  const task=await reserve(q,now);
  let calls=0;
  const result=await runTask(task,'dummy',async(url,init)=>{
    calls++;
    assert.match(init.body,/Hvordan teste demo/);
    assert.doesNotMatch(init.body,/never disclose|dummy|tools/);
    return Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:'OK'}]}]});
  });
  assert.equal(result,'OK'); assert.equal(calls,1);
});
test('workflow serializes queue, excludes reruns and separates credentials',()=>{
  const y=readFileSync(new URL('../.github/workflows/gemini-direct.yml',import.meta.url),'utf8');
  for(const token of ['schedule:', 'issue_comment:', 'github.run_attempt == 1','github.event.issue.number == 310',
    'persist-credentials: false','cancel-in-progress: false','reserve(channel(github))','finish(channel(github)','issues: write','group: atlas-gemini-310']) assert.ok(y.includes(token),token);
  assert.equal(y.match(/secrets\.GEMINI_API_KEY/g)?.length,1);
  assert.doesNotMatch(y,/\$\{\{[^}]*comment.body|contents: write|pull_request_target/);
});

test('real channel adapter reads only issue 310 and updates only its own reservation',async()=>{
  const {channel}=await import('../scripts/gemini-direct.mjs');
  const issue={owner:'matfelhau',repo:'atlas',issue_number:310};
  const calls=[];
  const issues={
    get:async args=>{assert.deepEqual(args,issue);return {data:{state:'open'}};},
    getComment:async args=>{
      assert.deepEqual(args,{owner:issue.owner,repo:issue.repo,comment_id:5});
      return {data:{...owner('/gemini G03 ask Test demo?'),issue_url:'https://api.github.com/repos/matfelhau/atlas/issues/310'}};
    },
    listComments(){},
    createComment:async args=>{calls.push(args);return {data:{id:55}};},
    updateComment:async args=>calls.push(args)
  };
  const q=channel({rest:{issues},paginate:{async *iterator(method,args){
    assert.equal(method,issues.listComments); assert.deepEqual(args,{...issue,per_page:100});
    yield {data:[owner('other')]}; yield {data:[owner('/gemini G03 ask Test demo?')]};
  }}});
  const t=await reserve(q,now);
  await finish(q,t,'test');
  assert.deepEqual(calls[0],{...issue,body:calls[0].body});
  assert.deepEqual(calls[1],{owner:issue.owner,repo:issue.repo,comment_id:55,body:report('G03','ask','test')});
});

test('synthetic key-shaped questions never reserve or call the API', async()=>{
  for(const key of ['AIza'+'Z'.repeat(35),'x'.repeat(33),'AIza'+'3'.repeat(20)]) {
    const q=queue(owner('/gemini G03 ask '+key));
    assert.equal(await reserve(q,now),null);
    assert.equal(q.posted.length,0);
  }
});

test('withdrawals between listing and reservation never reach Google',async()=>{
  for(const change of ['edit','deleted','locked','foreign','replaced']) {
    const source=owner('/gemini G03 ask Test demo?');
    const q=queue(source);
    const post=q.post.bind(q);
    q.post=async body=>{
      const id=await post(body);
      if(change==='locked') q.open=false;
      if(change==='edit') source.body='cancelled';
      if(change==='deleted') q.read=async()=>null;
      if(change==='foreign') source.user={login:'other',type:'User'};
      if(change==='replaced') source.body='/gemini G03 ask Another task?';
      return id;
    };
    assert.equal(await reserve(q,now),null,change);
    assert.match(q.posted[0].body,/avbrutt/i);
  }
});
