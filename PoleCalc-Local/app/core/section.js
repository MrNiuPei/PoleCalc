// L0 core/section.js — S2 截面特性/迎风面积/自重（照抄设计方案 §2.3 S2 与 dump 部件表 M52/M55/M58:M63 的 IF 链形式）
import { node } from './trace.js';
export function sectionProps(m, ctx) {
  const K = ctx.kTable(m.shape);
  const p = { shape: m.shape, material: m.material };
  if (m.kind === 'vsegment') { p.H = m.h; p.De = (m.dBottom + m.dTop) / 2; }
  else { p.H = m.len; p.De = (m.dBottom + m.dTop) / 2; }
  p.D = m.dBottom; p.t = m.t;
  p.Ag = K.kA * m.dBottom * m.t;
  p.Ix = K.kI * Math.pow(m.dBottom, 3) * m.t; p.Iy = p.Ix;
  let cx = K.kC * (m.dBottom + m.t), cy = cx;
  if (m.angleApply) {
    const a = (m.angleDeg != null ? m.angleDeg : K.angle) * Math.PI / 180;
    cx = cx * Math.cos(a);
    cy = cy * Math.sin(Math.PI / 2 - a);
  }
  p.Cx = cx; p.Cy = cy;
  p.Q_It = K.kQ / (m.dBottom * m.t);
  p.C_J = K.kJ * (m.dBottom + m.t) / (Math.pow(m.dBottom, 3) * m.t);
  p.area = p.H * p.De; // 迎风面积 A=H·De（构件段）
  const rho = ctx.density(m.material);
  const kAw = ctx.weightKA(m.shape, m);
  // 自重：((kAw·(De²−(De−2t)²)/4)·L·ρ)·10 + 手填附加（+法兰 A·t·ρ 计入附加，见 addWeightKN）
  p.weight = ((kAw * (Math.pow(p.De, 2) - Math.pow(p.De - 2 * m.t, 2) / 1) / 4) * p.H * rho) * ctx.consts.G_GRAVITY + (m.addWeightKN || 0);
  p.trace = node(m.key + '.截面特性', { De: p.De, Ag: p.Ag, Ix: p.Ix }, {
    unit: 'm,m2,m4',
    formula: 'De=(D+d)/2; Ag=kA·D·t; Ix=kI·D^3·t; Cx=kC·(D+t)'+(m.angleApply?'·cos(θ)':'')+'; A=H·De; w=(kAw(De²−(De−2t)²)/4)·H·ρ·g',
    sourceCell: '部件表!M52,M54,M55,M58:M63',
    children: [
      node('De', p.De, { unit: 'm', formula: 'De=(D+d)/2', substitution: 'D=' + p.D + ', d=' + m.dTop }),
      node('Ix', p.Ix, { unit: 'm4', formula: 'Ix=kI·D^3·t', substitution: 'kI=' + K.kI }),
      node('ρ', rho, { unit: 'g/cm3', formula: 'IF链(M48)', sourceCell: 'Q48' }),
      node('kAw', kAw, { unit: '-', formula: '自重专用第二套系数(G-5 分段分支)', sourceCell: 'M47/M83/M241' }),
      node('w自重', p.weight, { unit: 'kN', formula: '((kAw(De²-(De-2t)²)/4)·H·ρ)·g+附加', sourceCell: 'M55' })
    ]
  });
  return p;
}