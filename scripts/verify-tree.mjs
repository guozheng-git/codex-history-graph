// Local codex app-server, disposable HOME, synthetic completed turns. No inference.
import {mkdtemp, mkdir, writeFile, realpath, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {CodexRPC} from '../plugins/codex-history-graph/lib/rpc.mjs';
import {previewRepairs,applyRepairs} from '../plugins/codex-history-graph/lib/tree.mjs';
import {GraphService} from '../plugins/codex-history-graph/lib/service.mjs';
import {Store} from '../plugins/codex-history-graph/lib/store.mjs';

const home=await realpath(await mkdtemp(join(tmpdir(),'graph-tree-')));
const cwd=join(home,'workspace'), dir=join(home,'.codex','sessions','2026','01','01');
const rpc=new CodexRPC({command:'codex',mode:'stdio'}), store=new Store(':memory:');
try {
  await mkdir(dir,{recursive:true}); await mkdir(cwd);
  process.chdir(cwd);
  const path=process.env.PATH;
  for(const key of Object.keys(process.env))delete process.env[key];
  Object.assign(process.env,{PATH:path,HOME:home,CODEX_HOME:join(home,'.codex'),TMPDIR:home,LANG:'en_US.UTF-8'});
  const id=randomUUID(),turns=[randomUUID(),randomUUID(),randomUUID()];
  const rows=[],add=(type,payload)=>rows.push(JSON.stringify({timestamp:new Date(Date.UTC(2026,0,1,0,0,rows.length)).toISOString(),type,payload}));
  add('session_meta',{id,timestamp:'2026-01-01T00:00:00Z',cwd,originator:'codex_cli_rs',cli_version:'0.100.0',source:'cli',model_provider:'openai'});
  for(const [i,turn_id] of turns.entries()){
    const event=(type,params)=>add('event_msg',{type,...params});
    event('task_started',{turn_id});
    event('user_message',{message:'Example '+i,images:[],local_images:[],text_elements:[]});
    add('response_item',{type:'message',role:'user',content:[{type:'input_text',text:'Example '+i}]});
    event('agent_message',{message:'Answer '+i});
    event('task_complete',{turn_id,last_agent_message:'Answer '+i});
  }
  await writeFile(join(dir,'rollout-2026-01-01T00-00-00-'+id+'.jsonl'),rows.join('\n')+'\n');
  const service=new GraphService(rpc,store);
  await rpc.connect();
  await rpc.request('thread/list',{limit:100});
  const {project}=await rpc.request('project/create',{name:'Sample',roots:[{path:cwd}],idempotencyKey:randomUUID()});
  await rpc.request('thread/metadata/update',{threadId:id,projectId:project.id});
  assert.equal((await service.read(id)).projectId,project.id);
  assert.deepEqual((await service.turns(id,'summary')).map(t=>t.id),turns);
  const fork=await service.fork({threadId:id,turnId:turns[1],requestId:randomUUID()});
  const child=await service.read(fork.threadId);
  assert.equal(fork.verified,true);
  assert.equal(child.projectId,project.id);
  assert.equal(child.forkedFromId,id);
  assert.deepEqual((await service.turns(child.id,'summary')).map(t=>t.id),turns.slice(0,2));
  const sibling=await service.fork({threadId:id,turnId:turns[0],requestId:randomUUID()});
  assert.equal(sibling.verified,true);
  const active=async()=> (await rpc.request('thread/list',{limit:100,archived:false})).data;
  const graph=await service.graph(child.id,await active());
  assert.equal(graph.rootId,id);
  assert.equal(graph.nodes.filter(n=>n.pending).length,2);
  assert.equal(graph.nodes.filter(n=>!n.pending).length,3);
  console.log('✓ Real app-server fork boundaries, parent, project, two pending siblings');
  await rpc.request('thread/metadata/update',{threadId:child.id,projectId:''});
  const plan=await previewRepairs(service,await active());
  assert.deepEqual(plan.items.map(t=>t.id),[child.id]);
  assert.equal((await service.read(child.id)).projectId,null);
  assert.equal((await applyRepairs(service,await active(),plan.token,[child.id])).updated,1);
  assert.equal((await service.read(child.id)).projectId,project.id);
  assert.equal((await previewRepairs(service,await active())).items.length,0);
  console.log('✓ Project repair, preview, read-back and no repeat candidates');
  await rpc.request('thread/metadata/update',{threadId:id,projectId:''});
  const legacy=await service.fork({threadId:id,turnId:turns[1],requestId:randomUUID()});
  assert.equal(legacy.verified,true);
  assert.equal((await service.read(legacy.threadId)).projectId,project.id);
  console.log('✓ Unassigned parent with unique project root');
} finally {
  const exited=rpc.child && new Promise(resolve=>rpc.child.once('close',resolve));
  rpc.close();store.close();await exited;process.chdir(tmpdir());await rm(home,{recursive:true,force:true});
}
