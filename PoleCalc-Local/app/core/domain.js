// L0 core/domain.js — 输入模型/归一化/域检查（不含公式语义）+ CalcPolicy（ADR-003 三态、§Z 冻结默认三件套）
export const SCHEMA_VERSION = 'polecalc-1.0';
// v2.2 冻结默认（§Z）：withWidth × perSegment × total；对照开关常驻可切
export const DEFAULT_POLICY = {
  stiffnessLoadSource: 'withWidth',   // 'excel' = wk_as_lineLoad（不乘 De），仅并列对照
  deflectionMethod: 'perSegment',     // 'independent' 复刻原表 u_x 两项（暴露 θ·h 漏项）
  deflectionAllow: 'total',           // 'mainPlusBase' 模板残留口径，仅对照
  armAmplification: [2, 3, 3, 3],     // D6 [臂弯,臂扭,杆弯,杆扭]；可编辑、计入 policyHash
  boltDouble13: 'both',               // D5 双重 1.3：主判定+单重对照并列（'single' 可切）
  mainPoleStrengthRef: 'corrected',   // D1/D15 引用改正（原 7.2 行误引 → 263.1 翻案）
  foundationLoadSource: 'baseBottom', // 基础作用力取基底截面（原 P1-14 轴向/两重度问题按 dump 拆分 γc/γsoil）
  t1Basis: 'segment',                 // Q-C：T1=0.013H 的 H 取本段（dump 实证 R288 三段各自）；'total' 对照
  zHBasis: 'dump',                    // φ1 的 z/H：dump 口径（基座=(Hb/2)/(Hb+Hm)、主/副共用 (Hm/2+Hb)/(Hb+Hm)）；'generic'=(段中点)/总高
  angleCoeffMode: 'dump',             // G-4：多边形折角系数分段不一致，'dump'按构件输入 angleApply 显式控制
  stiffnessForceBasis: 'standard',    // A-8：挠度用标准值；'designDivGamma' 复现原表 设计值/γ 路径
  muS16: 'table',                     // D11 十六边形 0.8/0.9 冲突：'table'判定+trace 双显
  mohrStepsPerSegment: 12,            // Simpson 分段步数（被积函数分段三次，≥4 即精确）
  weightBasis: 'excelIFChain'         // G-5 KA_WEIGHT 分段分支原样保留（weightKAOverride）
};
export function mergePolicy(p) { return Object.assign({}, DEFAULT_POLICY, p || {}); }
export const POLICY_KEYS = Object.keys(DEFAULT_POLICY);
export const ARM_TYPES = ['照明灯臂', '横臂', '小挑臂'];
// ---------- 归一化：输入以工程单位声明（mm/m/kN/kPa），此处统一为 m/kN 计算域 ----------
export function normalize(input) {
  const inp = JSON.parse(JSON.stringify(input));
  inp.members = (inp.members || []).map((m, i) => {
    const o = Object.assign({ sourceRowOrder: i }, m);
    if (o.kind === 'vsegment') {
      o.dTop = (o.dTopMm != null ? o.dTopMm : o.dTop * 1000) / 1000;
      o.dBottom = (o.dBottomMm != null ? o.dBottomMm : o.dBottom * 1000) / 1000;
      o.t = (o.tMm != null ? o.tMm : o.t * 1000) / 1000;
      o.zb = o.elevBottom; o.zt = o.elevTop; o.h = o.elevTop - o.elevBottom;
    } else if (o.kind === 'arm') {
      if (!o.armType) { const hit = ARM_TYPES.filter(t => o.key === t || (o.key || '').startsWith(t)).sort((a, b) => b.length - a.length)[0]; o.armType = hit || '横臂'; }
      o.dTop = (o.dTopMm != null ? o.dTopMm : o.dTop * 1000) / 1000;
      o.dBottom = (o.dBottomMm != null ? o.dBottomMm : o.dBottom * 1000) / 1000;
      o.t = (o.tMm != null ? o.tMm : o.t * 1000) / 1000;
      o.len = o.lengthM != null ? o.lengthM : o.lengthMm / 1000;
    }
    return o;
  });
  inp.devices = (inp.devices || []).map((d, i) => Object.assign({ sourceRowOrder: i }, d));
  inp.policy = mergePolicy(inp.policy);
  return inp;
}
// ---------- 域检查（前端同款逻辑在服务端复跑；不含公式，合规 D-05R） ----------
export function validateInput(input) {
  const errors = [], warnings = [];
  const env = input.environment || {};
  if (!['A', 'B', 'C', 'D'].includes(env.roughness)) errors.push({ field: 'environment.roughness', msg: '必须为 A/B/C/D' });
  if (!(env.w0 > 0)) errors.push({ field: 'environment.w0', msg: '基本风压必须 > 0' });
  if (!(env.gammaQ > 0 || env.gammaQ === undefined)) errors.push({ field: 'environment.gammaQ', msg: '必须 > 0' });
  const ms = input.members || [];
  if (!ms.length) errors.push({ field: 'members', msg: '至少一个构件' });
  let top = 0;
  for (const m of ms) {
    if (m.kind === 'vsegment') {
      if (!(m.dBottom > 0 && m.dTop > 0)) errors.push({ field: m.key, msg: '口径必须 > 0' });
      if (!(m.t > 0)) errors.push({ field: m.key, msg: '壁厚必须 > 0' });
      if (m.t >= m.dBottom / 2) errors.push({ field: m.key, msg: '壁厚超过半径，薄壁假设失效' });
      if (!(m.zt > m.zb)) errors.push({ field: m.key, msg: '标高区间无效' });
      top = Math.max(top, m.zt);
    } else if (m.kind === 'arm') {
      if (!(m.len > 0)) errors.push({ field: m.key, msg: '臂长必须 > 0' });
      if (m.armType && ['照明灯臂', '横臂', '小挑臂'].indexOf(m.armType) < 0) warnings.push({ field: m.key, msg: '未知臂类型（应为 照明灯臂/横臂/小挑臂），按横臂呈现' });
      if (!(Number.isFinite(m.azimuthDeg))) warnings.push({ field: m.key, msg: '缺方位角，按 0° 计' });
    }
    if (!m.shape || !m.material) errors.push({ field: m.key, msg: '缺截面形状或材质' });
  }
  const keys = new Set(ms.map(m => m.key));
  if (keys.size !== ms.length) errors.push({ field: 'members', msg: '构件 key 必须唯一（语义主键 ADR-002）' });
  for (const m of ms) if (m.parentKey && !keys.has(m.parentKey)) errors.push({ field: m.key, msg: 'parentKey 指向不存在构件' });
  for (const d of (input.devices || [])) {
    if (!d.hostMemberKey || !keys.has(d.hostMemberKey)) errors.push({ field: d.key || 'device', msg: '设备必须挂到已有构件(hostMemberKey)' });
    if (!(d.area > 0)) errors.push({ field: d.key || 'device', msg: '迎风面积必须 > 0' });
    if (!(d.stationElev >= 0 && d.stationElev <= top + 1e-9)) errors.push({ field: d.key || 'device', msg: '设备标高超出杆顶' });
    if (!(Number.isFinite(d.offsetM))) warnings.push({ field: d.key || 'device', msg: '缺水平偏距，按 0 计' });
  }
  const g = input.ground || {};
  for (const k of ['B', 'L', 'depth', 'fak']) if (!(g[k] > 0) && k !== 'fak' && g[k] === undefined) errors.push({ field: 'ground.' + k, msg: '必须 > 0' });
  return { ok: errors.length === 0, errors, warnings };
}