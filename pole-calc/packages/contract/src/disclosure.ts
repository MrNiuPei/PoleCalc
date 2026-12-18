/**
 * 披露分级（ADR-004，v2.1 定稿；架构 §D-13.2）—— 响应序列化阶段的纯投影函数。
 *
 * editor / reviewer 见全量 trace（符号、数值、公式原文、单元格、代入值）；
 * viewer 与外部只读链接默认折叠公式原文与代入式，可由 reviewer 显式授权展开（授权落审计）。
 *
 * 边界（§C.3 红线 2 的 v2.1 澄清）：服务端运行时返回 trace 属受控披露，
 * 不构成「公式下发到前端产物」；CI 扫描对象只有构建产物与依赖图。
 *
 * 时序约束（§A.4 推断③）：裁剪只发生在响应序列化阶段，不得在生成 trace 时按角色跳过 ——
 * 否则「同一案例在不同角色下算出不同结果」会自然发生。故本文件输入永远是全量数据。
 *
 * 注意：本包不得依赖 @pole/core（否则 web→contract→core 会撞红线 2）。
 * 因此这里自带 wire 侧的 Verdict / TraceNode 定义，与 core 的领域类型结构一致，
 * 一致性由 tests/fixtures 的契约兼容测试保证。
 */

export type Verdict = 'pass' | 'fail' | 'not-evaluated' | 'error';

export interface TraceNode {
  symbol: string;
  value: number | string | null;
  unit?: string;
  formula?: string;
  sourceCell?: string;
  substitution?: string;
  children?: TraceNode[];
}

export interface DisclosableCheck {
  id: string;
  title: string;
  symbol: string;
  value: number | null;
  limit: number | null;
  unit: string;
  ratio: number | null;
  verdict: Verdict;
  verdictText: string;
  formula?: string;
  sourceCells?: string[];
  sourceCellsBroken?: string[];
  policyKeys?: string[];
  inputs?: TraceNode[];
}

/** §D-12.5 角色 */
export type Role = 'viewer' | 'editor' | 'reviewer' | 'tablePublisher';

export type DisclosureLevel = 'full' | 'folded';

export const ROLES: readonly Role[] = ['viewer', 'editor', 'reviewer', 'tablePublisher'];

export function isRole(v: unknown): v is Role {
  return typeof v === 'string' && (ROLES as readonly string[]).includes(v);
}

/**
 * 角色 → 默认披露级别（ADR-004）。
 * TODO(待决 Q-K)：tablePublisher 的 trace 披露级别两份资料均未写明，
 *   此处不臆断，保守按 folded 处理并登记待决（只影响可见字段，不影响计算结果）。
 */
export function disclosureForRole(role: Role): DisclosureLevel {
  return role === 'editor' || role === 'reviewer' ? 'full' : 'folded';
}

/** 折叠时剥离的字段：公式原文与代入式（§D-13.2 折叠态仍显示条文号/来源单元格/数值/判定） */
const FOLDED_STRIP = ['formula', 'substitution'] as const;

export function projectTraceNode(node: TraceNode, level: DisclosureLevel): TraceNode {
  if (level === 'full') return node;
  const out: TraceNode = { symbol: node.symbol, value: node.value };
  if (node.unit !== undefined) out.unit = node.unit;
  if (node.sourceCell !== undefined) out.sourceCell = node.sourceCell;
  if (node.children !== undefined) {
    out.children = node.children.map((c) => projectTraceNode(c, level));
  }
  return out;
}

export function projectCheck<T extends DisclosableCheck>(check: T, level: DisclosureLevel): T {
  if (level === 'full') return check;
  const stripped = { ...check } as Record<string, unknown>;
  for (const f of FOLDED_STRIP) delete stripped[f];
  if (check.inputs !== undefined) {
    stripped.inputs = check.inputs.map((n) => projectTraceNode(n, level));
  }
  return stripped as T;
}

/** reviewer 显式授权展开（动作需落审计，§D-13.2）——此处只给纯数据结构，写库属 S3 */
export interface ExpansionGrant {
  grantedBy: string;
  target: string;
  grantedAt: string;
}
