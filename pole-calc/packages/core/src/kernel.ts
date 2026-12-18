/**
 * 计算内核接口占位 —— 本轮（骨架）**不实现任何公式**。
 *
 * 归属阶段：架构 §E.7 的 S3（主数据落库 + 六元组 + 角色披露）与 S4（拓扑数组化 + 内力/抗力装配）。
 * 设计方案 §4.5 的目标签名是同步纯函数 runCalculation(input): CaseResult；
 * 内核实现后把本文件的 runKernel 换成该实现即可，server 与 cli 的调用点不变（§C.3 硬规则 3 的 parity 前提）。
 */

import type { CalcPolicy, CodeTableSnapshot, ProjectInput } from './domain.js';
import type { CheckResult, TraceNode } from './result.js';

/** TODO(S3/S4)：内核未实现阶段的错误码（§4.5 四类之外新增，见 §A.5 与 BUILD-NOTES） */
export const KERNEL_NOT_IMPLEMENTED = 'E_KERNEL_NOT_IMPLEMENTED';

export const KERNEL_STAGE = 'S3/S4';

export interface KernelContext {
  /** §C.3 硬规则 4：数表一律注入，内核不得 import 常量表 */
  codeTableSnapshot: CodeTableSnapshot;
  policy: CalcPolicy;
}

export type KernelOutcome =
  | { ok: false; code: typeof KERNEL_NOT_IMPLEMENTED; stage: typeof KERNEL_STAGE; todo: string[] }
  | { ok: true; checks: CheckResult[]; trace: TraceNode[] };

/** S3/S4 落地后的目标签名（先以类型形式冻结契约） */
export type RunCalculation =
  (input: ProjectInput, ctx: KernelContext) => { checks: CheckResult[]; trace: TraceNode[] };

/**
 * 占位实现：永远返回未实现。不做任何数值推断，也不给出任何口径默认值。
 * 纯函数：无 IO、无副作用、无环境变量读取。
 */
export function runKernel(_input: ProjectInput, _ctx: KernelContext): KernelOutcome {
  return {
    ok: false,
    code: KERNEL_NOT_IMPLEMENTED,
    stage: KERNEL_STAGE,
    todo: [
      'S3: 数表 seed v0 与快照注入（§D-12.2）',
      'S4: 几何→截面特性→风压→内力→抗力→基础 全链公式（§2.3 S0~S11）',
      'S4: D1~D20 策略开关生效与双值并列（§2.6）',
      'S3/S4: trace 生成（公式原文 + 单元格 + 代入式，验收硬标准②）',
      'S4: 拓扑分级 tier 检测（§D-11.2 环路检测）',
      '暂缓: 挠度/刚度（MrNiu 2026-12-14 指令，stiffnessMode=notEvaluated）',
    ],
  };
}

export function isKernelImplemented(): boolean {
  return false;
}

/**
 * 刚度项的本轮固定呈现（附录 B 验收硬标准④：未评价项显示「未评价」而非「满足」）。
 * 这是**呈现规则**而非计算结论：原表 J360 写死「满足」属已知缺陷（D17），不得复刻。
 */
export function stiffnessNotEvaluated(): Pick<CheckResult, 'value' | 'limit' | 'ratio' | 'verdict' | 'verdictText'> {
  return {
    value: null,
    limit: null,
    ratio: null,
    verdict: 'not-evaluated',
    verdictText: '未评价',
  };
}
