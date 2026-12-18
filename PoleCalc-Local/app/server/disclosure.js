// server/disclosure.js — 披露裁剪唯一入口（§A.4 顺序约束③：只在响应序列化阶段裁剪，绝不影响计算；ADR-004）
// viewer/外部链接默认 folded：剥离 formula/substitution，保留 符号/数值/单位/来源单元格/判定；并对残留串做公式特征净化。
var CELL_RE = /[A-Z]{1,2}\d{2,}/;
var SUBST_RE = /\d+(?:\.\d+)?[·x*]\s?\d+(?:\.\d+)?[·x*]\s?\d+/;
function sanitizeStr(s) { if (typeof s !== 'string') return s; if (SUBST_RE.test(s)) return ''; if (/^=.+/.test(s) && CELL_RE.test(s)) return ''; return s; }
function projectTraceNode(n, folded) {
  var out = { symbol: sanitizeStr(n.symbol), value: n.value };
  if (n.unit) out.unit = n.unit;
  if (n.sourceCell) out.clause = sanitizeStr(n.sourceCell); // 全级/折叠级都保留来源（条文号/单元格）供核验定位；字段名统一为 clause
  if (!folded) { if (n.formula) out.formula = n.formula; if (n.substitution) out.substitution = n.substitution; }
  if (n.warn) out.warn = sanitizeStr(n.warn);
  if (n.children) out.children = n.children.map(function (c) { return projectTraceNode(c, folded); });
  return out;
}
function projectCheck(c, folded) {
  var out = { id: c.id, group: c.group, title: c.title, unit: c.unit, value: c.value, allow: c.allow, hasVerdict: c.hasVerdict, verdict: c.verdict, utilization: c.utilization, sectionKey: c.sectionKey, segments: c.segments, method: c.method, allowBasis: c.allowBasis, compare: c.compare };
  if (c.sourceCells) out.cells = c.sourceCells;
  if (!folded && c.trace) out.trace = projectTraceNode(c.trace, false);
  if (folded && c.trace) out.trace = projectTraceNode(c.trace, true);
  if (c.notes) out.notes = c.notes.map(sanitizeStr);
  return out;
}
export function disclosureForRole(role) {
  if (role === 'owner' || role === 'reviewer' || role === 'editor') return 'full';
  return 'folded'; // viewer / tablePublisher 默认折叠（保守，§D-13.2）
}
export function projectCase(result, mode) {
  var folded = mode !== 'full';
  var out = JSON.parse(JSON.stringify(result));
  out.checks = out.checks.map(function (c) { return projectCheck(c, folded); });
  out.trace = (out.trace || []).map(function (n) { return projectTraceNode(n, folded); });
  return out;
}