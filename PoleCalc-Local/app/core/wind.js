// L0 core/wind.js — S3 设备风压（lookupUp 口径）与 S4 构件风振链（GB50009 式 8.1.1-2/8.4.3/8.4.4-1/8.4.4-2/8.4.5/8.4.6-1/8.4.6-2；dump R286-R305 实证）
import { node } from './trace.js';
export function deviceWind(dev, env, ctx, policy) {
  const muZ = ctx.muZ(dev.stationElev), betaGz = ctx.betaGz(dev.stationElev);
  const muS = dev.muS != null ? dev.muS : ctx.muS(dev.shape || '不规则截面');
  const wk0 = env.w0 * muZ * betaGz * muS;
  const wk = wk0 * env.gammaQ;
  const tr = node(dev.key + '.设施风压', wk0, {
    unit: 'kN/m2', formula: 'wk0=w0·μz·βgz·μs（XLOOKUP 上取档，h≤5 取 5m 档）', sourceCell: '灯杆受力计算!K280',
    children: [
      node('μz', muZ, { formula: 'μz=查表(粗度档, 上取)', sourceCell: 'S280' }),
      node('βgz', betaGz, { formula: 'βgz=查表(粗度档, 上取)', sourceCell: 'T280' }),
      node('μs', muS, { formula: dev.muS != null ? '手填' : 'VLOOKUP(形状,J249:M255,3)', sourceCell: 'U280' }),
      node('wk', wk, { unit: 'kN/m2', formula: 'wk=wk0·γQ', sourceCell: 'L280' }),
      node('F标准', wk0 * dev.area, { unit: 'kN', formula: 'F=wk0·A', sourceCell: 'N280区' }),
      node('F设计', wk * dev.area, { unit: 'kN', formula: 'F=wk·A' })
    ]
  });
  return { Fstd: wk0 * dev.area, Fdes: wk * dev.area, wk0, wk, muZ, betaGz, muS, trace: tr };
}
export function segmentWind(seg, geom, env, ctx, policy) {
  // geom: {Hb:基座高, Hm:主杆高, Htotal, zRefHeight(seg)}；dump 实证（R288 三段 T1 各用本段 H；R293 φ1 的 z/H 见 zHBasis）
  const C = ctx.consts;
  const Hseg = seg.h;
  const H1 = policy.t1Basis === 'total' ? geom.Htotal : Hseg;
  const T1 = C.T1_COEF * H1;
  const x1 = Math.max(30 / T1 / Math.sqrt(ctx.kw * env.w0), 5);
  const R = Math.sqrt(C.PI * x1 * x1 / 6 / C.ZETA1 / Math.pow(1 + x1 * x1, 4 / 3));
  const rhoZ = 10 * Math.sqrt(Hseg + 60 * Math.pow(C.EULER, -Hseg / 60) - 60) / Hseg;
  const Bw = seg.De;
  const Bx = Bw > 2 * Hseg ? 2 * Hseg : Bw;
  const rhoX = 10 * Math.sqrt(Bx + 50 * Math.pow(C.EULER, -Bx / 50) - 50) / Bx;
  let zh;
  if (policy.zHBasis === 'dump' && geom.legacy) zh = seg.role === 'base' ? (geom.Hb / 2) / (geom.Hb + geom.Hm) : (geom.Hm / 2 + geom.Hb) / (geom.Hb + geom.Hm);
  else zh = ((seg.zb + seg.zt) / 2) / geom.Htotal;
  const phi1 = ctx.phi1(Math.min(1, Math.max(0, zh)));
  const zRef = policy.zHBasis === 'dump' && geom.legacy ? (seg.role === 'base' ? geom.Hb : geom.Hb + geom.Hm) : seg.zt;
  const muZ = ctx.muZSegment(zRef);
  const ka = ctx.ka1(env.kaBasis || '高耸结构');
  const Bz = ka.k * Math.pow(Hseg, ka.a1) * rhoZ * rhoX * phi1 / muZ;
  const betaZ = 1 + 2 * C.G_PEAK * ctx.I10 * Bz * Math.sqrt(1 + R * R);
  const muS = seg.muS != null ? seg.muS : ctx.muS(seg.shape);
  const wk0 = env.w0 * betaZ * muS * muZ;
  const wk = wk0 * env.gammaQ;
  // 线荷载两口径（v2.2 判定=withWidth；excel 口径降为对照）：wk0 为 kN/m2
  const q0std_withWidth = wk0 * seg.De, q0std_excel = wk0;
  const warn = wk0 && ctx.muSConflict && seg.shape === '十六边形' && policy.muS16 === 'table'
    ? 'D11 十六边形 μs 表值 0.8 与 M303 IF 分支 0.9 并存，判定按表值' : null;
  const tr = node(seg.key + '.构件风振链', wk0, {
    unit: 'kN/m2', formula: 'T1=0.013H; x1=max(30/(T1√(kw·w0)),5); R=√(πx1²/(6ζ1(1+x1²)^(4/3))); ρz=10√(H+60·e^(−H/60)−60)/H; ρx 按 B>2H 截断; Bz=k·H^a1·ρz·ρx·φ1/μz; βz=1+2gI10Bz√(1+R²); wk0=w0·βz·μs·μz（VLOOKUP 下取）',
    sourceCell: '灯杆受力计算!M288:M304', warn,
    children: [
      node('T1', T1, { unit: 's', formula: 'T1=0.013·H(' + (policy.t1Basis === 'total' ? '总高,对照口径' : '本段') + ')', sourceCell: 'M288', warn: policy.t1Basis === 'segment' ? 'Q-C：原表分段取本段 H，多段离散性待裁' : null }),
      node('x1', x1, { sourceCell: 'M297' }), node('R', R, { sourceCell: 'M298', formula: 'R=√(PI·x1²/(6ζ1(1+x1²)^(4/3)))  [PI/ζ1 由注入常量]' }),
      node('ρz', rhoZ, { sourceCell: 'M299' }), node('ρx', rhoX, { sourceCell: 'M300' }),
      node('z/H', zh, { sourceCell: 'T293/U293' }), node('φ1', phi1, { sourceCell: 'M293' }),
      node('μz', muZ, { sourceCell: 'M294', formula: 'μz=查表(下取档)' }),
      node('k/a1', [ka.k, ka.a1], { sourceCell: 'M291/M292' }), node('Bz', Bz, { sourceCell: 'M301' }),
      node('βz', betaZ, { sourceCell: 'M302', formula: 'βz=1+2·g·I10·Bz·√(1+R²)  [g 注入]' }),
      node('μs', muS, { sourceCell: 'M303' }), node('wk0', wk0, { sourceCell: 'M304' }), node('wk', wk, { sourceCell: 'M305' }),
      node('q0线(withWidth)', q0std_withWidth, { unit: 'kN/m', formula: 'q0=wk0·De（v2.2 判定口径）', warn: '对照口径 excel: q0=wk0 直接当线荷载，放大约 1/De 倍' }),
      node('q0线(excel)', q0std_excel, { unit: 'kN/m²→当kN/m', formula: 'wk_as_lineLoad（仅对照，不作判定）' })
    ]
  });
  return { wk0, wk, q0std: q0std_withWidth, q0std_excel, betaZ, muZ, muS, trace: tr };
}