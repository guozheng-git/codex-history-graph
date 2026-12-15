import {createInterface} from 'node:readline';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const uri='ui://history-graph/map-v3', mimeType='text/html;profile=mcp-app';
const resource={uri,name:'对话图谱',mimeType};
const read=file=>readFile(new URL('./public/'+file,import.meta.url),'utf8');
async function page(){
  const [html,style,layout,overview,pins,bridge,app]=await Promise.all(['index.html','style.css','layout.js','overview.js','pins.js','bridge.js','app.js'].map(read));
  const script=[bridge,layout,overview,pins,app].join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'');
  return html.replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+style+'</style>')
    .replace('<script type="module" src="/app.js"></script>',()=>'<script type="module">'+script+'</script>');
}
const allowed={graph_read:['repairs','catalog','graph','threads','consistency'],graph_action:['pin','repair','verify','open','float','label','favorite','rename','archive','reference','fork']};
const tools=[{name:'history_graph',title:'对话图谱',description:'打开本机的极简对话图谱。',inputSchema:{type:'object',properties:{},additionalProperties:false},
  annotations:{readOnlyHint:true,openWorldHint:false},_meta:{ui:{resourceUri:uri,visibility:['app']},'openai/ui':{entrypoints:[{type:'global'},{type:'thread'}]}}},
  ...Object.entries(allowed).map(([name,choices])=>({name,description:name==='graph_read'?'读取本机图谱索引或所选节点':'执行用户在图谱中选择的操作',
    inputSchema:{type:'object',properties:{action:{type:'string',enum:choices},params:{type:'object'}},required:['action','params'],additionalProperties:false},
    annotations:{readOnlyHint:name==='graph_read',destructiveHint:name!=='graph_read',openWorldHint:false},_meta:{ui:{visibility:['app']}}}))];
let local;
async function launch(){
  const file=fileURLToPath(new URL('./launch.mjs',import.meta.url));
  const {stdout}=await promisify(execFile)(process.execPath,[file],{timeout:15000});
  const base=new URL(stdout.trim());
  if(base.protocol!=='http:' || base.hostname!=='127.0.0.1'||!/^#[a-f0-9]{64}$/.test(base.hash))throw Error('本地图谱服务不可用');
  return base;
}
async function invoke({name,arguments:args}){
  if(name==='history_graph')return {content:[]};
  const {action,params}=args||{};
  if(!Object.hasOwn(allowed,name)||!allowed[name].includes(action)||!params||typeof params!=='object'||Array.isArray(params))throw Error('图谱操作无效');
  const get=name==='graph_read';
  local??=launch();
  const base=await local;
  const url=new URL('/api/'+action,base);
  if(get)url.search=new URLSearchParams(params);
  const res=await fetch(url,{method:get?'GET':'POST',headers:{'X-Graph-Token':base.hash.slice(1),'Content-Type':'application/json'},
    body:get?undefined:JSON.stringify(params),redirect:'error',signal:AbortSignal.timeout(55000)});
  const value=await res.json();
  if(!res.ok)throw Error(value.error||'操作未完成');
  return {content:[],_meta:{value}};
}
async function handle({method,params}){
  switch(method){
    case 'initialize':return {protocolVersion:params.protocolVersion,serverInfo:{name:'history-graph',version:'0.5.1'},capabilities:{tools:{},resources:{}}};
    case 'ping':return {};
    case 'tools/list':return {tools};
    case 'resources/list':return {resources:[resource]};
    case 'resources/templates/list':return {resourceTemplates:[]};
    case 'resources/read':if(params.uri!==uri)throw Error('未知资源');return {contents:[{...resource,text:await page()}]};
    case 'tools/call':try{return await invoke(params)}catch(e){local=null;return {isError:true,content:[{type:'text',text:e.message}]}}
    default:throw Error('方法不支持');
  }
}
const send=message=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n');
createInterface({input:process.stdin}).on('line',async line=>{
  let message;
  try{
    message=JSON.parse(line);
    if(message.id===undefined)return;
    send({id:message.id,result:await handle(message)});
  }catch(e){send({id:message?.id??null,error:{code:message?-32601:-32700,message:e.message}})}
});
