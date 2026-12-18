// L0 core/forces.js — S5 控制截面内力（Tier0 树状静力叠加；力臂语义化=挂点标高−截面标高；求和按 sourceRowOrder 原行序，R-14）
// 控制截面：每立杆段底端 + 每臂根部。荷载分解：风=水平+X（标准/设计双值，设计=标准×γQ），恒载（设备自重）走 γG。
import { node } from './trace.js';
export function buildTopology(input) {
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => a.zb - b.zb);
  const arms = input.members.filter(m => m.kind === 'arm');
  if (!vs.length) { const e = new Error('无立杆段'); e.code = 'E_VALIDATION'; throw e; }
  const legacy = vs.length === 3 && arms.length <= 1;
  const geom = { Htotal: vs[vs.length - 1].zt, Hb: vs[0].h, Hm: vs.length > 1 ? vs[1].h : 0, legacy, topKey: vs[vs.length - 1].key };
  return { vs, arms, geom };
}
export function sectionForces(input, topo, wSeg, wDev, env, policy) {
  const { vs, arms, geom } = topo;
  const amp = policy.armAmplification; // D6 [臂根弯, 臂→杆扭, 臂→杆弯, 备用]，可编辑并计入 policyHash
  const byKey = {}; for (const v of vs) byKey[v.key] = v;
  const attachOf = a => a.attachElev != null ? a.attachElev : (byKey[a.parentKey] || vs[vs.length - 1]).zt;
  const devRows = input.devices.map(d => {
    const w = wDev[d.key]; if (!w) return null;
    const arm = arms.find(a => a.key === d.hostMemberKey) || null;
    const az = ((arm ? arm.azimuthDeg : (d.azimuthDeg || 0)) || 0) * Math.PI / 180;
    const off = d.offsetM || 0;
    return { d, arm, z: d.stationElev, ox: off * Math.cos(az), oy: off * Math.sin(az), dist: off, Fstd: w.Fstd, Fdes: w.Fdes, G: d.weightKN || 0 };
  }).filter(Boolean).sort((a, b) => a.d.sourceRowOrder - b.d.sourceRowOrder);
  const sections = [];
  for (const v of vs.slice().sort((a, b) => a.sourceRowOrder - b.sourceRowOrder)) sections.push({ key: v.key + '@bottom', memberKey: v.key, z: v.zb, role: 'vsegment', seg: v });
  for (const a of arms.slice().sort((x, y) => (x.sourceRowOrder || 0) - (y.sourceRowOrder || 0))) sections.push({ key: a.key + '@root', memberKey: a.key, z: attachOf(a), role: 'arm', arm: a });
  const out = {}, tr = [];
  for (const s of sections) {
    let Mw = 0, V = 0, T = 0, My = 0, N = 0; // 标准值累加（风部分=水平力矩/剪力/扭矩；重力部分=My/N）
    // 1) 立杆段分布风（截断至截面高度以上），按 sourceRowOrder 序累加
    for (const v of vs.slice().sort((a, b) => a.sourceRowOrder - b.sourceRowOrder)) {
      const w = wSeg[v.key]; if (!w) continue;
      const z0 = Math.max(v.zb, s.z), z1 = v.zt;
      if (z1 <= z0) continue;
      const L = z1 - z0;
      Mw += w.q0std * L * ((z0 + z1) / 2 - s.z);
      V += w.q0std * L;
      if (s.role === 'vsegment') N += v.weight * (L / v.h);
    }
    // 2) 臂：自重轴压 + 臂风合力（作用于挂点标高、按方位角分解）
    for (const a of arms) {
      const za = attachOf(a);
      if (za <= s.z + 1e-12 && s.memberKey !== a.key) continue;
      const w = wSeg[a.key]; if (!w) continue;
      const F = w.q0std * a.len; // 臂分布风合力标准值
      if (s.role === 'vsegment') {
        Mw += F * Math.max(0, za - s.z) * amp[2];
        V += F * amp[2];
        const ec = (a.len / 2) * Math.sin((a.azimuthDeg || 0) * Math.PI / 180);
        T += Math.abs(F * ec) * amp[1];
        N += a.weight || 0;
      } else if (s.memberKey === a.key) {
        Mw += F * (a.len / 2) * amp[0]; // 臂根自身弯（顺风分量简化取全长/2 力臂，保守）
        V += F;
      }
    }
    // 3) 设备点力（最不利方位占位 A-9：oy 用 sin(az) 实际方位；Q-E 待裁）
    for (const dv of devRows) {
      if (dv.z <= s.z - 1e-12 && s.role === 'vsegment') continue;
      const onArm = !!dv.arm;
      const fa = onArm ? (s.memberKey === dv.d.hostMemberKey ? amp[0] : amp[2]) : 1;
      if (s.role === 'vsegment') {
        Mw += dv.Fstd * (dv.z - s.z) * fa;
        V += dv.Fstd * fa;
        T += Math.abs(dv.Fstd * dv.oy) * (onArm ? amp[1] : 1);
        My += dv.G * dv.ox;
        N += dv.G;
      } else if (s.memberKey === dv.d.hostMemberKey) {
        Mw += dv.Fstd * dv.dist * amp[0]; // 臂根弯=端部点力×沿臂距离（最不利垂向，A-9 占位）
        V += dv.Fstd * amp[0];
        N += dv.G;
        My += dv.G * dv.dist;
      }
    }
    const MwDes = Mw * env.gammaQ, VDes = V * env.gammaQ, TDes = T * env.gammaQ;
    const MyDes = My * env.gammaG, NDes = N * env.gammaG;
    out[s.key] = {
      sectionKey: s.key, memberKey: s.memberKey, z: s.z, role: s.role,
      Mwstd: Mw, Mwdes: MwDes, Mystd: My, Mydes: MyDes, Mdes: Math.hypot(MwDes, MyDes), Mstd: Math.hypot(Mw, My),
      Tstd: T, Tdes: TDes, Nstd: N, Ndes: NDes, Vstd: V, Vdes: VDes
    };
    tr.push(node(s.key + '.截面内力', { Mdes: Math.hypot(MwDes, MyDes), Tdes: TDes, Ndes: NDes, Vdes: VDes }, {
      unit: 'kN·m', formula: 'Mw=ΣF·(z−zs)+∫q(z)(z−zs)dz（横臂放大×amp[2]/臂根×amp[0]）; My=ΣG·ox; T=ΣF·|oy|×amp[1]; M=√(Mw²+My²)（A-9 方位最不利占位，Q-E 待裁）', sourceCell: '灯杆受力计算!M310,M317,M334,M346,M356',
      children: [node('Mwstd', Mw, { unit: 'kN·m' }), node('Tstd', T, { unit: 'kN·m' }), node('Nstd', N, { unit: 'kN' })]
    }));
  }
  return { bySection: out, trace: tr };
}