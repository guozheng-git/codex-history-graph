import {createPinboard} from './pins.js';
import {layout,edgePath,titleFor,findText} from './layout.js';

import {overview,overviewLayout,groupPath,projectKey,searchCatalog} from './overview.js';
const embedded=window.graphBridge;
const panel=window.webkit?.messageHandlers?.historyPanel;
const request=new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const view = $('view'), world = $('world'), menu = $('menu'), dialog = $('dialog'), content = $('content');
const token = embedded || location.hash.slice(1) || sessionStorage.getItem('map-key');
if(token && !embedded) {
  sessionStorage.setItem('map-key', token);
  history.replaceState(null,'',location.pathname + location.search);
}
const make = (tag,text,cls) => {
  const e=document.createElement(tag);
  if(text !== undefined) e.textContent=text;
  if(cls) e.className=cls;
  return e;
};
const button = (label,fn,cls) => {
  const b=make('button',label,cls); b.type='button';
  b.onclick=()=>Promise.resolve().then(fn).catch(fail); return b;
};
let catalog=[],lastNode,observed=0,lastSwitch=0,loadedStamp='',loadingMap=false;
const projectFolds=new Set();
const isMap=()=>!!graph?.overview;
const treeViews=new Map();
function stamp(id){
  const ids=new Set(graph?.threads?.map(t=>t.id));
  ids.add(id);
  return JSON.stringify(catalog.map(t=>ids.has(t.id)
    ?[t.id,t.updatedAt,t.name,t.status?.type,t.customNodes,t.forkedFromId]:t.id).sort((a,b)=>String(a).localeCompare(String(b))));
}
let graph, tree, thread, selected, demo, serial=0, noticeTimer, hoverTimer, currentCheck=0;
let transform={x:0,y:0,z:1}, linkFrom=null, busy=false;
const collapsed=new Set(), checks=new Map(), elements=new Map(), paths=[];
const nodeById=id=>graph.nodes.find(n=>n.id===id);
const source=n=>graph.memberships[n.id]?.includes(thread)?thread:n.threadId;
const key=(n,id=source(n))=>id+'|'+n.turnId+'|'+graph.threadTips[id];
const tip=()=>graph.pending?.[thread] || graph.threadTips[thread];
const current=()=>graph.threads.find(t=>t.id===thread);
const short=s=>s.replace(/\s+/g,' ').trim();
async function api(path,data) {
  if(embedded)return embedded(path,data);
  const res=await fetch('/api/'+path,{method:data===undefined?'GET':'POST',headers:{'X-Graph-Token':token||'','Content-Type':'application/json'},body:JSON.stringify(data)});
  const value=await res.json();
  if(!res.ok) throw new Error(value.error || '请求未完成');
  return value;
}
let pinVersion=0;
function renderPins(result){
  const height=view.clientHeight;
  pins.render(result);
  // Keep the graph centered in its own viewport, preserving manual zoom and pan.
  const delta=view.clientHeight-height;
  if(delta && graph){
    transform.y+=delta/2;
    apply();
  }
}
const pins=createPinboard({
  bar:$('pinboard'),list:$('pins'),title:titleFor,menu:showMenu,hideHint,
  hover:(pin,el)=>hover(pin,el,true),
  activate:(pin,open)=>visitPin(pin,open).catch(fail),
  rename:pin=>editTitle(pin),
  change:async input=>{
    try{
      const result=await api('pin',input);
      pinVersion++;renderPins(result);
      if(input.op==='add'){
        const item=Array.from($('pins').children).find(el=>el.dataset.id===input.id);
        item?.scrollIntoView({block:'nearest'});
      }
    }catch(error){fail(error)}
  }
});
async function visitPin(pin,open){
  if(loadingMap||busy)return;
  loadingMap=true;
  clearMenu();linkFrom=null;
  try{
    if(!graph||isMap()||thread!==pin.threadId||!nodeById(pin.id))await load(pin.threadId);
    const n=nodeById(pin.id);
    if(!n || thread!==pin.threadId || n.turnId!==pin.turnId){
      toast('原节点已变化，请刷新图谱');return;
    }
    if(!tree.positions.has(n.id)){
      for(let p=tree.parents.get(n.id);p;p=tree.parents.get(p))collapsed.delete(p);
      draw();
    }
    currentCheck++;selected=n.id;markSelection();
    if(transform.z<.55)fit(true);
    reveal(n.id);
    if(open)await select(n);
    else if(n.id!==graph.threadTips[thread])check(n).catch(fail);
  }finally{loadingMap=false}
}
function editTitle(n){
  rename('节点标题',n.label||titleFor(n),async label=>{
    await api('label',{id:n.id,label});
    await syncIndex();
  });
}
function togglePins(){
  clearMenu();
  if(!pins.count){toast('右键问答节点，选择「钉在顶部」');return}
  return pins.toggle();
}
let fileNoticeThread;
function toast(text,action,fn,ttl=4000,checkThread) {
  fileNoticeThread=checkThread;
  clearTimeout(noticeTimer);
  const box=$('toast'); box.replaceChildren(document.createTextNode(text));
  if(action) box.append(button(action,()=>{box.hidden=true;return fn()}));
  box.hidden=false;
  if(ttl)noticeTimer=setTimeout(()=>box.hidden=true,ttl);
}
function fail(error) { toast(error.message || '操作未完成，请重试',null,null,6400); }
function empty(message) {
  const box=$('empty');box.hidden=false;box.replaceChildren(document.createTextNode(message));
  if(token) box.append(button('选择会话',()=>picker()));
}
function position(box,x,y) {
  box.hidden=false;
  box.style.left=Math.max(8,Math.min(x,innerWidth-box.offsetWidth-8))+'px';
  box.style.top=Math.max(8,Math.min(y,innerHeight-box.offsetHeight-8))+'px';
}
function hideHint(){clearTimeout(hoverTimer);$('hint').hidden=true}
function clearMenu(){menu.hidden=true;hideHint()}
function hover(node,el,pinned=false){
  hideHint();
  hoverTimer=setTimeout(()=>{
    if(!menu.hidden || dialog.open || !el.isConnected || !el.matches(':hover') || pointers.size) return;
    const box=$('hint'),rect=el.getBoundingClientRect();
    if(pinned){
      const t=catalog.find(t=>t.id===node.threadId);
      const project=t?.projectName || t?.cwd?.split(/[\\/]/).filter(Boolean).at(-1);
      box.replaceChildren(make('small',[project,t?.name,node.index?'第 '+node.index+' 轮':''].filter(Boolean).join(' · ')));
      box.append(make('strong',short(node.user||'').slice(0,120)||node.label||'节点暂不可用'));
      if(node.preview)box.append(make('p',short(node.preview)));
    }else if(isMap()){
      box.replaceChildren(make('strong',node.label));
      box.append(make('p',node.project?(node.path || '其他会话'):(node.session.cwd || '')));
    }else if(node.pending){
      box.replaceChildren(make('strong',node.threadName),make('p','从第 '+node.index+' 轮分支 · 在 Codex 中追问'));
    }else{
    box.replaceChildren(make('small','第 '+node.index+' 轮 · '+node.threadName.slice(0,36)));
    box.append(make('strong',short(node.user).slice(0,96) || titleFor(node)));
    if(node.preview) box.append(make('p',short(node.preview)));
    const result=checks.get(key(node));
    if(result) box.append(make('p',checkLabel(result)));
    }
    position(box,rect.left,rect.bottom+7);
    if(box.getBoundingClientRect().top<rect.bottom) position(box,rect.left,rect.top-box.offsetHeight-6);
  },520);
}
function apply(){
  const {x,y,z}=transform;
  world.style.transform='translate('+x+'px,'+y+'px) scale('+z+')';
  world.classList.toggle('tiny',z<.55);
}
function fit(focus=false){
  if(!tree?.positions.size)return;
  const z=Math.max(.18,Math.min(1.1,(innerWidth-22)/tree.width,(view.clientHeight-52)/tree.height));
  const zoom=focus?(isMap()?Math.min(1,Math.max(.94,z)):Math.max(graph.threads.length>1 ? .56 : .86,z)):z;
  const p=tree.positions.get(selected);
  const y=tree.height*zoom<=view.clientHeight-48?(view.clientHeight-tree.height*zoom)/2:
    Math.min(32,Math.max(view.clientHeight-32-tree.height*zoom,view.clientHeight*.62-(p?.y||0)*zoom));
  transform={x:Math.max(10,(innerWidth-tree.width*zoom)/2),y,z:zoom};
  apply();
}
function zoomTo(next,x=innerWidth/2,y=view.offsetTop+view.clientHeight/2) {
  if(!graph || loadingMap)return;
  if(performance.now()-lastSwitch<460 && lastSwitch)return;
  if(!isMap() && graph?.threads.length===1 && next<.59 && next<transform.z && catalog.length){showAll();return}
  if(isMap() && next>1.37 && next>transform.z){
    const point=document.elementFromPoint(x,y)?.closest('button.session');
    const target=point?.dataset.session || (catalog.some(t=>t.id===selected)?selected:thread);
    if(target){expand(target).catch(fail);return}
  }
  y-=view.offsetTop;
  const z=Math.max(isMap() ? .24 : .12,Math.min(3.5,next)), ratio=z/transform.z;
  transform={x:x-(x-transform.x)*ratio,y:y-(y-transform.y)*ratio,z};apply();
}
function markSelection(){
  pins.mark(isMap()?null:selected);
  const route=new Set();
  for(let id=selected;id;id=tree.parents.get(id))route.add(id);
  for(const [id,el] of elements){
    el.classList.toggle('selected',id===selected);
    el.classList.toggle('on-route',!isMap()&&route.has(id));
    el.setAttribute('aria-pressed',String(id===selected));
  }
  for(const [e,path] of paths){
    const active=route.has(e.to) && e.type!=='reference';
    path.classList.toggle('route',active);
    if(active)$('wires').append(path);
  }
}
function draw(){
  if(!graph)return;
  tree=isMap()?overviewLayout(graph,projectFolds,innerWidth):layout(graph,collapsed,innerWidth);
  elements.clear();paths.length=0;
  $('wires').replaceChildren();$('nodes').replaceChildren();
  $('empty').hidden=true;
  if(!tree.positions.size){empty(isMap()?'暂无活动会话':'这段对话还没有问答。');return}
  for(const e of graph.edges){
    const a=tree.positions.get(e.from),b=tree.positions.get(e.to); if(!a||!b)continue;
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',isMap()?groupPath(a,b):edgePath(a,b,e.type,tree.columns));path.setAttribute('class',e.type);
    $('wires').append(path);paths.push([e,path]);
  }
  const byId=new Map(graph.nodes.map(n=>[n.id,n]));
  for(const [id,p] of tree.positions){
    const n=byId.get(id),el=make('button',undefined,'turn');
    el.style.left=p.x+'px';el.style.top=p.y+'px';el.style.width=p.w+'px';
    el.setAttribute('aria-label',isMap()?(n.project?'项目，':'会话，')+n.label:'第 '+n.index+' 轮，'+titleFor(n));
    if(isMap()){
      el.classList.add(n.project?'project':'session');
      if(n.session)el.dataset.session=n.id;
    }
    if(n.pending){
      el.classList.add('pending');
      el.setAttribute('aria-label','待追问，'+n.threadName);
    }
    if(n.status==='inProgress')el.classList.add('generating');
    el.classList.toggle('starred',!!n.favorite);el.classList.toggle('folded',(isMap()?projectFolds:collapsed).has(id));
    el.append(make('i',undefined,'dot'),make('span',titleFor(n),'name'));
    if(n.project)el.append(make('small',String(n.count)));
    el.onclick=evt=>{if(!moved || evt.detail===0) select(n).catch(fail)};
    el.oncontextmenu=evt=>{evt.preventDefault();evt.stopPropagation();nodeMenu(n,evt.clientX,evt.clientY)};
    el.onpointerenter=()=>hover(n,el);el.onpointerleave=hideHint;
    el.onkeydown=evt=>{
      if(evt.key==='ContextMenu'||(evt.shiftKey&&evt.key==='F10')){
        evt.preventDefault();const r=el.getBoundingClientRect();nodeMenu(n,r.left,r.bottom);
      }
    };
    $('nodes').append(el);elements.set(id,el);if(!isMap()&&!n.pending)flag(n);
  }
  markSelection();apply();
}
function checkLabel(result){
  if(result.status==='changed')return '文件有变化 · '+(result.recordedChanges?.length||0)+' 条后续记录，'+(result.changes?.length||0)+' 处指纹变化';
  return result.status==='consistent'?'已检查文件一致':'文件状态待确认';
}
function flag(node){
  const el=elements.get(node.id);if(!el)return;
  el.querySelector('.flag')?.remove();
  const r=checks.get(key(node)); if(!r||r.status==='consistent')return;
  const dot=make('i',undefined,'flag '+r.status);dot.setAttribute('aria-label',checkLabel(r));
  dot.onclick=evt=>{evt.stopPropagation();showFiles(r)};el.append(dot);
}
async function check(node,show=false){
  const id=source(node),cacheKey=key(node,id),run=++currentCheck;
  const r=await api('consistency?'+new URLSearchParams({threadId:id,turnId:node.turnId}));
  if(run!==currentCheck || !graph || !nodeById(node.id))return;
  checks.set(cacheKey,r);flag(node);
  if(show)showFiles(r);
  else if(r.status==='changed' && selected===node.id)toast('此后文件有变化','查看',()=>showFiles(r),5200,id);
}
function modal(title,...children){
  clearMenu();dialog.querySelector('h2').textContent=title;content.replaceChildren(...children);
  if(!dialog.open)dialog.showModal();
}
function showFiles(r){
  const items=[make('p',r.message),make('small',r.cwd||'')];
  for(const [label,values] of [['此后记录的文件变更',r.recordedChanges],['相对文件指纹的变化',r.changes]]){
    if(!values?.length)continue;
    const list=make('ul');for(const f of values)list.append(make('li',(typeof f.kind==='string'?f.kind+' · ':'')+f.path));
    items.push(make('p',label),list);
  }
  if(r.opaqueCommands)items.push(make('p','部分工具操作可能未列出文件变化。','muted'));
  if(r.skipped?.length)items.push(make('p','未检查 '+r.skipped.length+' 项。','muted'));
  modal(checkLabel(r),...items);
}
async function copyPhrase(n) {
  const phrase=findText(n,graph);
  try {await navigator.clipboard.writeText(phrase);toast('已复制，在聊天区按 ⌘F 粘贴查找')}
  catch {const input=make('input');input.readOnly=true;input.value=phrase;modal('复制后在聊天区按 ⌘F 查找',input);input.select()}
}
async function native(id,node){
  if(demo)return;
  try {return (await api('open',{threadId:id,node})).confirmed}
  catch(error){
    const a=make('a','在 Codex 打开会话');a.href='codex://threads/'+encodeURIComponent(id);
    modal('打开会话',make('p',error.message),a);
  }
}
function saveView(){
  if(graph?.rootId)treeViews.set(graph.rootId,{transform:{...transform},folds:[...collapsed]});
}
function reveal(id){
  const p=tree.positions.get(id);if(!p)return;
  const {x,y,z}=transform,px=x+(p.x+14)*z,py=y+(p.y+17)*z;
  if(px<10 || px>innerWidth-42)transform.x=24-p.x*z;
  if(py<14 || py>view.clientHeight-22)transform.y=view.clientHeight*.56-p.y*z;
  apply();
}
function showAll(){
  saveView();
  if(!isMap()){lastNode=selected;selected=thread}
  projectFolds.delete(projectKey(catalog.find(t=>t.id===thread)));
  lastSwitch=performance.now();
  currentCheck++;serial++;clearTimeout(keyboardTimer);linkFrom=null;clearMenu();$('toast').hidden=true;
  graph=overview(catalog);
  document.title='全部会话 · 对话图谱';
  remember();draw();fit(true);
}
async function expand(id,node){
  if(loadingMap || !id)return;
  loadingMap=true;
  try{
    const target=node || (isMap() && id===thread ? lastNode : null);
    await load(id);
    if(target && graph?.memberships?.[target]?.includes(id)){selected=target;markSelection();reveal(target)}
    lastSwitch=performance.now();
  }finally{loadingMap=false}
}
async function select(n){
  if(n.project){
    if(projectFolds.has(n.id))projectFolds.delete(n.id);else projectFolds.add(n.id);
    const y=tree.positions.get(n.id).y;
    draw();transform.y+=(y-tree.positions.get(n.id).y)*transform.z;apply();return;
  }
  if(n.session){clearMenu();await expand(n.id);return}
  clearMenu();
  if(linkFrom && n.pending){toast("请选择已有问答节点");return}
  if(linkFrom){
    const from=linkFrom;linkFrom=null;$('toast').hidden=true;
    if(from===n.id)return;
    await api('reference',{threadId:thread,from,to:n.id});await refresh();return;
  }
  const id=source(n);
  clearTimeout(keyboardTimer);
  serial++;
  selected=n.id;thread=id;markSelection();remember();
  document.title='对话图谱 · '+(current()?.name || '');
  currentCheck++;
  $('toast').hidden=true;
  const historical=!n.pending && selected!==graph.threadTips[id];
  if(historical){
    check(n).catch(fail);
    if(n.user)toast('可在聊天中用 ⌘F 查找这轮提问','复制片段',()=>copyPhrase(n),5200);
  }
  const confirmed=await native(id,n.id);
  if(n.pending&&!demo&&!confirmed)toast('请在 Codex 分支里追问','打开已有分支',()=>native(id,n.id),6500);
}
function remember(){
  if(embedded)return;
  const url=new URL(location.href);
  if(thread)url.searchParams.set('thread',thread);else url.searchParams.delete('thread');
  url.searchParams.delete('node');
  if(isMap())url.searchParams.set('scope','all');else url.searchParams.delete('scope');
  history.replaceState(null,'',url.pathname+url.search);
}
async function load(id,retain=false,incremental=false){
  const run=++serial;
  const next=await api('graph?threadId='+encodeURIComponent(id)+(incremental?'&incremental=1':''));
  if(run!==serial || (retain && id!==thread))return;
  if(retain && JSON.stringify(next)===JSON.stringify(graph)){loadedStamp=stamp(id);return}
  const same=!!next.rootId && graph?.rootId===next.rootId;
  const follow=retain && selected===tip() && tip()!==(next.pending?.[id]||next.threadTips[id]);
  const anchor=same && tree.positions.get(selected);
  saveView();
  const saved=treeViews.get(next.rootId);
  if(!same){
    collapsed.clear();checks.clear();
    if(saved){
      transform={...saved.transform};
      for(const node of saved.folds)collapsed.add(node);
    }
  }
  if(!retain){linkFrom=null;clearMenu();currentCheck++}
  graph=next;thread=id;loadedStamp=stamp(id);remember();
  document.title='对话图谱 · '+(current()?.name || '');
  if(!retain||follow||!nodeById(selected))selected=tip()||graph.nodes.at(-1)?.id;
  if(!retain && collapsed.size){
    const parents=new Map(graph.edges.filter(e=>e.type!=='reference').map(e=>[e.to,e.from]));
    for(let p=parents.get(selected);p;p=parents.get(p))collapsed.delete(p);
  }
  draw();
  const pos=tree.positions.get(selected);
  if(!saved)fit(true);
  else if(retain && anchor && pos && !follow){
    transform.x+=(anchor.x-pos.x)*transform.z;
    transform.y+=(anchor.y-pos.y)*transform.z;
    apply();
  }else if(!retain||follow)reveal(selected);
  if(!retain&&graph.warnings.length)toast(graph.warnings[0]);
}
async function refresh(){
  if(isMap()){await syncIndex(true);showAll()}
  else if(thread)await load(thread,true);
}
function showMenu(x,y,entries){
  hideHint();menu.replaceChildren();
  for(const entry of entries){
    if(!entry){menu.append(make('hr'));continue}
    const [name,fn,shortcut,disabled]=entry;
    const b=button(name,()=>{clearMenu();return fn()});
    b.setAttribute('role','menuitem');b.disabled=Boolean(disabled);
    if(shortcut)b.append(make('kbd',shortcut));menu.append(b);
  }
  position(menu,x,y);
}
function rename(title,value,save){
  const input=make('input');input.maxLength=100;input.value=value;input.placeholder='留空恢复默认标题';
  if(title==='会话名称')input.placeholder='输入会话名称';
  const submit=button('保存',async()=>{await save(input.value.trim());dialog.close();await refresh()},'action primary');
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit.click()};
  modal(title,input,submit);input.select();
}
async function fork(n,requestId=crypto.randomUUID()){
  if(busy)return;
  const parent=source(n);busy=true;
  toast('正在创建分支…');
  try{
    let result;
    try{result=await api('fork',{threadId:parent,turnId:n.turnId,requestId})}
    catch(error){toast(error.message,'重试',()=>fork(n,requestId),9000);return}
    const id=result.threadId;
    await syncIndex(true).catch(()=>{});
    if(!result.verified){
      modal('分支已创建',make('p',result.warning),
        button('重新核验',async()=>{
          const check=await api('verify',{threadId:id}).catch(error=>{
            content.querySelector('p').textContent=error.message;return null;
          });
          if(!check)return;
          dialog.close();await load(id);const confirmed=await native(id);
          if(!confirmed&&!demo)toast(check.warning||'已核验，请确认聊天已切换','打开已有分支',()=>native(id),9000);
        },'action'),button('打开已有分支',()=>{dialog.close();return native(id)},'action'));
      return;
    }
    const confirmed=await native(id);
    try{await load(id)}catch{
      toast('分支已创建，图谱尚未更新','打开已有分支',()=>native(id),10000);return;
    }
    if(demo)toast('演示分支已创建');
    else if(!confirmed)toast(result.warning||'分支已创建，请确认聊天已切换','打开已有分支',()=>native(id),9000);
    else toast(result.warning||'已打开新分支');
  }finally{busy=false}
}
async function repairProjects(){
  const plan=await api('repairs');
  if(!plan.items.length){toast(plan.skipped?'部分会话无法核对，请稍后重试':'没有待修复的分支');return}
  const list=make('div'),chosen=new Set();
  for(const item of plan.items){
    const row=make('label',undefined,'repair'),box=make('input'),text=make('span',item.name+' → '+(item.projectName||item.projectId));
    box.type='checkbox';
    box.onchange=()=>{
      if(box.checked)chosen.add(item.id);else chosen.delete(item.id);
      submit.disabled=!chosen.size;
      submit.textContent=chosen.size?'确认修复 '+chosen.size+' 条':'请选择分支';
    };
    text.append(make('small','来自 '+item.parentName+(item.inferred?' · 唯一根目录匹配':' · 沿用原项目')));
    row.append(box,text);list.append(row);
  }
  const submit=button('请选择分支',async()=>{
    submit.disabled=true;
    try{
      const result=await api('repair',{token:plan.token,ids:[...chosen]});
      dialog.close();await syncIndex(true);await refresh();
      toast('已修复 '+result.updated+' 条，跳过 '+result.skipped+' 条');
    }catch(error){dialog.close();fail(error)}
  },'action primary');
  submit.disabled=true;
  modal('修复分支项目归属',make('p','只修改勾选的 Codex 会话。'),list,submit);
}
function archive(t){
  const archived=!t.archived;
  modal(archived?'归档这条会话？':'恢复这条会话？',make('p',t.name),
    button(archived?'归档':'恢复',async()=>{
      await api('archive',{threadId:t.id,archived});dialog.close();
      if(isMap()){if(t.id===thread)thread=null;await refresh();return}
      await syncIndex(true);
      if(archived&&t.id===thread){
        const res=await api('threads');
        if(res.threads.length)await load(res.threads[0].id);
        else {thread=null;graph=null;$('nodes').replaceChildren();$('wires').replaceChildren();empty('暂无活动会话')}
      }else await refresh();
    },'action primary'));
}
function nodeMenu(n,x,y){
  if(isMap()){
    const t=n.session;
    const actions=n.project?[[projectFolds.has(n.id)?'展开项目':'折叠项目',()=>select(n)]]:[
      ['展开对话',()=>expand(n.id)],['在 Codex 中打开',()=>native(n.id)],null,
      ['重命名会话',()=>rename('会话名称',t.name,name=>api('rename',{threadId:t.id,name}))],
      ['归档会话',()=>archive(t)]];
    showMenu(x,y,[...actions,null,...windowActions()]);return;
  }
  const id=source(n),t=graph.threads.find(t=>t.id===id);
  if(n.pending){
    showMenu(x,y,[['打开已有分支',()=>select(n)],
      ['重命名会话',()=>rename('会话名称',t.name,name=>api('rename',{threadId:id,name}))],
      [t.archived?'恢复会话':'归档会话',()=>archive(t)],null,['全部会话',showAll,'G']]);
    return;
  }
  const entries=[
    ['从这里分支',()=>fork(n),'',busy||n.status!=='completed'||t.archived],
    ['复制定位片段',()=>copyPhrase(n),'⌘F',!n.user],
    ['查看文件变化',()=>check(n,true)],null,
    [n.favorite?'取消收藏':'收藏节点',async()=>{await api('favorite',{id:n.id,enabled:!n.favorite});await refresh()}],
    [pins.has(n.id)?'取消钉住':'钉在顶部',()=>pins.change({op:pins.has(n.id)?'remove':'add',id:n.id}),'',!catalog.some(item=>item.id===n.threadId)],
    ['重命名节点',()=>editTitle(n)],
  ];
  if(graph.memberships[n.id]?.length>1 && id!==n.threadId)
    entries.push(['打开原会话',async()=>{await load(n.threadId);await native(n.threadId)}]);
  if(tree.children.get(n.id)?.length)entries.push([collapsed.has(n.id)?'展开后续':'折叠后续',()=>{
    const anchor=tree.positions.get(n.id);
    if(collapsed.has(n.id))collapsed.delete(n.id);else collapsed.add(n.id);
    draw();if(!tree.positions.has(selected)){selected=n.id;markSelection()}
    const next=tree.positions.get(n.id);
    transform.y+=(anchor.y-next.y)*transform.z;apply();
  }]);
  entries.push(['关联到其他节点',()=>{linkFrom=n.id;toast('选择目标节点，按 Esc 取消','取消',()=>{linkFrom=null},0)}]);
  for(const edge of graph.edges.filter(e=>e.type==='reference'&&[e.from,e.to].includes(n.id))){
    const other=nodeById(edge.from===n.id?edge.to:edge.from);
    entries.push(['移除关联 · '+titleFor(other).slice(0,10),async()=>{await api('reference',{...edge,threadId:thread,remove:true});await refresh()}]);
  }
  entries.push(null,['重命名会话',()=>rename('会话名称',t.name,name=>api('rename',{threadId:id,name}))],
    [t.archived?'恢复会话':'归档会话',()=>archive(t)],['切换会话',()=>picker()]);
  entries.push(['全部会话',showAll,'G']);
  showMenu(x,y,entries);
}
async function picker(archived=false){
  const field=make('input');field.type='search';field.placeholder='搜索项目、会话或节点';
  const bar=make('div',undefined,'bar'),list=make('div');
  bar.append(button('最近',()=>picker(false),'action'+(!archived?' active':'')),button('已归档',()=>picker(true),'action'+(archived?' active':'')));
  modal('切换会话',bar,field,list);field.focus();
  let cursor=null,threads=[];
  function render(){
    list.replaceChildren();
    const loaded=!archived && graph && !isMap()?graph.nodes:[];
    for(const {session:t,node,project} of searchCatalog(threads,field.value,loaded)){
      const b=button('',async()=>{
        dialog.close();
        if(!node){
          await load(t.id);
          if(!archived)await native(t.id);
          return;
        }
        if(!loaded.includes(node))await load(t.id);
        const target=nodeById(node.id);
        if(!target || !graph.memberships?.[node.id]?.includes(t.id)){
          toast('找不到这个节点，请刷新图谱');return;
        }
        linkFrom=null;
        if(!tree.positions.has(node.id)){
          for(let p=tree.parents.get(node.id);p;p=tree.parents.get(p))collapsed.delete(p);
          draw();
        }
        selected=node.id;markSelection();reveal(selected);
        if(!archived)await select(target);
      },'row'+(!node&&thread===t.id?' chosen':''));
      const label=node?(node.favorite?'☆ ':'')+titleFor(node):t.name;
      const detail=node?t.name:project;
      b.append(make('span',label),make('small',detail));b.title=label+' · '+detail;list.append(b);
    }
    if(cursor)list.append(button('加载更多',page,'action'));
    if(!list.childElementCount)list.append(make('p','没有找到会话','muted'));
  }
  async function page(){
    const params=new URLSearchParams({archived});if(cursor)params.set('cursor',cursor);
    const res=await api('threads?'+params);threads.push(...res.threads);cursor=res.nextCursor;render();
  }
  field.oninput=render;
  if(archived)return page();
  const {changed}=await syncIndex(true);
  if(changed && isMap()){graph=overview(catalog);draw()}
  threads=catalog;render();
}

