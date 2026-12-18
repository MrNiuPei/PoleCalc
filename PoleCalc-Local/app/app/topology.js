// L1 app/topology.js — 拓扑可解性分级（§D-11.2：传力路径唯一(树)→Tier0 标量链；成环→Tier1 位移法）
export function detectTopology(input) {
  const members = input.members || [];
  const keys = new Set(members.map(m => m.key));
  const parent = {}; for (const m of members) parent[m.key] = m.parentKey || '__ground__';
  const find = (x) => { while (parentOf[x] !== x) x = parentOf[x]; return x; };
  const parentOf = {}; for (const k of keys) parentOf[k] = k; parentOf.__ground__ = '__ground__';
  const cycles = [];
  let isTree = true;
  const union = (a, b, tag) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) { isTree = false; cycles.push(tag); return false; }
    parentOf[ra] = rb; return true;
  };
  for (const m of members) {
    const p = m.parentKey || '__ground__';
    if (m.parentKey && !keys.has(m.parentKey)) { const e = new Error('构件 ' + m.key + ' 的 parentKey 不存在'); e.code = 'E_VALIDATION'; throw e; }
    if (m.kind !== 'brace') union(m.key, p, m.key + '->' + p);
    else { // 撑杆连接两点：若两点已连通 → 形成闭合传力回路
      const to = m.toKey; if (!keys.has(to)) { const e = new Error('撑杆 ' + m.key + ' 的 toKey 不存在'); e.code = 'E_VALIDATION'; throw e; }
      union(m.key, p, m.key + '->' + p); union(m.key, to, m.key + '->' + to);
    }
  }
  // 立杆段必须互不重复且共轴：按标高简单校验
  const vs = members.filter(m => m.kind === 'vsegment').sort((a, b) => a.zb - b.zb);
  for (let i = 1; i < vs.length; i++) if (Math.abs(vs[i].zb - vs[i - 1].zt) > 1e-9) { const e = new Error('立杆段标高不连续: ' + vs[i].key); e.code = 'E_VALIDATION'; throw e; }
  let maxDepth = 0;
  for (const m of members) { let d = 0, cur = m.key; const seen = new Set(); while (parent[cur] && parent[cur] !== '__ground__' && !seen.has(cur)) { seen.add(cur); cur = parent[cur]; d++; } maxDepth = Math.max(maxDepth, d); }
  return { tier: isTree ? 0 : 1, isTree, cycles, maxDepth };
}