import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProjectInput } from '@pole/contract';

const here = path.dirname(fileURLToPath(import.meta.url));

/** fixture 根目录（tests/fixtures） */
export function fixtureRoot(): string {
  return path.resolve(here, '..');
}

export interface CaseRef {
  /** 与 dump/ 下的 .txt 同名，保证可溯源 */
  name: string;
  poleClass: 'A' | 'B' | 'C' | 'E' | 'F';
  heightM: number;
  /** 原 xlsx 文件名（不含扩展名） */
  source: string;
}

// 9 份 dump 的实际文件名（取自 dump/ 目录，不猜不补）
export const CASE_FIXTURES: readonly CaseRef[] = [
  { name: 'A类10m综合杆-计算报告_1', poleClass: 'A', heightM: 10, source: 'A类10m综合杆-计算报告_1' },
  { name: 'A类11m综合杆-计算报告_2', poleClass: 'A', heightM: 11, source: 'A类11m综合杆-计算报告_2' },
  { name: 'A类15m综合杆-计算报告_3', poleClass: 'A', heightM: 15, source: 'A类15m综合杆-计算报告_3' },
  { name: 'B类10m综合杆-计算报告_4', poleClass: 'B', heightM: 10, source: 'B类10m综合杆-计算报告_4' },
  { name: 'B类11m综合杆-计算报告_5', poleClass: 'B', heightM: 11, source: 'B类11m综合杆-计算报告_5' },
  { name: 'C类10m综合杆-计算报告_6', poleClass: 'C', heightM: 10, source: 'C类10m综合杆-计算报告_6' },
  { name: 'C类11m综合杆-计算报告_7', poleClass: 'C', heightM: 11, source: 'C类11m综合杆-计算报告_7' },
  { name: 'E类11m综合杆-计算报告_8', poleClass: 'E', heightM: 11, source: 'E类11m综合杆-计算报告_8' },
  { name: 'F类15m综合杆-计算报告_9', poleClass: 'F', heightM: 15, source: 'F类15m综合杆-计算报告_9' },
];

export interface ExpectedPlaceholder {
  caseName: string;
  status: 'pending-kernel';
  /** 本轮不写任何期望数值：公式属 S3/S4，且期望值须由 dump 缓存值自动生成，禁止手抄 */
  checks: null;
  note: string;
}

export interface BrokenRef {
  cell: string;
  sheet: string;
  formula: string;
  group: string;
}

export type FieldKind =
  | 'literal'
  | 'handfill-in-formula'
  | 'missing'
  | 'derived-not-stored'
  | 'broken-ref'
  | 'constant-not-input';

export interface FieldProvenance {
  key: string;
  sheet: string;
  cell: string;
  /** 定位方式：label=<标签锚点> / address=<固定格址> */
  anchor: string;
  kind: FieldKind;
  raw?: string;
  reason?: string;
}

export interface CaseReport {
  summary: {
    caseName: string;
    parsed: number;
    expected: number;
    missing: number;
    brokenRefs: number;
    derivedNotStored: number;
    rate: number;
  };
  fields: FieldProvenance[];
  brokenRefs: BrokenRef[];
  derivedNotStored: FieldProvenance[];
  missing: FieldProvenance[];
  constants: FieldProvenance[];
  notes: string[];
}

export interface ImportReport {
  generatedAt: string;
  generator: string;
  dumpDir: string;
  cases: Record<string, CaseReport>;
}

export interface LoadedCase {
  input: ProjectInput;
  expected: ExpectedPlaceholder;
  report: CaseReport;
}

let cachedReport: ImportReport | null = null;

export function loadImportReport(): ImportReport {
  if (cachedReport === null) {
    cachedReport = JSON.parse(
      readFileSync(path.join(fixtureRoot(), 'importReport.json'), 'utf8'),
    ) as ImportReport;
  }
  return cachedReport;
}

export function loadCase(name: string): LoadedCase {
  const input = JSON.parse(
    readFileSync(path.join(fixtureRoot(), 'cases', name + '.input.json'), 'utf8'),
  ) as ProjectInput;
  const expected = JSON.parse(
    readFileSync(path.join(fixtureRoot(), 'expected', name + '.expected.json'), 'utf8'),
  ) as ExpectedPlaceholder;
  const report = loadImportReport().cases[name];
  if (report === undefined) throw new Error('importReport 缺少案例: ' + name);
  return { input, expected, report };
}
