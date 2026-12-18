// L0 core/checks.js — 校核登记表（19 条：强度4/法兰2/螺栓6/刚度1/基础6，§1.2；fa/geo 为计算量不出判定=G-1）
// 每条输出 CheckResult：value/allow/utilization/verdict/formula/sourceCells/trace。公式仅存在于服务端（红线）。
import { node } from './trace.js';
export const CHECK_SPEC = {
  'strength.base': { group: 'strength', title: '基座强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M66/M90' },
  'strength.mainPole': { group: 'strength', title: '主杆强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M66/M102（D1 原引用 7.2 行误→corrected 告警）' },
  'strength.subPole': { group: 'strength', title: '副杆强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M66/M179' },
  'strength.arm': { group: 'strength', title: '横臂强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M69' },
  'flange.arm': { group: 'flange', title: '横臂法兰', symbol: 't需<t实', unit: 'mm', sourceCell: 'M286' },
  'flange.base': { group: 'flange', title: '基座法兰', symbol: 't需<t实', unit: 'mm', sourceCell: 'M286 系' },
  'bolt.arm.Fd': { group: 'bolt', title: '横臂螺栓拉力', symbol: 'Fd', unit: 'kN', hasVerdict: false, sourceCell: 'M579 系' },
  'bolt.arm.sigmaD': { group: 'bolt', title: '横臂螺栓拉应力', symbol: 'σd≤[fd]', unit: 'MPa', sourceCell: 'M583 系' },
  'bolt.arm.sigmaAmp': { group: 'bolt', title: '横臂螺栓幅值应力', symbol: 'σe≤σap', unit: 'MPa', sourceCell: 'M586 系' },
  'bolt.base.Fd': { group: 'bolt', title: '基座螺栓拉力', symbol: 'Fd', unit: 'kN', hasVerdict: false, sourceCell: 'M579' },
  'bolt.base.sigmaD': { group: 'bolt', title: '基座螺栓拉应力', symbol: 'σd≤[fd]', unit: 'MPa', sourceCell: 'M586' },
  'bolt.base.sigmaAmp': { group: 'bolt', title: '基座螺栓幅值应力', symbol: 'σe≤σap', unit: 'MPa', sourceCell: 'M592' },
  'stiffness.pole': { group: 'stiffness', title: '风致刚度', symbol: 'u<u_allow', unit: 'm', sourceCell: 'M329:M357（合计行 #REF!，无 Excel 基线）' },
  'foundation.pCentric': { group: 'foundation', title: '轴心基底压力', symbol: 'p≤1.2fa', unit: 'kPa', sourceCell: 'E177' },
  'foundation.pkEcc': { group: 'foundation', title: '偏心基底压力', symbol: 'pkmax/min', unit: 'kPa', hasVerdict: false, sourceCell: 'E182/E184' },
  'foundation.zeroZone': { group: 'foundation', title: '零压力区宽度', symbol: 'a≤B/6', unit: 'm', sourceCell: 'E188' },
  'foundation.recomb': { group: 'foundation', title: '应力重组', symbol: 'pkmax≤1.2fa', unit: 'kPa', sourceCell: 'E195' },
  'foundation.overturn': { group: 'foundation', title: '抗倾覆', symbol: '(B/2)/e≥1.6', unit: '-', sourceCell: 'E199' },
  'foundation.slide': { group: 'foundation', title: '抗滑动', symbol: 'N·μ/Ph≥1.2', unit: '-', sourceCell: 'E204' },
};
export const CHECK_IDS = Object.keys(CHECK_SPEC); // 19
const v = (id, value, allow, extra = {}) => {
  const spec = CHECK_SPEC[id] || {};
  const hasV = spec.hasVerdict !== false && allow != null;
  const util = (hasV && allow) ? Math.abs(value / allow) : null;
  return Object.assign({ id, group: spec.group, title: spec.title, unit: spec.unit, value, allow,
    hasVerdict: !!hasV, verdict: hasV ? (value <= allow + 1e-12 ? 'pass' : (id.startsWith('foundation.overturn') ? 'fail' : 'fail')) : 'info', utilization: util }, extra);
};
export function strengthCheck(id, F, P, ctx, notes) {
  // dump M69 实证形式：σ=N/Ag + Mx·Cy/Ix + My·Cx/Iy；τ=V·(Q/It)+T·(C/J)；σeq=√(σ²+3τ²)/1000
  const sigma = F.Ndes / P.Ag + F.Mwdes * P.Cy / P.Ix + F.Mydes * P.Cx / P.Iy;
  const tau = F.Vdes * P.Q_It + F.Tdes * P.C_J;
  const seq = Math.sqrt(sigma * sigma + 3 * tau * tau) / 1000;
  const allow = ctx.allowStress(P.material);
  const r = v(id, seq, allow, { sectionKey: F.sectionKey, substitution: 'N=' + F.Ndes + ', M=' + F.Mdes, sourceCells: [CHECK_SPEC[id] ? CHECK_SPEC[id].sourceCell : ''] });
  r.trace = node(id + '.σeq', seq, { unit: 'MPa', formula: 'σ=N/Ag+Mx·Cy/Ix+My·Cx/Iy; τ=V·Q/It+T·C/J; σeq=√(σ²+3τ²)/1000', sourceCell: 'M69', substitution: 'σ=' + sigma + 'Pa, τ=' + tau + 'Pa', children: [node('σ', sigma / 1000, { unit: 'MPa' }), node('τ', tau / 1000, { unit: 'MPa' }), node('[σ]', allow, { unit: 'MPa', formula: 'IF 链(M66)' })] });
  r.notes = notes || [];
  return r;
}
export function stiffnessCheck(stJ, stC, allowJ, allowC, policy) {
  const r = v('stiffness.pole', stJ.perSegmentTotal, allowJ, {
    segments: stJ.segments, method: policy.deflectionMethod, allowBasis: policy.deflectionAllow,
    compare: { excelCaliber: stC.perSegmentTotal, independent: stJ.independent, mainPlusBase: allowC, independentExcess: stJ.transferTotal }
  });
  if (r.value > r.allow) r.utilization = r.value / r.allow;
  if (r.utilization == null && allowJ) r.utilization = r.value / allowJ;
  r.trace = node('stiffness.pole.挠度', r.value, { unit: 'm', formula: 'u=Σ[∫M(z)(z1−z)/EI dz + θ_i·(Htop−z1_i)]（Mohr 单位荷载积分，天然含 ①本段变形 ②θ·h 传递 ③上段荷载附加弯矩）', sourceCell: 'M329:M342（合计 #REF!，无基线→excelParity 只复刻公式形式）',
    warn: '对照口径：excel q0 不乘 De 放大 1/De 倍（1.3~3.9×，偏保守）；independent=ΣselfU，其差=Σθ·h；allow 两口径并列',
    children: stJ.segments.map(s => node(s.memberKey, { EI: s.EI, mTop: s.mTop, thetaOwn: s.thetaOwn, thetaTransfer: s.thetaTransfer, selfU: s.selfU, cumulativeU: s.cumulativeU }, { unit: '—', formula: '段内 Simpson（被积三次多项式→机器精度）' })) });
  return r;
}
export function flangeChecks(conn, boltTensionMax, ctx) {
  const f = conn.flange; const fb = ctx.flange.fb;
  const beta = (f.betaDeg != null ? f.betaDeg : ctx.flange.betaArmDeg) * Math.PI / 180;
  const eta = f.eta != null ? f.eta : ctx.flange.etaArm;
  const Lx = f.L / 1000 * Math.sin(beta / 2), Ly = (f.L - f.l) / 1000 / 2;
  const q = boltTensionMax / (Lx * Ly) / 1000; // N/mm 量纲
  const Mox = eta * q * Lx * Lx * 1000;
  const tNeed = Math.sqrt(5 * Mox / (fb * 1000)) * 1000; // mm
  return v(conn.idFlange, tNeed, f.tRealMm, { substitution: 'Lx=' + Lx + ', Ly=' + Ly + ', q=' + q, trace: node(conn.idFlange + '.t需', tNeed, { unit: 'mm', formula: 'Lx=L·sin(β/2); Ly=(L−l)/2; q=Nbtmax/(Lx·Ly)/1000; Mox=η·q·Lx²·1000; t需=√(5Mox/(fb·1000))', sourceCell: conn.sourceCell || 'M286', children: [node('η', eta), node('fb', fb, { unit: 'MPa' })] }) });
}
export function boltChecks(conn, F, ctx, policy, sectionTag) {
  const b = conn.bolts; const As = ctx.boltAs(b.diaMm);
  let denom, n = b.n || 6;
  if (conn.boltMode === 'arm') denom = 3 * Math.pow(b.X[0], 2) + 3 * Math.pow(b.X[4] != null ? b.X[4] : b.X[1], 2);
  else { const w = [1, 2, 2, 2, 2, 2, 2]; denom = b.X.reduce((a, x, i) => a + (w[i] || 2) * x * x, 0); }
  const signTerm = (conn.boltMode === 'arm') ? 0 : F.Ndes / n;
  const Fd = (F.Mdes * (b.X[0] / denom)) - (conn.subtractN === false ? 0 : signTerm);
  const FL = 1.3 * Fd;
  const fd = conn.boltMode === 'arm' ? ctx.bolts.fdArm : ctx.bolts.fdBase;
  const sigmaD = (policy.boltDouble13 === 'single' ? FL : 1.3 * FL) * 1000 / As;
  const sigmaD_single = FL * 1000 / As;
  const m = ctx.misc.sigmaAp; const sigmaAp = (m.epsilon * m.kt * m.ku * m.sigma1t) / m.divisor;
  const sigmaE = 0.5 * FL * 1000 / As * ctx.misc.flangeCLratio;
  const trF = node(conn.idBolt + '.Fd', Fd, { unit: 'kN', formula: conn.boltMode === 'arm' ? 'Fd=M·X1/(3X1²+3X5²)' : 'Fd=M·X1/Σ(Xi²)−N/n（A-13 权重 [1,2,2,2,2,2,2]）', sourceCell: 'M579' });
  return [
    Object.assign(v(conn.idBolt + '.Fd', Fd, null, { trace: trF }), { notes: [sectionTag] }),
    v(conn.idBolt + '.sigmaD', sigmaD, fd, { compare: { single13: sigmaD_single }, warn: 'D5 双重 1.3：主判定 ' + (policy.boltDouble13 === 'both' ? '取 1.3·FL（并列单重对照）' : '取 FL'), substitution: 'As=' + As + 'mm², FL=1.3·Fd', trace: node(conn.idBolt + '.σd', sigmaD, { unit: 'MPa', formula: 'σd=1.3·FL·1000/As ≤[fd]', sourceCell: 'M586/M589' }) }),
    v(conn.idBolt + '.sigmaAmp', sigmaE, sigmaAp, { substitution: '0.5·FL·1000/As·CL/(CL+CV)（CL/(CL+CV)=' + ctx.misc.flangeCLratio + '）', trace: node(conn.idBolt + '.σe', sigmaE, { unit: 'MPa', formula: 'σe=0.5·FL·1000/As·CL/(CL+CV) ≤ σap=ε·kt·ku·σ−1t/3·2', sourceCell: 'M592' }) })
  ];
}
export function foundationChecks(baseForce, ctx, ground, geom, policy) {
  const fd = ctx.foundation;
  const B = ground.B, L = ground.L, d = ground.depth;
  const A = B * L, W = B * B * L / 6;
  const fa = ground.fak + (ground.etaB || 0) * (ground.gammaBelow != null ? ground.gammaBelow : 8) * (B - 3) + (ground.etaD || 0) * (ground.gammaAbove != null ? ground.gammaAbove : 16) * (d - 0.5);
  const Gf = fd.gammaConcrete * B * L * (ground.baseHeightM != null ? ground.baseHeightM : d);
  const Gs = fd.gammaSoilOver * A * Math.max(0, d - (ground.baseHeightM != null ? ground.baseHeightM : d));
  const Nk = baseForce.Nstd + (ground.overburdenKN != null ? ground.overburdenKN : Gs) + Gf;
  const Mk = baseForce.Mstd + baseForce.Vstd * d;
  const Ph = baseForce.Vstd;
  const p = Nk / A;
  const pkmin = p - Mk / W, pkmax = p + Mk / W;
  const a = pkmin < 0 ? Math.abs(pkmin) / (Math.abs(pkmin) + pkmax) * B : 0;
  const e = Nk > 0 ? Mk / Nk : Infinity;
  const out = [];
  out.push(v('foundation.pCentric', p, fa * 1.2, { substitution: 'Nk=' + Nk + ', A=' + A + ', fa=' + fa, trace: node('p', p, { unit: 'kPa', formula: 'p=(Fk+Gk)/A ≤1.2fa；fa=fak+ηb·γ(b−3)+ηd·γm(d−0.5)', sourceCell: 'E177/E144' }) }));
  out.push(v('foundation.pkEcc', pkmax, fa * 1.2, { hasVerdict: false, compare: { pkmin }, trace: node('pkmax/min', [pkmax, pkmin], { unit: 'kPa', formula: 'pk=（Nk±Mk/W），W=B²L/6（G-10 口径照录）', sourceCell: 'E182/E184' }) }));
  out.push(v('foundation.zeroZone', a, B / 6, { trace: node('a', a, { unit: 'm', formula: 'a=|pkmin|/(|pkmin|+pkmax)·B ≤ B/6；pkmin≥0 时 a=0 自动满足', sourceCell: 'E188' }) }));
  let recomb = v('foundation.recomb', e < B / 2 ? 2 * Nk / (3 * L * (B / 2 - e)) : Infinity, fa * 1.2, { trace: node('pkmax重组', null, { unit: 'kPa', formula: 'pkmax=2Nk/(3L(B/2−e)) ≤1.2fa', sourceCell: 'E195' }) });
  if (!(e < B / 2)) { recomb.verdict = 'fail'; recomb.notes = ['偏心超出核心区（e≥B/2），基底局部脱空不受控']; }
  out.push(recomb);
  const ov = e > 0 ? (B / 2) / e : Infinity;
  out.push({ id: 'foundation.overturn', group: 'foundation', title: '抗倾覆', unit: '-', value: ov, allow: fd.overturnRatio, hasVerdict: true, verdict: ov >= fd.overturnRatio ? 'pass' : 'fail', utilization: fd.overturnRatio / ov, trace: node('(B/2)/e', ov, { formula: '(B/2)/e ≥ 1.6', sourceCell: 'E199' }) });
  const sl = Ph > 0 ? Nk * fd.muFriction / Ph : Infinity;
  out.push({ id: 'foundation.slide', group: 'foundation', title: '抗滑动', unit: '-', value: sl, allow: fd.slideRatio, hasVerdict: true, verdict: sl >= fd.slideRatio ? 'pass' : 'fail', utilization: fd.slideRatio / sl, trace: node('Nk·μ/Ph', sl, { unit: '-', formula: 'Nk·μ/Ph ≥ 1.2（μ=0.25）', sourceCell: 'E204' }) });
  out.push({ id: 'foundation.geo', group: 'foundation', title: '基底几何量', value: { A, W, fa, Nk, Mk, Ph, e }, hasVerdict: false, isCalc: true });
  return out;
}