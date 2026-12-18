/**
 * 校核项登记表（设计方案 §2.4 + 架构 §1.2「校核项 19 条（强度 4、法兰 2、螺栓 6、刚度 1、基础 6）」）。
 *
 * 本文件只登记 id / 分组 / 界面文案与是否出判定，**不含公式原文、不含单元格、不含阈值**：
 * 公式与 excelMap 属 §C.1 packages/core 的 report/excelMap 与 domain 计算域，落在 S3/S4；
 * 单元格与公式原文由服务端在运行时作为响应数据下发（ADR-004 受控披露）。
 *
 * §2.4 表中 `foundation.fa`（式 5.2.4 的 fa 修正值）与 `foundation.geo`（A/W/Gk/Nk/垫层几何量）
 * 两行的「容许/判定」列为空，属计算量而非校核项，故归入 FoundationResult；
 * 据此基础校核为 6 条，与 §1.2 的 19 条总数一致（§3.4「基础卡片：六项」互证）。
 */

import type { SectionKey } from './domain.js';

export type CheckGroup = 'strength' | 'flange' | 'bolt' | 'stiffness' | 'foundation';

export interface CheckSpec {
  id: CheckId;
  group: CheckGroup;
  /** 卡片标题（UI 文案，§Z 冻结态内可下调项） */
  title: string;
  /** 利用率条标注符号，取自 §3.4 的条列清单与 §2.4 */
  symbol: string;
  /** 该 check 是否出判定（bolt.*.Fd 在 §2.4 的判定列为空 → 仅出数值） */
  hasVerdict: boolean;
  sectionKey?: SectionKey;
}

export const CHECK_IDS = [
  'strength.subPole',
  'strength.mainPole',
  'strength.arm',
  'strength.base',
  'flange.arm',
  'flange.base',
  'bolt.arm.Fd',
  'bolt.arm.sigmaD',
  'bolt.arm.sigmaAmp',
  'bolt.base.Fd',
  'bolt.base.sigmaD',
  'bolt.base.sigmaAmp',
  'stiffness.pole',
  'foundation.pCentric',
  'foundation.pkEcc',
  'foundation.zeroZone',
  'foundation.recomb',
  'foundation.overturn',
  'foundation.slide',
] as const;

export type CheckId = (typeof CHECK_IDS)[number];

export const STIFFNESS_CHECK_ID: CheckId = 'stiffness.pole';

export const CHECK_SPECS: readonly CheckSpec[] = [
  { id: 'strength.subPole', group: 'strength', title: '副杆底截面强度', symbol: 'σeq / [σ]', hasVerdict: true, sectionKey: 'subPoleBottom' },
  { id: 'strength.mainPole', group: 'strength', title: '主杆底截面强度', symbol: 'σeq / [σ]', hasVerdict: true, sectionKey: 'mainPoleBottom' },
  { id: 'strength.arm', group: 'strength', title: '横臂根截面强度', symbol: 'σ / [σ]', hasVerdict: true, sectionKey: 'armRoot' },
  { id: 'strength.base', group: 'strength', title: '基座底截面强度', symbol: 'σeq / [σ]', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'flange.arm', group: 'flange', title: '横臂法兰厚度', symbol: 't需 / t实', hasVerdict: true, sectionKey: 'armRoot' },
  { id: 'flange.base', group: 'flange', title: '基座法兰厚度', symbol: 't需 / t实', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'bolt.arm.Fd', group: 'bolt', title: '横臂螺栓群最大拉力', symbol: 'Fd', hasVerdict: false, sectionKey: 'armRoot' },
  { id: 'bolt.arm.sigmaD', group: 'bolt', title: '横臂螺栓复合拉应力', symbol: 'σd / [fd]', hasVerdict: true, sectionKey: 'armRoot' },
  { id: 'bolt.arm.sigmaAmp', group: 'bolt', title: '横臂螺栓应力幅', symbol: 'σe / σap', hasVerdict: true, sectionKey: 'armRoot' },
  { id: 'bolt.base.Fd', group: 'bolt', title: '地脚螺栓群最大拉力', symbol: 'Fd', hasVerdict: false, sectionKey: 'baseBottom' },
  { id: 'bolt.base.sigmaD', group: 'bolt', title: '地脚螺栓复合拉应力', symbol: 'σd / [fd]', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'bolt.base.sigmaAmp', group: 'bolt', title: '地脚螺栓应力幅', symbol: 'σe / σap', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'stiffness.pole', group: 'stiffness', title: '杆顶风致挠度', symbol: 'u / u_allow', hasVerdict: true },
  { id: 'foundation.pCentric', group: 'foundation', title: '中心荷载基底压力', symbol: 'p / 1.2fa', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'foundation.pkEcc', group: 'foundation', title: '偏心荷载基底最大压力', symbol: 'pkmax / 1.2fa', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'foundation.zeroZone', group: 'foundation', title: '零应力区宽度', symbol: 'a / B/6', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'foundation.recomb', group: 'foundation', title: '合力偏心重组合', symbol: 'pkmax / 1.2fa', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'foundation.overturn', group: 'foundation', title: '抗倾覆稳定', symbol: 'B/2/e / 1.6', hasVerdict: true, sectionKey: 'baseBottom' },
  { id: 'foundation.slide', group: 'foundation', title: '抗滑移稳定', symbol: '(Fk+Gk)μ/Ph / 1.2', hasVerdict: true, sectionKey: 'baseBottom' },
] as const;

export const GROUP_COUNT: Readonly<Record<CheckGroup, number>> = {
  strength: 4,
  flange: 2,
  bolt: 6,
  stiffness: 1,
  foundation: 6,
};

export function checkSpec(id: CheckId): CheckSpec {
  const hit = CHECK_SPECS.find((s) => s.id === id);
  if (hit === undefined) throw new Error('未知 check id: ' + String(id));
  return hit;
}
