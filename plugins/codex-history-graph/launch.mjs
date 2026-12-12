import { spawn } from 'node:child_process';
import { readFile, mkdir, open, unlink, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { dataRoot, version } from './lib/runtime.mjs';

const args = process.argv.slice(2);
const demo = args.includes('--demo');
const data = dataRoot();
const base = demo ? 'demo-server' : 'server';
const marker = join(data, base + '.json');
const lock = marker + '.lock';
const logFile = join(data, base + '.log');

async function existing() {
  try {
    const info = JSON.parse(await readFile(marker, 'utf8'));
    const url = new URL(info.url);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !/^#[a-f0-9]{64}$/.test(url.hash)) return;
    const headers = { 'X-Graph-Token': url.hash.slice(1) };
    const result = await fetch(new URL('/api/status', url), {
      headers, redirect: 'error', signal: AbortSignal.timeout(1500)
    });
    if (result.ok) {
      const live = await result.json();
      if (live.demo === demo && live.pid === info.pid) return { url, headers, version: live.version };
    }
  } catch { /* No authenticated listener for this profile. */ }
}

async function stop(live) {
  const response = await fetch(new URL('/api/shutdown', live.url), {
    method: 'POST', headers: live.headers, redirect: 'error', signal: AbortSignal.timeout(3000)
  });
  if (!response.ok) throw Error('Could not stop the previous local service.');
  for (let i=0; i<60; i++) {
    if (!await stat(marker).catch(()=>null)) return;
    await wait(100);
  }
  throw Error('Previous service is still closing. Try again shortly.');
}

async function start() {
  const log = await open(logFile, 'a', 0o600);
  const script = fileURLToPath(new URL('./server.mjs', import.meta.url));
  const child = spawn(process.execPath, [script, ...(demo ? ['--demo'] : [])], {
    detached: true, stdio: ['ignore', log.fd, log.fd],
    env: { ...process.env, CODEX_GRAPH_DATA: data }
  });
  child.unref();
  await log.close();
  for (let i=0; i<80 && child.exitCode === null; i++) {
    await wait(100);
    const live = await existing();
    if (live?.version === version) return live;
  }
  throw Error('History Graph failed to start. Check ' + logFile);
}

async function launch() {
  if (args.includes('--demo') && args.includes('--float')) throw Error('The demo runs in a browser. Omit --float.');
  await mkdir(data, { recursive: true, mode: 0o700 });
  let handle;
  for (let i=0; i<120; i++) {
    try { handle = await open(lock, 'wx', 0o600); break; }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const file = await stat(lock).catch(()=>null);
      if (file && Date.now() - file.mtimeMs > 60000) await unlink(lock).catch(()=>{});
      await wait(100);
    }
  }
  if (!handle) throw Error('Another launch is in progress. Try again shortly.');
  let live;
  try {
    live = await existing();
    if (live && (args.includes('--stop') || live.version !== version)) {
      await stop(live);
      live = undefined;
    }
    if (args.includes('--stop')) return;
    live ??= await start();
  } finally {
    await handle.close();
    await unlink(lock);
  }
  const thread = args.find(arg => arg.startsWith('--thread='))?.slice(9) || process.env.CODEX_THREAD_ID;
  if (!demo && thread) live.url.searchParams.set('thread', thread);
  if (args.includes('--all')) live.url.searchParams.set('scope', 'all');
  if (args.includes('--float')) {
    const { presentPanel } = await import('./lib/panel.mjs');
    await presentPanel(data, { threadId: thread, scope: live.url.searchParams.get('scope') });
  } else console.log(live.url.href);
}
launch().catch(error => { console.error(error.message); process.exitCode=1; });
