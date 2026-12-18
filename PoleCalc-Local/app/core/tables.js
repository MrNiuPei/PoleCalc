// L0 core/tables.js — 数表解析（红线4：数表一律由入参 snapshot 注入，本文件不得出现任何数表字面量）
export function resolveCodeTables(snapshot, roughness) {
  const d = snapshot && snapshot.tables ? snapshot : (snapshot && snapshot.data) || {};
  const T = d.tables, C = d.constants;
  const need = (k) => { const t = T[k]; if (!t) throw tableErr(k); return t; };
  const colIdx = { A: 1, B: 2, C: 3, D: 4 };
  // 双口径并存（原表如此，不可合并）：设备行用 lookupUp（XLOOKUP 最近档），构件段用 lookupDown（VLOOKUP TRUE 下取）
  const lookupUp = (t, h) => {
    const rows = t.rows, i = colIdx[roughness];
    if (!rows) throw tableErr('rows');
    if (h <= rows[0][0]) return rows[0][i];
    for (const r of rows) { if (r[0] >= h) return r[i]; }
    return 0; // XLOOKUP if_not_found=0（超出数表上界）
  };
  const lookupDown = (t, h) => {
    const rows = t.rows, i = colIdx[roughness];
    let v = rows[0][i];
    for (const r of rows) { if (r[0] <= h) v = r[i]; else break; }
    return v;
  };
  const phi1 = (zh) => {
    const rows = need('PHI1').rows;
    if (zh <= rows[0][0]) return rows[0][1];
    for (const r of rows) { if (r[0] >= zh) return r[1]; }
    return 0;
  };
  return {
    consts: C, roughness,
    muZ: (h) => lookupUp(need('MUZ'), h), muZSegment: (h) => lookupDown(need('MUZ'), h),
    betaGz: (h) => lookupUp(need('BETAGZ'), h),
    muS: (shape) => { const m = need('MUS').map; if (!(shape in m)) throw tableErr('MUS:' + shape); return m[shape]; },
    muSConflict: need('MUS').conflict || null,
    ka1: (basis) => { const r = need('KA1').rows[basis]; if (!r) throw tableErr('KA1:' + basis); return { k: r.k[roughness], a1: r.a1[roughness] }; },
    phi1,
    I10: need('I10').map[roughness],
    kw: need('KW').map[roughness],
    boltAs: (d) => { const m = need('BOLT_AS').map; if (!(d in m)) throw tableErr('BOLT_AS:' + d); return m[d]; },
    allowStress: (mat) => { const m = need('ALLOW_STRESS').map; if (!(mat in m) || m[mat] === 0) throw tableErr('ALLOW_STRESS:' + mat + '（G-9 未覆盖材质拒绝静默得 0）'); return m[mat]; },
    density: (mat) => { const t = need('DENSITY'); return mat in t.map ? t.map[mat] : t.default; },
    youngs: (mat) => { const t = need('E_MODULUS').map; return /铝/.test(mat) ? t.aluminum : t.steel; },
    kTable: (shape) => { const r = need('K_TABLE').rows[shape]; if (!r) throw tableErr('K_TABLE:' + shape); return r; },
    weightKA: (shape, seg) => { const t = need('KA_WEIGHT'); if (seg && seg.weightKAOverride != null) return seg.weightKAOverride; return shape in t.map ? t.map[shape] : t.default; },
    allowDiv: need('ALLOW_DIV').value,
    foundation: need('FOUNDATION').defaults,
    bolts: need('BOLTS_STRESS').map,
    flange: need('FLANGE').map,
    misc: need('MISC').map
  };
}
function tableErr(k) { const e = new Error('数表缺项: ' + k); e.code = 'E_DOMAIN'; throw e; }