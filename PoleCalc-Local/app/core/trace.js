// L0 core/trace.js — TraceNode 树构建器（纯函数、零依赖；ADR-004：公式原文是数据，裁剪只发生在服务端序列化阶段）
export function node(symbol, value, opts = {}) {
  const n = { symbol, value: norm(value) };
  if (opts.unit) n.unit = opts.unit;
  if (opts.formula) n.formula = opts.formula;
  if (opts.sourceCell) n.sourceCell = opts.sourceCell;
  if (opts.substitution) n.substitution = opts.substitution;
  if (opts.children) n.children = opts.children.filter(Boolean);
  if (opts.warn) n.warn = opts.warn;
  return n;
}
export function nodes(list) { return list.flat().filter(Boolean); }
function norm(v) {
  if (typeof v === 'number' && !Number.isFinite(v)) return null; // NaN/Inf 不落 trace，转自检告警
  return v;
}
export const fmt = (v, sig = 6) => (v === null || v === undefined || !Number.isFinite(v)) ? '-' : Number(v.toPrecision(sig));
export const sub = (formula, pairs) => formula + '  [' + pairs.map(p => p[0] + '=' + fmt(p[1], 10)).join(', ') + ']'