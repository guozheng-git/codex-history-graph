// Directory grouping is structural only. It never creates context edges.
export function overview(threads) {
  const groups=new Map(), nodes=[], edges=[];
  for(const t of threads){
    const path=t.cwd || '';
    if(!groups.has(path))groups.set(path,[]);
    groups.get(path).push(t);
  }
  const name=path=>path.split('/').filter(Boolean).at(-1)||'其他会话';
  const labels=[...groups.keys()].map(name);
  for(const [path,items] of groups){
    const id='dir:'+path;
    const label=labels.filter(n=>n===name(path)).length>1?path.split('/').slice(-2).join('/'):name(path);
    nodes.push({id,label,project:true,count:items.length,path});
    for(const t of items){
      nodes.push({id:t.id,label:t.name,session:t,group:id});
      edges.push({from:id,to:t.id,type:'group'});
    }
  }
  return {nodes,edges,threads,overview:true};
}
export function overviewLayout(graph,folds,width){
  const positions=new Map(), parents=new Map(),children=new Map();
  const count=graph.nodes.filter(n=>n.project).length;
  const cols=Math.max(1,Math.min(count,Math.floor((width-16)/320)));
  const span=Math.min(360,Math.max(180,(width-20)/cols));
  const heights=Array(cols).fill(0);
  let column=0;
  for(const n of graph.nodes){
    if(n.project){
      column=heights.indexOf(Math.min(...heights));
      if(heights[column])heights[column]+=18;
      children.set(n.id,[]);
    }else{
      children.get(n.group).push(n.id);
      parents.set(n.id,n.group);
      if(folds.has(n.group))continue;
    }
    const indent=n.project?0:26;
    positions.set(n.id,{x:column*span+indent,y:heights[column],w:span-indent-8});
    heights[column]+=n.project?43:38;
  }
  return {positions,parents,children,width:span*cols-8,height:Math.max(...heights)};
}
export function groupPath(a,b){
  const x=a.x+14,y=a.y+22,u=b.x+9,v=b.y+17;
  return 'M'+x+' '+y+' V'+(v-13)+' Q'+x+' '+v+' '+(x+13)+' '+v+' H'+u;
}
