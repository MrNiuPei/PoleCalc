/**
 * 传输层 DTO —— web 与 server 的唯一数据通道（§A.2 L2「数据全部走服务端契约」）。
 * 本文件同样不含公式与数表；formula/sourceCells 只是字符串字段，内容由服务端运行时填充。
 */

import type { Verdict, TraceNode } from './disclosure.js';
export type { Verdict, TraceNode };

export const API_PREFIX = '/api/v1';

/** §4.5 统一错误体 + §A.5 新增三类 + 本轮内核占位 */
export type ApiErrorCode =
  | 'E_INPUT_DOMAIN'
  | 'E_NUMERIC'
  | 'E_REF_BROKEN'
  | 'E_UNSUPPORTED'
  | 'E_SNAPSHOT_NOT_FOUND'
  | 'E_TOPOLOGY_INDETERMINATE'
  | 'E_LOCK_CONFLICT'
  | 'E_KERNEL_NOT_IMPLEMENTED'
  | 'E_CASE_NOT_FOUND';

export interface ApiErrorBody {
  code: ApiErrorCode;
  message: string;
  cells: string[];
  detail?: string;
}

export interface CheckDto {
  id: string;
  group: string;
  title: string;
  symbol: string;
  value: number | null;
  limit: number | null;
  unit: string;
  ratio: number | null;
  verdict: Verdict;
  verdictText: string;
  /** 受控披露：folded 级别下服务端不返回该字段 */
  formula?: string;
  sourceCells?: string[];
  sourceCellsBroken?: string[];
  policyKeys?: string[];
  inputs?: TraceNode[];
}

export interface CaseSummaryDto {
  caseId: string;
  caseName: string;
  poleClass: string;
  heightM: number;
  /** 来源：fixture 名（dump 解析，非人工命名） */
  source: string;
  updatedAt: string;
  /** 案例库列表页展示（§3.1 卡片：杆型/高度/最大利用率/更新时间） */
  maxRatio: number | null;
}

export interface ComputeResponseDto {
  caseId: string;
  caseName: string;
  computedAt: string;
  /** 结果来源：本轮恒为 fixture-preset */
  resultOrigin: 'fixture-preset' | 'kernel';
  /** 内核阶段标注（§E.7） */
  kernelStage: string;
  disclosure: 'full' | 'folded';
  role: string;
  six: {
    schemaVersion: string;
    engineVersion: string;
    policyHash: string;
    inputHash: string;
    codeTableSnapshotId: string;
    runtimeFingerprint: string;
    tier: number;
  };
  checks: CheckDto[];
  warnings: { key: string; severity: string; note: string }[];
  selfCheck: { code: string; message: string; cells: string[] }[];
  /** 断链单元格（原表 #REF!），结果页灰角标用 */
  brokenCells: string[];
}

export interface CompareResponseDto {
  ids: string[];
  columns: { caseId: string; caseName: string; poleClass: string; heightM: number }[];
  rows: { checkId: string; title: string; symbol: string; values: (number | null)[]; ratios: (number | null)[] }[];
}

export interface EngineFingerprintDto {
  engineVersion: string;
  runtimeFingerprint: string;
  codeTableSnapshotId: string;
  kernelStage: string;
}
