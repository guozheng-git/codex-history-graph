import { buildGraph, assertDAG, publicTurn } from './graph.mjs';
import { readProjects } from './projects.mjs';
import { checkConsistency } from './consistency.mjs';

export class GraphService {
  constructor(rpc, store, { demo = false } = {}) {
    this.rpc = rpc; this.store = store; this.demo = demo; this.known = new Map();
    this.archived = new Set(); this.locks = new Set();
    rpc.on('request', request => rpc.reject(request.id));
  }
  async list({ archived = false, cursor = null, searchTerm } = {}) {
    await this.rpc.connect();
    const result = await this.rpc.request('thread/list', { limit: 100, archived, cursor, searchTerm, currentAccountOnly: true, sortKey: 'updated_at' });
    for (const thread of result.data) {
      this.known.set(thread.id, thread);
      if (archived) this.archived.add(thread.id);
      else this.archived.delete(thread.id);
    }
    return { threads: result.data.map(t => ({ id: t.id, name: t.name || t.preview?.slice(0, 80) || '未命名会话', cwd: t.cwd, projectId: t.projectId, updatedAt: t.updatedAt, status: t.status, forkedFromId: t.forkedFromId, archived })), nextCursor: result.nextCursor, demo: this.demo, connected: true };
  }
  async searchable(page, force = false) {
    // Keep project lookups out of the polling loop and read local edits after
    // pagination, so a cached catalog never hides a label change.
    if (!this.demo && (force || !this.projectsUntil || Date.now() >= this.projectsUntil)) {
      this.projectRequest ??= readProjects(this.rpc)
        .then(match => { this.matchProject = match; })
        .catch(() => { /* Older servers can still group by working directory. */ })
        .finally(() => { this.projectsUntil = Date.now() + 60000; this.projectRequest = null; });
      await this.projectRequest;
    }
    const threads = page.threads.map(t => ({...t, ...this.matchProject?.(t)}));
    const visible = new Map(threads.map(t => [t.id, t]));
    for (const [id, label] of Object.entries(this.store.get('labels', {}))) {
      const separator = id.indexOf(':');
      if (separator < 1 || !label) continue;
      const owner = visible.get(id.slice(0, separator));
      if (owner) (owner.customNodes ??= []).push({id, label});
    }
    return {...page, threads};
  }
  async read(threadId) {
    await this.rpc.connect(); const { thread } = await this.rpc.request('thread/read', { threadId }); this.known.set(thread.id, thread); return thread;
  }
  async turns(threadId, itemsView = 'full') {
    const turns = []; let cursor = null;
    for (let page = 0; page < 40; page++) {
      const result = await this.rpc.request('thread/turns/list', { threadId, cursor, limit: 100, sortDirection: 'asc', itemsView });
      turns.push(...result.data); cursor = result.nextCursor; if (!cursor) return turns;
    }
    throw new Error('该会话超过 4000 轮，MVP 暂不加载；请选择较短的会话。');
  }
  branches() { return this.store.list('branch:').map(row => row.value); }
  async family(threadId) {
    let root = await this.read(threadId); const seen = new Set([root.id]);
    const branches = this.branches();
    for (let i = 0; i < 20; i++) {
      const parentId = branches.find(b => b.childThreadId === root.id)?.parentThreadId || root.forkedFromId;
      if (!parentId || seen.has(parentId)) break;
      try { root = await this.read(parentId); seen.add(root.id); } catch { break; }
    }
    // Resolve saved children only if active. Archived branches stay in the picker.
    for (const branch of branches) if (!this.known.has(branch.childThreadId)) {
      const result = await this.rpc.request('thread/list', {includedThreadIds:[branch.childThreadId], currentAccountOnly:true, archived:false});
      const child = result.data.find(t=>t.id===branch.childThreadId);
      if (child) this.known.set(child.id, child);
    }
    const family = [root]; const included = new Set([root.id]);
    for (let i = 0; i < family.length; i++) for (const thread of this.known.values()) {
      const parent = branches.find(b => b.childThreadId === thread.id)?.parentThreadId || thread.forkedFromId;
      if (parent === family[i].id && !included.has(thread.id) && (!this.archived.has(thread.id) || seen.has(thread.id))) { family.push(thread); included.add(thread.id); }
    }
    if (!included.has(threadId)) family.push(await this.read(threadId));
    if (family.length > 24) throw new Error('此会话家族超过 24 条分支，MVP 暂不一次加载。');
    return family;
  }
  async graph(threadId) {
    const threads = await this.family(threadId); const histories = new Map();
    for (const thread of threads) histories.set(thread.id, await this.turns(thread.id, 'summary'));
    const graph = buildGraph(threads, histories, this.branches(), this.store.get('references', []), this.store.get('favorites', {}));

    const labels = this.store.get('labels', {});
    for (const node of graph.nodes) node.label = labels[node.id] || '';
    return { ...graph, selectedThreadId: threadId, threads: threads.map(t => ({
      id: t.id, name: t.name || t.preview?.slice(0, 60) || '未命名会话', archived: this.archived.has(t.id)
    })) };
  }
  label(id, label) {
    const labels = this.store.get('labels', {});
    if (label) labels[id] = label;
    else delete labels[id];
    this.store.set('labels', labels);
    return {};
  }
  async archive(threadId, archived) {
    await this.read(threadId);
    await this.rpc.request(archived ? 'thread/archive' : 'thread/unarchive', {threadId});
    if (archived) this.archived.add(threadId);
    else this.archived.delete(threadId);
    return {};
  }
  async consistency(threadId, turnId) {
    const thread = await this.read(threadId); const turns = await this.turns(threadId);
    if (this.demo) return { status: 'unknown', laterTurns: Math.max(0, turns.length - turns.findIndex(t => t.id === turnId) - 1), recordedChanges: [{ path: 'src/history.js' }], changes: [], baselineKind: 'none', message: '演示检查：此节点之后存在文件变更记录。真实模式会检查当前工作目录。', cwd: thread.cwd, checkedAt: Date.now() };
    return checkConsistency({ thread, turns, turnId, store: this.store });
  }
  async withLock(threadId, fn) {
    if (this.locks.has(threadId)) throw new Error('该会话的操作正在进行，请稍候。');
    this.locks.add(threadId); try { return await fn(); } finally { this.locks.delete(threadId); }
  }
  async fork({ threadId, turnId, name, requestId }) {
    if (!requestId || typeof requestId !== 'string' || requestId.length > 100) throw new Error('缺少有效操作标识');
    return this.withLock(threadId, async () => {
      const saved = this.store.get(`operation:${requestId}`); if (saved) return saved;
      await this.rpc.connect();
      const turns = await this.turns(threadId, 'summary'); const turn = turns.find(t => t.id === turnId);
      if (!turn || turn.status !== 'completed') throw new Error('只能从已完成的轮次创建分支。');

      const result = await this.rpc.request('thread/fork', { threadId, lastTurnId: turnId, excludeTurns: true });
      const child = result.thread; this.known.set(child.id, child);
      this.store.set(`branch:${child.id}`, { childThreadId: child.id, parentThreadId: threadId, parentTurnId: turnId, createdAt: Date.now() });
      const response = { threadId: child.id };
      // Persist immediately: a failed rename must not create a duplicate fork on retry.
      this.store.set(`operation:${requestId}`, response);
      try {
        await this.rpc.request('thread/name/set', { threadId: child.id, name: name?.trim() || `分支 · ${publicTurn(turn).user.slice(0, 32) || '历史节点'}` });
      } catch (error) { response.warning = `分支已创建，后续操作未完成：${error.message}`; }
      this.store.set(`operation:${requestId}`, response); return response;
    });
  }
  async reference({ threadId, from, to, remove = false }) {
    const graph = await this.graph(threadId); const references = this.store.get('references', []);
    const next = references.filter(edge => edge.from !== from || edge.to !== to);
    if (!remove) { assertDAG(graph.nodes, [...graph.edges, { from, to }]); next.push({ from, to, type: 'reference' }); }
    this.store.set('references', next); return {};
  }
  favorite(id, enabled) { const favorites = this.store.get('favorites', {}); if (enabled) favorites[id] = true; else delete favorites[id]; this.store.set('favorites', favorites); return {}; }
}
