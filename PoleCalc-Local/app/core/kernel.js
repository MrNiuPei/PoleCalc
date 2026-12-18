// L0 core/kernel.js — S0~S11 编排（纯函数：数表由入参注入=红线4；无任何 IO/npm/环境访问=红线1）
import { normalize, validateInput, mergePolicy } from './domain.js';
import { resolveCodeTables } from './tables.js';
import { sectionProps } from './section.js';
import { deviceWind, segmentWind } from './wind.js';
import { buildTopology, sectionForces } from './forces.js';
import { solveStiffness, profileCurves } from './stiffness.js';
import { CHECK_IDS, CHECK_SPEC, strengthCheck, stiffnessCheck, flangeChecks, boltChecks, foundationChecks } from './checks.js';
import { node } from './trace.js';
export function runCalculation(rawInput, { snapshot, policy }) {
  const input = normalize(rawInput);
  if (policy) input.policy = mergePolicy(policy);
  const pol = input.policy;
  const val = validateInput(input);
  if (!val.ok) { const e = new Error('输入域检查未通过'); e.code = 'E_VALIDATION'; e.details = val.errors; throw e; }
  const env = Object.assign({ gammaG: 1.3, gammaQ: 1.5 }, input.environment);
  const ctx = resolveCodeTables(snapshot, env.roughness);
  const warnings = val.warnings.slice();
  const trace = [];
  // S2 截面特性（每构件自身 E/Ix=R-22）
  const props = {};
  for (const m of input.members) {
    const p = sectionProps(m, ctx);
    p.E = ctx.youngs(m.material);
    p.EI = p.E * p.Ix;
    p.muS = m.muS != null ? m.muS : null;
    props[m.key] = p;
    m.weight = p.weight; m.De = p.De;
    trace.push(p.trace);
  }
  const { vs, arms, geom } = buildTopology(input);
  // S3 设备风压 + S4 构件风振链
  const wDev = {};
  for (const d of input.devices) { const w = deviceWind(d, env, ctx, pol); wDev[d.key] = w; trace.push(w.trace); }
  const wSeg = {};
  for (const m of input.members) {
    const p = props[m.key];
    const segLike = { key: m.key, shape: m.shape, h: m.kind === 'vsegment' ? p.H : p.H, zb: m.kind === 'vsegment' ? m.zb : 0, zt: m.kind === 'vsegment' ? m.zt : p.H, De: p.De, muS: m.muS, role: m.role };
    wSeg[m.key] = segmentWind(segLike, geom, env, ctx, pol); trace.push(wSeg[m.key].trace);
    if (ctx.muSConflict && m.shape === '十六边形') warnings.push({ id: 'D11', field: m.key, msg: '十六边形 μs 表值与 M303 IF 分支并存（0.8/0.9），判定按表值，原样不修正' });
  }
  // S5 控制截面内力
  const S = sectionForces(input, { vs, arms, geom }, wSeg, wDev, env, pol);
  trace.push(...S.trace);
  const checks = [];
  // S6 强度：立杆段 + 臂根（legacy 四 id 映射 role）
  const legacyMap = { base: 'strength.base', main: 'strength.mainPole', sub: 'strength.subPole', 基座: 'strength.base', 主杆: 'strength.mainPole', 副杆: 'strength.subPole' };
  for (const vseg of vs) {
    const id = legacyMap[vseg.role] || ('strength.' + vseg.key);
    if (!CHECK_SPEC[id] && !id.startsWith('strength.')) continue;
    const sec = S.bySection[vseg.key + '@bottom'];
    const notes = [];
    if (id === 'strength.mainPole' && pol.mainPoleStrengthRef === 'corrected') notes.push('D1/D15：原表引用行误（7.2→263.1 翻案）已按 corrected 计算，excelParity 仅报告层对照');
    const chk = strengthCheck(CHECK_SPEC[id] ? id : id, sec, props[vseg.key], ctx, notes);
    if (!CHECK_SPEC[id]) { chk.title = vseg.key + ' 强度'; chk.group = 'strength'; chk.unit = 'MPa'; }
    checks.push(chk);
  }
  for (const a of arms) {
    const sec = S.bySection[a.key + '@root'];
    const chk = strengthCheck('strength.arm', sec, props[a.key], ctx, ['A-12：臂强度按 dump M69 完整式（含轴/扭项），设计方案 §2.4 简化表述以 dump 为准']);
    if (arms.length > 1) chk.id = 'strength.' + a.key;
    chk.title = a.key + ((a.armType && a.armType !== a.key) ? '（' + a.armType + '）' : '') + ' 强度';
    chk.armType = a.armType || '横臂';
    checks.push(chk);
  }
  // S7 法兰 + S8 螺栓（连接副数组）
  for (const conn of (input.connections || [])) {
    // 输入允许平铺 n/diaMm/X，统一收拢进 bolts 结构
    if (!conn.bolts) conn.bolts = { n: conn.n, diaMm: conn.diaMm, X: conn.X };
    if (!conn.flange) conn.flange = { tRealMm: conn.tRealMm, L: conn.L, l: conn.l, betaDeg: conn.betaDeg, eta: conn.eta };
    const hostKey = conn.memberKey;
    const sec = S.bySection[conn.sectionKey || (hostKey + (conn.part === 'arm' ? '@root' : '@bottom'))];
    if (!sec) { warnings.push({ id: 'E1', field: conn.key, msg: '连接副截面定位失败，已跳过（自检报错）' }); continue; }
    conn.idBolt = conn.boltMode === 'arm' ? 'bolt.arm' : 'bolt.base';
    conn.idFlange = conn.boltMode === 'arm' ? 'flange.arm' : 'flange.base';
    if (arms.length > 1 || (input.connections || []).filter(c => c.boltMode === 'arm').length > 1) { conn.idBolt = 'bolt.' + conn.key; conn.idFlange = 'flange.' + conn.key; }
    // 法兰需要单栓最大拉力：先算 Fd 组
    const bl = boltChecks(conn, sec, ctx, pol, sec.sectionKey);
    const Fd = bl[0].value;
    checks.push(flangeChecks(conn, Fd, ctx));
    checks.push(...bl);
  }
  // S9 刚度（判定=withWidth；对照=excel；allow 双口径）
  const vlist = vs.slice().sort((a, b) => a.zb - b.zb).map(x => Object.assign({}, x, { EI: props[x.key].EI }));
  const devRows = input.devices.map(d => ({ z: d.stationElev, F: wDev[d.key].Fstd, tag: d.key }));
  const hostZ = (a) => a.attachElev != null ? a.attachElev : (vlist.find(x => x.key === a.parentKey) || vlist[vlist.length - 1]).zt;
  const armRows = arms.map(a => ({ z: hostZ(a), F: wSeg[a.key].q0std * a.len, tag: a.key }));
  const armRowsExcel = arms.map(a => ({ z: hostZ(a), F: wSeg[a.key].q0std_excel * a.len, tag: a.key }));
  const qJ = vlist.map(v => ({ z0: v.zb, z1: v.zt, q: wSeg[v.key].q0std, qExcel: wSeg[v.key].q0std_excel, memberKey: v.key }));
  const stJ = solveStiffness({ vs: vlist, qsegs: qJ.map(q => ({ z0: q.z0, z1: q.z1, q: q.q, memberKey: q.memberKey })), points: devRows.concat(armRows), Htop: geom.Htotal, steps: pol.mohrStepsPerSegment });
  const curveJ = profileCurves({ vs: vlist, qsegs: qJ.map(q => ({ z0: q.z0, z1: q.z1, q: q.q, memberKey: q.memberKey })), points: devRows.concat(armRows), Htop: geom.Htotal, steps: pol.mohrStepsPerSegment });
  const stC = solveStiffness({ vs: vlist, qsegs: vlist.map(v => ({ z0: v.zb, z1: v.zt, q: wSeg[v.key].q0std_excel, memberKey: v.key })), points: devRows.concat(armRowsExcel), Htop: geom.Htotal, steps: pol.mohrStepsPerSegment });
  const allowJ = (pol.deflectionAllow === 'total' ? geom.Htotal : (geom.Htotal - vlist[vlist.length - 1].h)) / ctx.allowDiv;
  const allowC = (pol.deflectionAllow === 'total' ? (geom.Htotal - vlist[vlist.length - 1].h) : geom.Htotal) / ctx.allowDiv;
  const st = stiffnessCheck(stJ, stC, allowJ, allowC, pol);
  st.curve = curveJ;
  if (pol.deflectionMethod === 'independent') { st.value = stJ.independent; st.utilization = st.value / allowJ; st.verdict = st.value <= allowJ ? 'pass' : 'fail'; st.notes = ['independent=去 θ·h 传递（复现原表 u_x 两项装配，R-21 高危项对照）']; }
  checks.push(st);
  warnings.push({ id: 'D12', field: 'stiffness', msg: 'STIFFNESS_CALIBER_WARNING' }); // 页脚文案在 adapters/report（core 不携数表字面量）
  // S10 基础（标准值→基底截面 A-13；γc=20/γsoil=25 分对象=G-10）
  const baseSec = S.bySection[vs[0].key + '@bottom'];
  const gChecks = foundationChecks(baseSec, ctx, input.ground || {}, geom, pol);
  checks.push(...gChecks.filter(c => !c.isCalc));
  const geoCalc = gChecks.find(c => c.isCalc);
  trace.push(node('S10.基础作用力', { Nk: geoCalc.value.Nk, Mk: geoCalc.value.Mk, Ph: geoCalc.value.Ph }, { formula: 'Nk=N_std+基础自重+覆土; Mk=M_std@基座底+V_std·埋深(A-13); Ph=V_std', sourceCell: '计算报告!E152:E171' }));
  // S11 自检
  const selfCheck = buildSelfCheck(input, checks, stJ, baseSec, warnings);
  return { ok: true, checks, trace, warnings, selfCheck, geo: geoCalc.value, sections: S.bySection, geom,
    stiffness: { judgment: stJ, compare: stC }, policy: pol };
}
function buildSelfCheck(input, checks, stJ, baseSec, warnings) {
  const issues = [];
  const groups = {};
  for (const c of checks) { if (!groups[c.group]) groups[c.group] = 0; groups[c.group]++; }
  const legacy = input.members.filter(m => m.kind === 'vsegment').length === 3;
  if (legacy && checks.filter(c => CHECK_IDS.includes(c.id)).length < 19) issues.push('legacy 模式校核少于 19 条');
  for (const c of checks) if (c.hasVerdict && !Number.isFinite(c.value)) issues.push(c.id + ' 数值非有限');
  const segSum = stJ.segments.reduce((a, s) => a + s.selfU + s.thetaTransfer, 0);
  if (Math.abs(segSum - stJ.perSegmentTotal) > 1e-9) issues.push('R-23：各段贡献合计与总挠度不自洽');
  if (baseSec && !(baseSec.Nstd >= 0)) issues.push('基底轴力异常');
  return { ok: issues.length === 0, issues, groupCounts: groups, note: '自检与 trace 同步（原文件自检项语义）' };
}