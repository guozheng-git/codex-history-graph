import {eachLimited} from './tree.mjs';

// A move can leave both thread/list and updatedAt unchanged. Keep the raw
// listing separate from verified locations, including on later pages.
const RECHECK_MS=60000;

export class Catalog {
  constructor(service){
    this.service=service;
    this.at=this.fullAt=0;
    this.revision=0;
    this.locations=new Map();
  }
  invalidate(){this.at=this.fullAt=0;this.revision++}
  async get(force=false){
    if(this.pending){
      if(!force || this.forcing)return this.pending;
      await this.pending;
      return this.get(true);
    }
    if(!force && this.cache && Date.now()-this.at<2500)return this.cache;
    this.forcing=force;
    this.pending=this.scan(force).finally(()=>this.pending=null);
    return this.pending;
  }

  async locate(rows, recheck=true, previous=new Map()){
    const next=new Map();
    if(this.service.demo || !this.service.read)return next;
    await eachLimited(rows,async row=>{
      const {id,cwd,projectId}=row;
      const old=previous.get(id);
      let location=old && old.cwd===cwd && old.projectId===projectId ? old.location : null;
      if(recheck || !location){
        try{
          const detail=await this.service.read(id,3000);
          location={cwd:detail.cwd || cwd,projectId:detail.projectId ?? projectId};
        }catch{
          // Keep a verified location through transient failures, never across
          // changes of listed directory, assignment or visible account scope.
          location ??= {cwd,projectId};
        }
      }
      next.set(id,{cwd,projectId,location});
      Object.assign(row,location);
    });
    return next;
  }

  async scan(force){
    const rev=this.revision;
    let page=await this.service.list();
    const first=JSON.stringify(page);
    const recheck=force || !this.cache || Date.now()-this.fullAt>=RECHECK_MS;
    if(!recheck && first===this.first){
      this.at=Date.now();return this.cache;
    }
    const ids=new Map(),seen=new Set();
    for(;;){
      for(const t of page.threads)ids.set(t.id,{...t});
      if(!page.nextCursor)break;
      if(seen.has(page.nextCursor))throw Error('会话列表分页异常，请稍后刷新');
      seen.add(page.nextCursor);
      page=await this.service.list({cursor:page.nextCursor});
    }
    const threads=[...ids.values()];
    const locations=await this.locate(threads,recheck,this.locations);
    if(rev!==this.revision)return this.scan(true);
    for(const old of this.cache?.threads || [])if(!ids.has(old.id))this.service.archived.add(old.id);
    this.locations=locations;
    this.first=first;this.at=Date.now();
    // Activity on page one must not postpone the next location sweep.
    if(recheck)this.fullAt=this.at;
    this.cache={threads,demo:this.service.demo};
    return this.cache;
  }
}
