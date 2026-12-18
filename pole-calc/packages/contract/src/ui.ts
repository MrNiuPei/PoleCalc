/**
 * 纯展示口径：利用率分色与向导分组。
 * 阈值取自设计方案 §3.4 原文（≤70% 绿、70~95% 黄、>95% 橙、>100% 红、
 * not-evaluated 灰斜纹、error 红叉），**不是**本骨架自定的判定阈值。
 */

import type { Verdict } from './disclosure.js';

export type UtilizationTier = 'ok' | 'watch' | 'high' | 'over' | 'not-evaluated' | 'error';

/** §3.4 三档分色阈值（70 / 95 / 100，单位：%） */
export const UTILIZATION_THRESHOLDS = { okMax: 70, watchMax: 95, highMax: 100 } as const;

export const TIER_LABEL: Record<UtilizationTier, string> = {
  ok: '绿',
  watch: '黄',
  high: '橙',
  over: '红',
  'not-evaluated': '灰斜纹',
  error: '红叉',
};

/**
 * ratio 传入 0~1 的小数（value/limit），内部按百分比分档。
 * verdict 优先：未评价与错误一律不按数值着色（验收硬标准④）。
 */
export function utilizationTier(ratio: number | null, verdict: Verdict): UtilizationTier {
  if (verdict === 'error') return 'error';
  if (verdict === 'not-evaluated') return 'not-evaluated';
  if (ratio === null || !Number.isFinite(ratio)) return 'not-evaluated';
  const pct = ratio * 100;
  if (pct > UTILIZATION_THRESHOLDS.highMax) return 'over';
  if (pct > UTILIZATION_THRESHOLDS.watchMax) return 'high';
  if (pct > UTILIZATION_THRESHOLDS.okMax) return 'watch';
  return 'ok';
}

/** §3.2 五步向导（分组与 §2.1 的 G1~G5 对齐） */
export const WIZARD_STEPS = [
  { key: 'basics', title: '基本规定', source: '灯杆受力计算 §一（G1）' },
  { key: 'devices', title: '搭载设施', source: '灯杆受力计算 3.1 设备清单（G2）' },
  { key: 'members', title: '构件几何与材料', source: '灯杆部件计算说明书 §一~§四（G3）' },
  { key: 'connections', title: '连接副', source: '部件表 §三·4/5、§四·4/5（G4）' },
  { key: 'foundation', title: '基础', source: '独立基础核算报告（G5）' },
] as const;

export type WizardStepKey = (typeof WIZARD_STEPS)[number]['key'];
