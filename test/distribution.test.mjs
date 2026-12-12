import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {version,dataRoot} from '../plugins/codex-history-graph/lib/runtime.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const json=async path=>JSON.parse(await readFile(path,'utf8'));
test('marketplace points to a complete relocatable plugin, release versions agree',async()=>{
  const catalog=await json(join(root,'.agents/plugins/marketplace.json'));
  const [{source,name}]=catalog.plugins;
  const plugin=join(root,source.path);
  assert.equal((await json(join(plugin,'plugin.json'))).name,name);
  for (const dir of [root,plugin])assert.equal((await json(join(dir,'package.json'))).version,version);
  const {mcpServers}=await json(join(plugin,'mcp.json'));
  assert.deepEqual(mcpServers['history-graph'].args,['${PLUGIN_ROOT}/mcp.mjs']);
  await readFile(join(plugin,'skills/history-graph/SKILL.md'));
  for (const file of await readdir(plugin,{recursive:true})){
    assert.doesNotMatch(file,/(source-location\.json|\.sqlite|\.data|\.log$|\.app\/)/);
  }
});
test('data directories are independent of plugin version and working directory',()=>{
  assert.equal(dataRoot({},'/test/home','darwin'),join('/test/home','Library','Application Support','Codex History Graph'));
  assert.equal(dataRoot({XDG_DATA_HOME:'/test/storage'},'/test/home','linux'),join('/test/storage','codex-history-graph'));
  assert.equal(dataRoot({CODEX_GRAPH_DATA:'/test/override'},'/test/home','darwin'),'/test/override');
});
