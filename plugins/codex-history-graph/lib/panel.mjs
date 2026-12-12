import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {mkdir,copyFile,writeFile,stat,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const run=promisify(execFile);
const src=fileURLToPath(new URL('../native/',import.meta.url));
let building;
async function compile(dir) {
  if(process.platform!=='darwin')throw Error('悬浮窗需要 macOS');
  const app=join(dir,'History Graph.app'), bin=join(app,'Contents/MacOS'), target=join(bin,'HistoryGraph');
  const source=join(src,'Panel.swift'), plist=join(src,'Info.plist');
  const old=await stat(target).catch(()=>null);
  if(old && old.mtimeMs>Math.max((await stat(source)).mtimeMs,(await stat(plist)).mtimeMs))return app;
  await mkdir(bin,{recursive:true});
  await copyFile(plist,join(app,'Contents/Info.plist'));
  await run('/usr/bin/swiftc',['-module-cache-path',join(dir,'swift-cache'),source,'-o',target],{timeout:120000});
  await run('/usr/bin/codesign',['--force','--sign','-',app]);
  return app;
}
export async function buildPanel(dir) {
  if(!building)building=compile(dir).finally(()=>{building=null});
  return building;
}
export async function presentPanel(dir,{threadId,node,scope}) {
  const app=await buildPanel(dir);
  const stamp=randomUUID(), file=join(dir,'panel.json');
  await writeFile(file+'.'+stamp,JSON.stringify({stamp,thread:threadId,node,scope}),{mode:0o600});
  await rename(file+'.'+stamp,file);
  await run('/usr/bin/open',[app],{timeout:10000});
  return {opened:true};
}
