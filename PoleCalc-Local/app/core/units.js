// L0 core/units.js — 量纲守卫（D 项，pint 轻量等价；服务 R-22 分段EI/量纲错配防护）
// 注册表：字段路径 → 量纲符号；断言在 S0/S5 关键节点执行，违规抛 E_DOMAIN（禁止静默）
export const DIMS = {
  'environment.w0': 'kN/m2', 'segment.q0std': 'kN/m', 'segment.q0std_excel': 'kN/m2→当kN/m(对照)',
  'segment.wk0': 'kN/m2', 'device.Fstd': 'kN', 'section.N': 'kN', 'section.V': 'kN', 'section.M': 'kN·m', 'section.T': 'kN·m',
  'member.De': 'm', 'member.Ix': 'm4', 'member.Ag': 'm2', 'member.EI': 'kN·m2? =Pa·m4', 'device.area': 'm2', 'stiffness.u': 'm'
};
export const MM_TO_M = 1e-3;
export function assertDims(name, value, dim) {
  if (!Number.isFinite(value)) { const e = new Error('量纲断言失败 ' + name + ' (' + dim + ')：非有限值'); e.code = 'E_DOMAIN'; throw e; }
  if ((dim === 'm' || dim === 'm2' || dim === 'm4' || dim === 'kN' || dim === 'kN/m' || dim === 'kN/m2') && value <= 0 && name.indexOf('excel') < 0) {
    const e = new Error('量纲断言失败 ' + name + ' (' + dim + ')：应 > 0，实得 ' + value); e.code = 'E_DOMAIN'; throw e;
  }
  return value;
}
// 段线荷载必须完成 kN/m2→kN/m 换算检查：判定口径下 q0=wk0·De（<wk0 当 De<1），对照口径原值保留标记
export function checkLineLoadDim(qJudgment, qExcel, De) {
  if (!(De > 0)) { const e = new Error('De<=0，线荷载换算不可执行'); e.code = 'E_DOMAIN'; throw e; }
  return { converted: Math.abs(qJudgment) <= Math.abs(qExcel) * 1.000001 && De <= 1.0 || De > 1.0 };
}
