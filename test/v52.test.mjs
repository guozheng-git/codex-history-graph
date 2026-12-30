import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkConsistency} from '../plugins/codex-history-graph/lib/consistency.mjs';
import {Catalog} from '../plugins/codex-history-graph/lib/catalog.mjs';
import {GraphService} from '../plugins/codex-history-graph/lib/service.mjs';
import {DemoRPC} from '../plugins/codex-history-graph/lib/demo.mjs';
import {overview,searchCatalog} from '../plugins/codex-history-graph/public/overview.js';
import {createApp} from '../plugins/codex-history-graph/server.mjs';

function fixture(){
  const rpc=new DemoRPC(),calls=[];
  const [parent,child]=rpc.threads;
  parent.cwd=child.cwd='/shared';
  const listed=rpc.threads.map(t=>({...t}));
  const projects=[{id:'one',name:'One',roots:[{path:'/shared'}]},
    {id:'two',name:'Two',roots:[{path:'/shared'},{path:'/new'}]}];
  const request=rpc.request.bind(rpc);
  rpc.request=async (method,params)=>{
    calls.push([method,params]);
    if(method==='project/list')return {data:projects};
    if(method==='thread/list')return params.cursor?{data:listed.slice(1)}:{data:listed.slice(0,1),nextCursor:'tail'};
    if(method==='thread/read' && rpc.fail===params.threadId)throw Error('temporarily unavailable');
    return request(method,params);
  };
  const service=new GraphService(rpc,{get:()=>({})});
  const catalog=new Catalog(service);
  return {rpc,parent,child,listed,catalog,calls,read:async force=> (await service.searchable(await catalog.get(force),force)).threads};
}

test('stale list and timestamp, shared root and moved child on the second page',async()=>{
  const {read,child,calls}=fixture();
  child.cwd='/new';
  const rows=await read();
  assert.equal(rows[0].projectId,undefined);
  assert.equal(rows[1].cwd,'/new');
  assert.equal(rows[1].projectId,'two');
  assert.equal(rows[1].forkedFromId,rows[0].id);
  assert.deepEqual(overview(rows).nodes.filter(n=>n.project).map(n=>n.label),['shared','Two']);
  assert.deepEqual(searchCatalog(rows,'/new').map(x=>x.session.id),[child.id]);
  assert.deepEqual(calls.filter(([m])=>m==='thread/read').map(([,p])=>p.includeTurns),[false,false]);
  assert.ok(calls.every(([m])=>['thread/list','thread/read','project/list'].includes(m)));
});

test('normal polls reuse locations, forced and periodic reads detect moves without a new turn',async t=>{
  t.mock.timers.enable({apis:['Date'],now:1700000000000});
  const {read,child,listed,calls,catalog}=fixture();
  await read();
  child.cwd='/new';
  const reads=()=>calls.filter(([m])=>m==='thread/read').length;
  const count=reads();
  for(let i=0;i<6;i++){
    t.mock.timers.tick(5000);
    listed[0].updatedAt++;
    await read();
  }
  assert.equal(reads(),count);
  t.mock.timers.tick(31000);
  assert.equal((await read())[1].cwd,'/new');
  assert.equal(reads(),count+2);
  child.projectId='one';
  assert.equal((await read(true))[1].projectName,'One');
  child.projectId='two';
  const before=reads();
  const [a,b]=await Promise.all([catalog.get(true),catalog.get(true)]);
  assert.equal(a.threads[1].projectId,'two');
  assert.deepEqual(a,b);
  assert.equal(reads(),before+2);
});

test('failed detail keeps the last correction only for a matching listing, recovery, archive and restore',async()=>{
  const {read,child,listed,rpc}=fixture();
  child.cwd='/new';
  await read();
  rpc.fail=child.id;
  assert.equal((await read(true))[1].cwd,'/new');
  listed[1].cwd='/third';
  assert.equal((await read(true))[1].cwd,'/third');
  rpc.fail=null;
  assert.equal((await read(true))[1].cwd,'/new');
  const old=listed.pop();
  assert.equal((await read(true)).length,1);
  rpc.fail=child.id;
  listed.push(old);
  assert.equal((await read(true))[1].cwd,'/third');
});

test('HTTP refresh relocates a pinned, starred and renamed node without changing identity or writing to Codex',async t=>{
  const {rpc,child,calls}=fixture();
  const dataDir=await mkdtemp(join(tmpdir(),'history-location-'));
  const app=await createApp({dataDir,rpc,port:0});
  t.after(async()=>{await app.close();await rm(dataDir,{recursive:true,force:true})});
  async function call(path,data){
    const res=await fetch(new URL('/api/'+path,app.url),{method:data?'POST':'GET',headers:{'X-Graph-Token':app.token},body:JSON.stringify(data)});
    assert.equal(res.status,200);return res.json();
  }
  const id=child.id+':turn-5';
  await call('catalog');
  await call('pin',{op:'add',id});
  await call('label',{id,label:'Kept'});
  await call('favorite',{id,enabled:true});
  child.cwd='/new';
  calls.length=0;
  const result=await call('catalog?force=1');
  assert.equal(result.threads[1].projectName,'Two');
  assert.deepEqual(result.threads[1].customNodes,[{id,label:'Kept'}]);
  assert.equal(result.pins.items[0].id,id);
  assert.equal(result.pins.items[0].label,'Kept');
  assert.ok(calls.every(([m])=>['thread/list','thread/read','project/list'].includes(m)));
  const graph=await call('graph?threadId='+child.id);
  assert.equal(graph.nodes.find(n=>n.id===id).favorite,true);
  assert.equal(graph.rootId,'demo-main');
});

test('file checks for the same turn start a new baseline after a move',async()=>{
  const snapshots=new Map();
  const thread={id:'moved',cwd:'/old'};
  const scan=async cwd=>({cwd,files:{a:cwd},skipped:[],complete:true});
  const check=()=>checkConsistency({thread,turns:[{id:'1'}],turnId:'1',store:snapshots,scan});
  await check();
  assert.equal((await check()).baselineKind,'observation');
  thread.cwd='/new';
  const next=await check();
  assert.equal(next.baselineKind,'none');
  assert.deepEqual(next.changes,[]);
  assert.equal(snapshots.get('snapshot:moved').cwd,'/new');
});

test('a new listed location invalidates cached detail without waiting for the full scan',async()=>{
  const {parent,listed,read,catalog,calls}=fixture();
  await read();
  listed[0].cwd=parent.cwd='/new';
  catalog.at=0;
  calls.length=0;
  assert.equal((await read())[0].projectName,'Two');
  assert.deepEqual(calls.filter(([m])=>m==='thread/read').map(([,p])=>p.threadId),[parent.id]);
});