const pointers=new Map();
let moved=false,origin=null,resizeTimer,keyboardTimer;
const midpoint=([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(b.x-a.x,b.y-a.y)});
view.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  clearMenu();
  if(!pointers.size){moved=false;origin={x:e.clientX,y:e.clientY}}
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size>1)moved=true;
});
window.addEventListener('pointermove',e=>{
  const prev=pointers.get(e.pointerId);if(!prev)return;
  const x=e.clientX,y=e.clientY;
  if(!moved && Math.hypot(x-origin.x,y-origin.y)<4)return;
  moved=true;hideHint();view.classList.add('dragging');
  const old=[...pointers.values()];pointers.set(e.pointerId,{x,y});
  if(old.length===2){
    const a=midpoint(old),b=midpoint([...pointers.values()]);
    zoomTo(transform.z*b.d/Math.max(1,a.d),a.x,a.y);
    transform.x+=b.x-a.x;transform.y+=b.y-a.y;
  } else if(old.length===1) {transform.x+=x-prev.x;transform.y+=y-prev.y}
  apply();
});
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{
  pointers.delete(e.pointerId);if(!pointers.size)view.classList.remove('dragging');
});
window.addEventListener('blur',()=>{pointers.clear();view.classList.remove('dragging');hideHint()});
view.addEventListener('wheel',e=>{
  e.preventDefault();clearMenu();
  const dy=e.deltaY*(e.deltaMode===1?16:1);
  zoomTo(transform.z*Math.exp(-dy*(e.ctrlKey ? .009 : .002)),e.clientX,e.clientY);
},{passive:false});
view.ondblclick=e=>{if(!e.target.closest('button'))fit()};
function windowActions(){
  if(demo)return [];
  if(!panel)return [['在悬浮窗打开',async()=>{
    await api('float',{threadId:thread,node:isMap()?lastNode:selected,scope:isMap()?'all':'thread'});
  }]];
  const options=window.panelOptions || {};
  const toggle=(id,title)=>[(options[id]?'✓  ':'')+title,()=>panel.postMessage(id)];
  return [toggle('pin','始终置顶'),toggle('snap','贴近窗口时吸附'),toggle('focus','仅在 Codex 前台显示'),
    ['收起悬浮窗',()=>panel.postMessage('hide'),options.shortcut?'⌥⌘G':''],['退出悬浮窗',()=>panel.postMessage('quit')]];
}
view.oncontextmenu=e=>{
  e.preventDefault();
  showMenu(e.clientX,e.clientY,[
    [isMap()?'返回对话':'全部会话',()=>isMap()?expand(thread||catalog[0]?.id):showAll(),'G'],
    ['切换会话',()=>picker(),'⌘K'],['刷新图谱',async()=>{if(!isMap())await syncIndex(true);await refresh()}],
    ...(pins.count?[[pins.hidden?'显示钉住区':'隐藏钉住区',togglePins,'P']]:[]),
    ['修复分支项目归属',repairProjects],null,['适应画布',()=>fit(),'0'],['放大',()=>zoomTo(transform.z*1.2),'+'],['缩小',()=>zoomTo(transform.z/1.2),'−'],
    ['展开全部',()=>{(isMap()?projectFolds:collapsed).clear();draw();fit(true)}],null,...windowActions(),
  ]);
};
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))clearMenu()},true);
document.addEventListener('keydown',e=>{
  if(dialog.open)return;
  if(e.key==='Escape'){pins.cancel();clearMenu();linkFrom=null;$('toast').hidden=true;return}
  if(!menu.hidden && ['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();const choices=[...menu.querySelectorAll('button:not(:disabled)')];
    const i=choices.indexOf(document.activeElement);choices[(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length]?.focus();return;
  }
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();picker().catch(fail);return}
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key.toLowerCase()==='p'&&!e.isComposing){
    e.preventDefault();if(!e.repeat&&!pins.dragging)togglePins();return;
  }
  if(e.key.toLowerCase()==='g'){clearMenu();if(isMap())expand(thread||catalog[0]?.id).catch(fail);else showAll();return}
  if(e.key==='0')fit();
  if(e.key==='+'||e.key==='=')zoomTo(transform.z*1.2);
  if(e.key==='-')zoomTo(transform.z/1.2);
  if(tree && ['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();const ids=[...tree.positions.keys()];
    selected=ids[Math.min(ids.length-1,Math.max(0,ids.indexOf(selected)+(e.key==='ArrowDown'?1:-1)))];
    markSelection();
    const node=nodeById(selected);
    clearTimeout(keyboardTimer);
    if(!isMap() && node && !node.pending && node.id!==graph.threadTips[source(node)])keyboardTimer=setTimeout(()=>{
      if(selected===node.id && graph && elements.has(node.id))check(node).catch(fail);
    },250);
    elements.get(selected)?.focus({preventScroll:true});
    const p=tree.positions.get(selected);if(!p)return;
    const y=transform.y+p.y*transform.z;
    if(y<16||y>view.clientHeight-44){transform.y=view.clientHeight/2-p.y*transform.z;apply()}
  }
});
$('close').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog && !dialog.matches(':hover'))dialog.close()};
// Safari on macOS sends gesture events for trackpad pinch.
let gestureZoom=1;
view.addEventListener('gesturestart',e=>{e.preventDefault();gestureZoom=transform.z;clearMenu()});
view.addEventListener('gesturechange',e=>{e.preventDefault();zoomTo(gestureZoom*e.scale,e.clientX,e.clientY)});
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{draw();fit(true)},100)});

