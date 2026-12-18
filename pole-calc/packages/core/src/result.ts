/**
 * 结果对象（设计方案 §2.5 / §4.4）。本轮只定义契约，不产生任何数值。
 * 注意：CheckResult.formula / sourceCells 属服务端运行时数据（ADR-004 受控披露），
 *      前端产物中不得出现这些字段的硬编码值（§C.3 红线 2）。
 */

import type { MemberKey, SectionKey, Shape, SixTuple } from './domain.js';
import type { CheckId } from './checks.js';
import type { PolicyMode } from './domain.js';

/** 可展开代入值树（§4.4） */
export interface TraceNode {
  /** 符号，如 βz(主杆) */
  symbol: string;
  value: number | string | null;
  unit?: string;
  /** Excel 原文（受控披露字段，viewer 级别由服务端裁掉） */
  formula?: string;
  /** 来源单元格，如 灯杆受力计算!N302（受控披露字段） */
  sourceCell?: string;
  /** 代入式，如 1+2×2.5×0.14×0.6984×√(1+0.8925²)（受控披露字段） */
  substitution?: string;
  children?: TraceNode[];
}

export type Verdict = 'pass' | 'fail' | 'not-evaluated' | 'error';

export interface CheckResult {
  id: CheckId;
  title: string;
  symbol: string;
  value: number | null;
  limit: number | null;
  unit: string;
  /** value/limit → 利用率条形 */
  ratio: number | null;
  verdict: Verdict;
  /** 「强度满足」/「强度不满足」，与 Q69 等原文一致 */
  verdictText: string;
  /** Excel 原文串（运行时数据） */
  formula: string;
  /** 来源单元格集合（运行时数据） */
  sourceCells: string[];
  /** 断链单元格（D3/D4：原表 #REF! 灰角标） */
  sourceCellsBroken?: string[];
  policyKeys: string[];
  inputs: TraceNode[];
  /** 关联截面（动态段数下由服务端实例化） */
  sectionKey?: SectionKey;
  /** 结果元信息 */
  kernelStage?: string;
}

export interface SectionProps {
  memberKey: MemberKey;
  shape: Shape;
  AgM2: number;
  IxM4: number;
  IyM4: number;
  CxM: number;
  CyM: number;
  QOverIt: number;
  COverJ: number;
  kA: number;
  kI: number;
  kC: number;
  kT: number;
  kJ: number;
  angleDeg: number;
}

export interface InternalForces {
  sectionKey: SectionKey;
  N: number;
  Mx: number;
  My: number;
  M: number;
  T: number;
  V: number;
  breakdown: {
    deviceId?: string;
    FwindKn?: number;
    armLenM?: number;
    MxKnM?: number;
    weightKn?: number;
    offsetXM?: number;
    gammaG?: number;
    MyKnM?: number;
  }[];
  selfWindMomentKnM: number;
  policyApplied: string[];
}

export interface CalcWarning {
  key: string;
  severity: 'yellow' | 'red';
  cells: string[];
  excelParity: number | null;
  corrected: number | null;
  note: string;
}

export interface SelfCheckIssue {
  code: string;
  message: string;
  cells: string[];
}

export interface MemberResult {
  key: MemberKey;
  sectionProps: SectionProps;
}

export interface DeviceWindRow {
  deviceId: string;
  muZ: number;
  betaGz: number;
  muS: number;
  wk0: number;
  wk: number;
}

export interface SectionResult {
  sectionKey: SectionKey;
  forces: InternalForces;
}

export interface FoundationResult {
  /** 荷载接口来源标注（D4） */
  loadSource: 'excelRef' | 'baseBottom' | 'manual';
  broken: boolean;
}

/** §2.5 CaseResult */
export interface CaseResult {
  meta: {
    caseId: string;
    caseName: string;
    poleClass: string;
    heightM: number;
    computedAt: string;
    six: SixTuple;
  };
  members: MemberResult[];
  deviceLoad: DeviceWindRow[];
  sections: SectionResult[];
  checks: CheckResult[];
  foundation: FoundationResult | null;
  warnings: CalcWarning[];
  selfCheck: SelfCheckIssue[];
  /** 本轮内核未实现，结果来源标注（fixture 预置） */
  resultOrigin: 'fixture-preset' | 'kernel';
  policyMode: PolicyMode;
}
