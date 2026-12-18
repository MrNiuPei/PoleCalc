// L0 core/stiffness.js — S9 刚度主算法（ADR-005 v2.2 + §X-F 算法契约；防 R-21 漏 θ·h / R-22 分段EI错配 / R-23 分段不可见）
// Mohr 单位荷载积分：u_top = Σ_i ∫_{段i} M(z)·(Htop−z)/EI_i dz。m(z)=Htop−z 线性拆分使每段严格分解为：
//   selfU_i(本段自身变形=∫M·(z1−z)/EI) + theta_i·(Htop−z1_i)(θ·h 刚体传递)，③上段荷载在本段的附加弯矩已含于 M(z)。
// 段内被积函数为三次多项式（q 常量+点力线性 M，m 线性），Simpson 偶数步精确到机器精度 → 退化不变量 ≤1e-9 可满足。
export function momentAt(z, qsegs, points) {
  let M = 0;
  for (const p of points) if (p.z > z) M += p.F * (p.z - z);
  for (const s of qsegs) {
    const a = Math.max(s.z0, z), b = s.z1; if (b <= a) continue;
    M += s.q * (b - a) * ((a + b) / 2 - z);
  }
  return M;
}
function simpson(f, z0, z1, n) {
  if (n % 2) n += 1;
  const h = (z1 - z0) / n; let s = f(z0) + f(z1);
  for (let i = 1; i < n; i++) s += f(z0 + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}
export function solveStiffness({ vs, qsegs, points, Htop, steps = 24 }) {
  let cumSelf = 0, cumTransfer = 0;
  const segments = [];
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i], seg = qsegs[i];
    const EI = v.EI;
    const Mz = (z) => momentAt(z, qsegs, points);
    const selfU = simpson((z) => Mz(z) * (v.zt - z) / EI, v.zb, v.zt, steps * 2);
    const thetaOwn = simpson((z) => Mz(z) / EI, v.zb, v.zt, steps * 2);
    const hAbove = Htop - v.zt;
    const thetaTransfer = thetaOwn * hAbove;
    cumSelf += selfU; cumTransfer += thetaTransfer;
    segments.push({
      memberKey: v.key, EI, z0: v.zb, z1: v.zt, mTop: Mz(v.zt), mBottom: Mz(v.zb),
      thetaOwn, thetaTransfer, selfU, cumulativeU: cumSelf + cumTransfer, hAbove
    });
  }
  const perSegmentTotal = cumSelf + cumTransfer;
  const independent = cumSelf; // 去传递=原表 u_x 两项装配的语义等价
  return { segments, perSegmentTotal, independent, transferTotal: cumTransfer, selfTotal: cumSelf };
}
// —— 属性测试用的独立小函数（闭式解析解，作退化不变量基准） ——
export function profileCurves({ vs, qsegs, points, Htop, steps = 24 }) {
  // 沿高度采样：u(z)=∫_0^z? 用顶位移定义 u_free(z)=∫M(ζ)·(z−ζ)⁺/EI dζ（ζ≤z），即 z 处相对固端的自由挠度
  const EIof = (z) => { for (const v of vs) { if (z >= v.zb - 1e-12 && z <= v.zt + 1e-12) return v.EI; } return vs[vs.length - 1].EI; };
  const qof = (z) => { for (const q of qsegs) { if (z >= q.z0 - 1e-12 && z <= q.z1 + 1e-12) return q.q; } return 0; };
  const uAt = (z) => { let acc = 0; for (let i = 0; i < vs.length; i++) { const v = vs[i]; const a = v.zb, b = Math.min(v.zt, z); if (b <= a) continue; const h = (b - a) / (steps * 2); let s = 0; for (let k = 0; k <= steps * 2; k++) { const zz = a + k * h; const wgt = (k === 0 || k === steps * 2) ? 1 : (k % 2 ? 4 : 2); s += wgt * momentAt(zz, qsegs, points) * Math.max(0, z - zz) / v.EI; } acc += s * h / 3; } return acc; }; // 积分用本段 EI，边界不串段
  const zts = new Set([0]); for (const v of vs) { zts.add(v.zb); zts.add(v.zt); zts.add((v.zb + v.zt) / 2); }
  const zs = Array.from(zts).sort((a, b) => a - b);
  return { zs: zs, u: zs.map(uAt), q: zs.map(qof), qExcel: zs.map((z) => { const seg = vs.find(v => z >= v.zb - 1e-12 && z <= v.zt + 1e-12); return seg ? (qsegs[vs.indexOf(seg)] || {}).qExcel != null ? qsegs[vs.indexOf(seg)].qExcel : null : null; }) };
}
export function analyticUniform({ w = 0, M0 = 0, H, E, I }) {
  return w * Math.pow(H, 4) / (8 * E * I) + M0 * Math.pow(H, 2) / (2 * E * I);
}
export function analyticUniformTheta({ w = 0, M0 = 0, H, E, I }) {
  return w * Math.pow(H, 3) / (6 * E * I) + M0 * H / (E * I);
}
export function mohrSingle({ w = 0, M0 = 0, H, EI, steps = 24 }) {
  const f = (z) => (w * Math.pow(H - z, 2) / 2 + M0 * (H - z)) * (H - z) / EI;
  return simpson(f, 0, H, steps);
}