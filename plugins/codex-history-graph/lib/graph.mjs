export const nodeKey = (threadId, turnId) => `${threadId}:${turnId}`;

export function publicTurn(turn) {
  const items = turn.items || [];
  const user = items.filter(i => i.type === 'userMessage').map(i => (i.content || []).map(c => c.type === 'text' ? c.text : c.type === 'image' || c.type === 'localImage' ? '[图片]' : c.type === 'skill' ? `[技能：${c.name}]` : '').join('\n')).join('\n');
  const messages = items.filter(i => i.type === 'agentMessage' && i.phase !== 'commentary');
  const preview = (messages.at(-1)?.text || '').trim().slice(0, 160);
  return { id: turn.id, status: turn.status, user: user.trim().slice(0, 500), preview };
}

export function assertDAG(nodes, edges) {
  const ids = new Set(nodes.map(n => n.id)); const next = new Map([...ids].map(id => [id, []])); const degrees = new Map([...ids].map(id => [id, 0]));
  const seen = new Set();
  for (const edge of edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to)) throw new Error('关联节点不存在');
    const key = `${edge.from}\0${edge.to}`; if (seen.has(key)) continue; seen.add(key);
    next.get(edge.from).push(edge.to); degrees.set(edge.to, degrees.get(edge.to) + 1);
  }
  const queue = [...ids].filter(id => degrees.get(id) === 0); let count = 0;
  for (let i = 0; i < queue.length; i++) { const id = queue[i]; count++; for (const target of next.get(id)) { degrees.set(target, degrees.get(target) - 1); if (!degrees.get(target)) queue.push(target); } }
  if (count !== ids.size) throw new Error('该关联会形成环；图谱只支持 DAG。');
  return true;
}

export function buildGraph(threads, histories, branches = [], references = [], favorites = {}, projectTurn = publicTurn) {
  const byId = new Map(threads.map(t => [t.id, t])); const branchMap = new Map(branches.map(b => [b.childThreadId, b]));
  const maps = new Map(); const nodes = []; const edges = []; const warnings = []; const visiting = new Set();
  const visit = thread => {
    if (maps.has(thread.id)) return maps.get(thread.id);
    if (visiting.has(thread.id)) throw new Error('会话来源包含循环'); visiting.add(thread.id);
    const turns = histories.get(thread.id) || []; const branch = branchMap.get(thread.id);
    const parent = byId.get(thread.forkedFromId || branch?.parentThreadId);
    const parentMap = parent ? visit(parent) : new Map(); const parentTurns = parent ? histories.get(parent.id) || [] : [];
    const mapping = new Map(); let previous = null; let prefix = true; let shared = 0;
    for (let i = 0; i < turns.length; i++) {
      const turn = turns[i];
      // Identical stable IDs in the contiguous prefix establish shared history.
      const inherited = prefix && parentTurns[i]?.id === turn.id && parentMap.has(turn.id);
      if (inherited) { mapping.set(turn.id, parentMap.get(turn.id)); previous = parentMap.get(turn.id); shared++; continue; }
      prefix = false;

      const id = nodeKey(thread.id, turn.id); mapping.set(turn.id, id);
      nodes.push({ ...projectTurn(turn), id, turnId: turn.id, threadId: thread.id, threadName: thread.name || thread.preview || '未命名会话', index: i + 1, favorite: !!favorites[id], isLatest: i === turns.length - 1 });
      if (previous) edges.push({ from: previous, to: id, type: previous.startsWith(thread.id + ':') ? 'sequence' : 'branch' });
      previous = id;
    }
    if (parent && turns.length && shared === turns.length) {
      const id='pending:'+thread.id;
      nodes.push({id,threadId:thread.id,threadName:thread.name || '新分支',pending:true,
        user:'',preview:'',index:shared,status:'pending'});
      edges.push({from:previous,to:id,type:'branch'});
    }
    if (parent && !shared) warnings.push(`「${thread.name || thread.id}」的旧分叉位置未知，保留为独立路径。`);
    maps.set(thread.id, mapping); visiting.delete(thread.id); return mapping;
  };
  for (const thread of threads) visit(thread);
  const valid = new Set(nodes.filter(n=>!n.pending).map(n => n.id));
  for (const edge of references) {
    if (!valid.has(edge.from) || !valid.has(edge.to)) continue;
    try { assertDAG(nodes, [...edges, edge]); edges.push({ ...edge, type: 'reference' }); } catch { warnings.push('已忽略一条失效或成环的手动关联。'); }
  }
  assertDAG(nodes, edges);
  const memberships = {};
  for (const [threadId, map] of maps) for (const id of map.values()) (memberships[id] ||= []).push(threadId);
  const pending={};
  for(const node of nodes)if(node.pending){
    memberships[node.id]=[node.threadId];pending[node.threadId]=node.id;
  }
  return { nodes, edges, warnings, memberships, pending, threadTips: Object.fromEntries([...maps].map(([id, map]) => [id, [...map.values()].at(-1)])) };
}
