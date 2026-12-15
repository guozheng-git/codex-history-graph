import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {Script} from 'node:vm';
import {Catalog} from '../plugins/codex-history-graph/lib/catalog.mjs';
import {overview,overviewLayout,groupPath} from '../plugins/codex-history-graph/public/overview.js';

test('index scans all pages, deduplicates rows, merges concurrent reads and detects missing sessions',async()=>{
  const calls=[];
  let tail=[{id:'b'},{id:'c'}];
  const service={archived:new Set(),async list({cursor}={}){
    calls.push(cursor);
    return cursor?{threads:tail}:{threads:[{id:'a'},{id:'b'}],nextCursor:'page2'};
  }};
  const index=new Catalog(service);
  const [a,b]=await Promise.all([index.get(),index.get()]);
  assert.equal(a,b);assert.deepEqual(a.threads.map(t=>t.id),['a','b','c']);
  assert.deepEqual(calls,[undefined,'page2']);
  tail=[{id:'new'}];index.at=0;
  await index.get();assert.equal(calls.length,3);
  assert.deepEqual((await index.get(true)).threads.map(t=>t.id),['a','b','new']);
  assert.ok(service.archived.has('c'));
});
test('catalog detects repeated cursors',async()=>{
  const index=new Catalog({list:async()=>({threads:[],nextCursor:'same'})});
  await assert.rejects(index.get(),/分页/);
});
test('27 sessions form 3 separate project groups with no false lineage or overlapping labels',()=>{
  const rows=Array.from({length:27},(_,i)=>({id:String(i),cwd:'/dir/'+(i%3),name:'会话 '+i}));
  const graph=overview(rows);
  assert.equal(graph.nodes.length,30);
  assert.ok(graph.edges.every(e=>e.type==='group'&&e.from.startsWith('dir:')));
  for(const w of [235,320,675,1280]){
    const tree=overviewLayout(graph,new Set(),w);
    assert.equal(tree.positions.size,30);
    const nodes=[...tree.positions.values()];
    for(const [i,a] of nodes.entries()){
      assert.ok(a.x+a.w<=w);
      for(const b of nodes.slice(i+1))assert.ok(Math.abs(a.y-b.y)>=34 || a.x+a.w<=b.x || b.x+b.w<=a.x);
    }
    for(const edge of graph.edges)assert.doesNotMatch(groupPath(tree.positions.get(edge.from),tree.positions.get(edge.to)),/undefined|NaN/);
    assert.equal(overviewLayout(graph,new Set(['dir:/dir/0']),w).positions.size,21);
  }
});
test('MCP entrypoints and inline resource require no API token, unsupported tools are blocked',async t=>{
  const child=spawn(process.execPath,['mcp.mjs'],{cwd:new URL('../plugins/codex-history-graph/',import.meta.url),stdio:['pipe','pipe','inherit']});
  t.after(()=>child.kill());
  const lines=createInterface({input:child.stdout});
  let id=0;
  async function call(method,params={}){
    const reply=once(lines,'line',{signal:AbortSignal.timeout(4000)});
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n');
    const {result}=JSON.parse((await reply)[0]);return result;
  }
  assert.equal((await call('initialize',{protocolVersion:'2025-11-25'})).serverInfo.version,'0.5.1');
  const {tools}=await call('tools/list');
  assert.deepEqual(tools[0]._meta['openai/ui'].entrypoints.map(e=>e.type),['global','thread']);
  assert.ok(tools.every(t=>t._meta.ui.visibility.join()==='app'));
  const uri=tools[0]._meta.ui.resourceUri;
  const {contents:[item]}=await call('resources/read',{uri});
  assert.equal(item.mimeType,'text/html;profile=mcp-app');
  assert.doesNotMatch(item.text,/src="\/app.js"|#[a-f0-9]{64}/);
  assert.match(item.text,/ui\/initialize/);
  new Script(item.text.split('<script type="module">')[1].split('</script>')[0]);
  assert.equal((await call('tools/call',{name:'graph_read',arguments:{action:'archive',params:{}}})).isError,true);
});
