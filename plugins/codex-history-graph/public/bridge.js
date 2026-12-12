// Only bundled into the MCP App resource. No credentials are sent into the iframe.
function createBridge(){
  let next=0;
  const pending=new Map();
  const notify=(method,params={})=>parent.postMessage({jsonrpc:'2.0',method,params},'*');
  function call(method,params){
    const id=++next;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);reject(new Error('插件响应超时，请重新打开图谱'))},60000);
      pending.set(id,{resolve,reject,timer});
      parent.postMessage({jsonrpc:'2.0',id,method,params},'*');
    });
  }
  window.addEventListener('message',event=>{
    if(event.source!==parent || event.data?.jsonrpc!=='2.0')return;
    const {id,result,error,method}=event.data;
    if(method==='ui/resource-teardown'){parent.postMessage({id,jsonrpc:'2.0',result:{}},'*');return}
    if(method)return;
    const entry=pending.get(id);if(!entry)return;
    pending.delete(id);clearTimeout(entry.timer);
    if(error)entry.reject(new Error(error.message));else entry.resolve(result);
  });
  const ready=call('ui/initialize',{appInfo:{name:'History Graph',version:'0.4.0'},appCapabilities:{},protocolVersion:'2026-01-26'}).then(()=>{
    notify('ui/notifications/initialized');
  });
  return async (path,data)=>{
    await ready;
    const [action,query]=path.split('?');
    const name=data===undefined?'graph_read':'graph_action';
    const result=await call('tools/call',{name,arguments:{action,params:data??Object.fromEntries(new URLSearchParams(query))}});
    if(result.isError || !result._meta?.value)throw Error(result.content?.[0]?.text || '无法加载图谱');
    return result._meta.value;
  };
}
window.graphBridge=createBridge();
