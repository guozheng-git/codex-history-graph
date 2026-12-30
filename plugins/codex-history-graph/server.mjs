import {Pinboard} from './lib/pins.mjs';
import {previewRepairs,applyRepairs} from './lib/tree.mjs';
import http from 'node:http';
import {dataRoot, version} from './lib/runtime.mjs';
import { Catalog } from './lib/catalog.mjs';
import { presentPanel } from './lib/panel.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export async function openThread(id) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) throw new Error('无效的本地会话 ID');
  if (process.platform !== 'darwin') throw new Error('请使用会话链接在 Codex 中打开');
  await promisify(execFile)('/usr/bin/open', ['codex://threads/' + id], { timeout: 5000 });
}
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, mkdir, writeFile, unlink } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CodexRPC } from './lib/rpc.mjs';
import { DemoRPC } from './lib/demo.mjs';
import { Store } from './lib/store.mjs';
import { GraphService } from './lib/service.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
export async function createApp({ demo = false, port = 0, dataDir = dataRoot(), onShutdown, rpc: suppliedRPC, navigate = openThread } = {}) {
  const rpc = suppliedRPC || (demo ? new DemoRPC() : new CodexRPC());
  const store = new Store(join(dataDir, demo ? 'demo.sqlite' : 'history.sqlite'));
  const service = new GraphService(rpc, store, { demo });
  const catalog = new Catalog(service);
  const pins = new Pinboard(service);
  let focus=null,sequence=0;
  function publish(threadId,node){
    if(!service.known.has(threadId)) throw Error('请先加载该会话');
    if(node!==undefined)textValue(node,'节点 ID',500);
    focus={threadId,node,sequence:++sequence};
  }
  const token = randomBytes(32).toString('hex');
  const equalToken = value => typeof value === 'string' && Buffer.byteLength(value) === token.length && timingSafeEqual(Buffer.from(value), Buffer.from(token));
  const json = (res, status, value) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); };
  const body = async req => { let text = ''; for await (const chunk of req) { text += chunk; if (text.length > 1024 * 1024) throw new Error('请求过大'); } return text ? JSON.parse(text) : {}; };
  const textValue = (value, label, max = 200) => { if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${label}无效`); return value; };
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    const host = req.headers.host;
    if (host !== `127.0.0.1:${server.address().port}` && host !== `localhost:${server.address().port}`) return json(res, 403, { error: '不接受此主机请求' });
    if (req.headers.origin && ![`http://127.0.0.1:${server.address().port}`, `http://localhost:${server.address().port}`].includes(req.headers.origin)) return json(res, 403, { error: '不接受跨站请求' });
    const url = new URL(req.url, `http://${host}`);
    try {
      if (url.pathname.startsWith('/api/')) {
        if (!equalToken(req.headers['x-graph-token'])) return json(res, 401, { error: '请从插件重新打开图谱' });
        if (req.method === 'GET' && url.pathname === '/api/status') return json(res, 200, { demo, version, pid: process.pid, connected: !!rpc.info });
        if (req.method === 'GET' && url.pathname === '/api/catalog') {
          const force=url.searchParams.has('force');
          const index=await service.searchable(await catalog.get(force),force);
          return json(res,200,{...index,focus,pins:await pins.snapshot(index.threads)});
        }
        if (req.method === 'GET' && url.pathname === '/api/threads') {
          const page=await service.list({ archived: url.searchParams.get('archived') === 'true', cursor: url.searchParams.get('cursor') });
          await catalog.locate(page.threads);
          return json(res,200,await service.searchable(page));
        }
        if (req.method === 'GET' && url.pathname === '/api/graph') {
          const {threads}=await catalog.get();
          return json(res,200,await service.graph(textValue(url.searchParams.get('threadId'),'会话 ID'),threads,url.searchParams.has('incremental')));
        }
        if (req.method === 'GET' && url.pathname === '/api/repairs') {
          const {threads}=await catalog.get(true);
          return json(res,200,await previewRepairs(service,threads));
        }
        if (req.method === 'GET' && url.pathname === '/api/consistency') return json(res, 200, await service.consistency(textValue(url.searchParams.get('threadId'), '会话 ID'), textValue(url.searchParams.get('turnId'), '轮次 ID')));

        if (req.method === 'POST') {
          const input = await body(req);
          switch (url.pathname) {
            case '/api/shutdown':
              if (!onShutdown) return json(res,404,{error:'Unavailable'});
              res.once('finish',onShutdown);
              return json(res,200,{closing:true});
            case '/api/float':
              if(demo)throw Error('演示模式不启动悬浮窗');
              if(input.threadId && !service.known.has(input.threadId))throw Error('请先加载会话');
              if(input.node!==undefined)textValue(input.node,'节点',500);
              return json(res,200,await presentPanel(dataDir,{threadId:input.threadId,node:input.node,scope:input.scope==='all'?'all':'thread'}));
            case '/api/fork':
              textValue(input.threadId, '会话 ID'); textValue(input.turnId, '轮次 ID');
              if (input.prompt !== undefined) throw new Error('请在 Codex 原生聊天中追问');
              if (input.name) textValue(input.name, '名称');
              {const result=await service.fork(input);catalog.invalidate();return json(res,200,result)}
            case '/api/repair': {
              const {threads}=await catalog.get(true);
              const result=await applyRepairs(service,threads,textValue(input.token,'确认标识'),input.ids);
              catalog.invalidate();
              return json(res,200,result);
            }
            case '/api/verify':
              return json(res,200,await service.retryCheck(textValue(input.threadId,'会话 ID')));
            case '/api/open': {
              const id = textValue(input.threadId, '会话 ID');
              if (!service.known.has(id)) throw new Error('请先加载该会话');
              const receipt=demo?null:await navigate(id);
              publish(id,input.node);
              return json(res, 200, { demo, threadId: id, confirmed:receipt?.activeThreadId===id });
            }
            case '/api/label':
              if (typeof input.label !== 'string' || input.label.length > 100) throw new Error('标题过长');
              return json(res, 200, service.label(textValue(input.id, '节点 ID', 500), input.label.trim()));
            case '/api/rename':
              catalog.invalidate();
              await service.read(textValue(input.threadId, '会话 ID')); return json(res, 200, await rpc.request('thread/name/set', { threadId: input.threadId, name: textValue(input.name, '名称') }));
            case '/api/archive':
              catalog.invalidate();
              if (typeof input.archived !== 'boolean') throw new Error('归档操作无效');
              return json(res, 200, await service.archive(textValue(input.threadId, '会话 ID'), input.archived));
            case '/api/pin': {
              const {threads}=await catalog.get();
              await pins.update(input,threads);
              return json(res,200,await pins.snapshot(threads));
            }
            case '/api/favorite': return json(res, 200, service.favorite(textValue(input.id, '节点 ID', 500), !!input.enabled));
            case '/api/reference': return json(res, 200, await service.reference(input));

          }
        }
        return json(res, 404, { error: '接口不存在' });
      }
      const files = { '/pins.js': ['pins.js', 'text/javascript; charset=utf-8'], '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/overview.js': ['overview.js', 'text/javascript; charset=utf-8'], '/layout.js': ['layout.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'] };
      if (req.method !== 'GET' || !files[url.pathname]) return json(res, 404, { error: '页面不存在' });
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
      const [name, type] = files[url.pathname]; res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(await readFile(join(ROOT, 'public', name)));
    } catch (error) { json(res, 400, { error: error.message }); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const url = `http://127.0.0.1:${server.address().port}/#${token}`;
  const readyFile = join(dataDir, demo ? 'demo-server.json' : 'server.json');
  await mkdir(dataDir, { recursive: true, mode: 0o700 }); await writeFile(readyFile, JSON.stringify({ url, pid: process.pid, demo }), { mode: 0o600 });
  return { server, service, rpc, store, url, token, async close() { rpc.close(); await new Promise(r => server.close(r)); store.close(); await unlink(readyFile).catch(() => {}); } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const demo = process.argv.includes('--demo'); const port = Number(process.env.CODEX_GRAPH_PORT || 0);
  const app = await createApp({ demo, port, onShutdown: () => close() });
  console.log(`History Graph ${demo ? '· 演示模式' : '· 本地 Codex'} · 已启动`);
  let closing = false;
  const close = async () => { if (closing) return; closing = true; await app.close(); process.exit(0); };
  process.on('SIGINT', close); process.on('SIGTERM', close);
}