// Follow only explicit graph navigation in the companion, never infer focus from recency.
let polling=false,started=false,focusTimer,needsLocationCheck=false,indexRequest=0;
// The overview, picker and pin hints use the same catalog. Drop only file
// results tied to a previous workspace, leaving folds and selection intact.
function clearMovedChecks(next){
  const previous=new Map(catalog.map(t=>[t.id,t]));
  const moved=new Set();
  for(const t of next){
    const old=previous.get(t.id);
    if(old && (old.cwd!==t.cwd || old.projectId!==t.projectId))moved.add(t.id);
  }
  if(!moved.size)return;
  hideHint();
  for(const k of checks.keys())if(moved.has(k.split('|')[0]))checks.delete(k);
  if(graph && !isMap() && graph.threads.some(t=>moved.has(t.id))){
    currentCheck++;
    for(const n of graph.nodes)if(!n.pending && moved.has(source(n)))flag(n);
    if(moved.has(fileNoticeThread))$('toast').hidden=true;
  }
}
async function syncIndex(force=false){
  const version=pinVersion,requestId=++indexRequest;
  const result=await api('catalog'+(force?'?force=1':''));
  if(requestId!==indexRequest)return {changed:false};
  const changed=JSON.stringify(catalog)!==JSON.stringify(result.threads);
  if(changed)clearMovedChecks(result.threads);
  catalog=result.threads;demo=result.demo;
  if(version===pinVersion)renderPins(result.pins);
  return {changed,focus:result.focus};
}
async function poll(){
  if(polling||busy||pins.dragging||loadingMap||!started||!menu.hidden||dialog.open||document.hidden||pointers.size||!token)return;
  polling=true;
  try{
    const force=needsLocationCheck;
    needsLocationCheck=false;
    const {changed,focus}=await syncIndex(force);
    if(panel && focus && observed!==focus.sequence){
      observed=focus.sequence;
      if(!isMap() && (thread!==focus.threadId || (focus.node && selected!==focus.node))){
        await expand(focus.threadId,focus.node);return;
      }
    }
    if(isMap()){
      if(changed){graph=overview(catalog);draw()}
    }else if(thread && (stamp(thread)!==loadedStamp || catalog.some(t=>t.status?.type==='active' && graph?.threadTips?.[t.id])))await load(thread,true,true);
    else if(!graph && catalog.length)showAll();
  }catch(error){if(!graph)empty(error.message)}
  finally{polling=false}
}
async function boot(){
  if(!token){empty('请通过 History Graph 插件打开图谱。');return}
  panel?.postMessage('ready');
  const {focus}=await syncIndex(true);
  observed=focus?.sequence || 0;
  thread=request.get('thread') || embedded?.thread || focus?.threadId || catalog[0]?.id;
  if(request.get('scope')==='all' || (embedded && !embedded.thread) || !thread)showAll();
  else try{await expand(thread,request.get('node'))}catch(e){showAll();fail(e)}
}
boot().catch(error=>empty(error.message)).finally(()=>started=true);
setInterval(poll,panel?5000:12000);
function onResume(){
  if(!started || document.hidden)return;
  // macOS may send both focus and visibility events for one activation.
  needsLocationCheck=true;
  clearTimeout(focusTimer);
  focusTimer=setTimeout(poll,250);
}
document.addEventListener('visibilitychange',onResume);
window.addEventListener('focus',onResume);
