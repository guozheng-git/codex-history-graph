const user = text => ({ type: 'userMessage', content: [{ type: 'text', text }] });
const answer = text => ({ type: 'agentMessage', text, phase: 'final_answer' });
const turn = (id, q, a, extra = []) => ({ id, status: 'completed', items: [user(q), answer(a), ...extra], startedAt: 1796950800, completedAt: 1796950830 });

export class DemoRPC {
  constructor() {
    this.listeners = {}; this.info = { userAgent: '演示数据 · 不连接 Codex' };
    this.threads = [
      { id: 'demo-main', name: '为历史对话画一张地图', preview: 'DAG 对话图谱', cwd: '/demo/project', updatedAt: 1796950900, status: { type: 'idle' }, forkedFromId: null },
      { id: 'demo-branch', name: '分支 · 更轻量的 GUI', preview: '简化界面', cwd: '/demo/project', updatedAt: 1796951000, status: { type: 'idle' }, forkedFromId: 'demo-main' }
    ];
    const a = turn('turn-1', '能把 Codex 的聊天历史做成图吗？', '可以。每轮问答是一个节点，沿时间连线，从任意已完成节点继续分支。');
    const b = turn('turn-2', '默认只支持 DAG，文件不用做版本回退。', '保留有向无环图。选回旧节点时，对比后续文件变更记录和当前文件指纹。');
    this.histories = new Map([
      ['demo-main', [a, b, turn('turn-3', '实现历史管理。', '加入重命名、归档和节点收藏。', [{ type: 'fileChange', status: 'completed', changes: [{ path: 'src/history.js', kind: { type: 'update' } }] }]), turn('turn-4', '怎么避免图越来越乱？', '每次聚焦一个会话家族，并提供缩放与折叠。')]],
      ['demo-branch', [a, b, turn('turn-5', '界面还能再简单点吗？', '只保留节点和连线，右键展开分支、收藏与归档。')]]
    ]);
  }
  on(event, fn) { (this.listeners[event] ||= []).push(fn); }
  emit(event, value) { for (const fn of this.listeners[event] || []) fn(value); }
  async connect() { return this.info; }
  async request(method, params = {}) {
    const thread = this.threads.find(t => t.id === params.threadId);
    if (method === 'thread/list') return { data: this.threads.filter(t => !!t.archived === !!params.archived), nextCursor: null };
    if (method === 'thread/read') { if (!thread) throw new Error('会话不存在'); return { thread }; }
    if (method === 'thread/turns/list') return { data: this.histories.get(params.threadId) || [], nextCursor: null };
    if (method === 'thread/fork') {
      const source = this.histories.get(params.threadId); const index = source.findIndex(t => t.id === params.lastTurnId);
      if (index < 0) throw new Error('分叉节点不存在');
      const child = { ...thread, id: `demo-${crypto.randomUUID()}`, name: '新分支', forkedFromId: thread.id };
      this.threads.push(child); this.histories.set(child.id, source.slice(0, index + 1)); return { thread: child };
    }
    if (method === 'thread/metadata/update') { thread.projectId=params.projectId;return {thread}; }
    if (method === 'thread/name/set') { thread.name = params.name; return {}; }
    if (method === 'thread/archive' || method === 'thread/unarchive') { thread.archived = method === 'thread/archive'; return {}; }
    throw new Error(`演示模式不支持 ${method}`);
  }
  close() {}
}
