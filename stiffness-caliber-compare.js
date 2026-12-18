// 刚度三口径对照：读原表读数 -> 按声明模型重算 -> 生成 caliber-table.md（表格由脚本产出，避免手抄错数）。只读资料。
const fs = require('fs');
function parse(file) {
  const out = { sheets: {} }; let cur = null;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const sm = line.match(/^---- SHEET \[(.+?)\]/);
    if (sm) { cur = sm[1]; out.sheets[cur] = { rows: [], cells: {} }; continue; }
    if (!cur || !/^R\d+ /.test(line)) continue;
    const r = Number(line.match(/^R(\d+)/)[1]); const cells = {};
    for (const part of line.slice(line.indexOf('|') + 2).split(' ; ')) {
      const cm = part.match(/^([A-Z]{1,2})(\d+)(?:\{(?:=)?([^{}]*?)(?:=>\s*([^{}]*))?\}|=(.*))$/);
      if (!cm) continue;
      const v = (cm[4] !== undefined && cm[4] !== '') ? cm[4].trim() : (cm[5] || '').trim();
      cells[cm[1] + cm[2]] = v; out.sheets[cur].cells[cm[1] + cm[2]] = v;
    }
    out.sheets[cur].rows.push({ r, cells });
  }
  return out;
}
const N = v => { if (v === undefined || v === null) return null; const t = Number(String(v).replace(/,/g, '')); return Number.isFinite(t) ? t : null; };
function blocks(sheet) {
  const res = {}; let role = null;
  for (const row of sheet.rows) {
    const head = (row.cells['I' + row.r] || row.cells['J' + row.r] || '');
    const bm = head.match(/^[一二三四五六]、\s*(.{0,6})/);
    if (bm) { role = bm[1].replace(/受力|计算|尺寸|信息/g, ''); res[role] = res[role] || {}; continue; }
    if (!role) continue;
    const j = row.cells['J' + row.r] || row.cells['K' + row.r] || '', c = row.cells['M' + row.r];
    if ((j === '高度' || j === '长度') && res[role].H === undefined) res[role].H = N(c);
    if (j === '等效直径' && res[role].De === undefined) res[role].De = N(c);
    if (j === '迎风面积' && res[role].A === undefined) res[role].A = N(c);
    if (j.indexOf('Ix') === 0 && res[role].Ix === undefined) res[role].Ix = N(c);
  }
  return res;
}
function labelRow(sheet, label, cols) {
  for (const row of sheet.rows) if ((row.cells['J' + row.r] || '') === label) {
    const o = {}; for (const c of cols) o[c] = N(row.cells[c + row.r]); return o;
  }
  return null;
}
function colRows(sheet, headerLabel, keyCol, valCols) {
  const rows = sheet.rows, out = [];
  for (let i = 0; i < rows.length; i++) {
    if ((rows[i].cells['J' + rows[i].r] || '') !== headerLabel) continue;
    for (let k = i + 1; k < rows.length; k++) {
      const rn = rows[k].r, c = rows[k].cells, name = c[keyCol + rn];
      if (!name) break;
      const rec = { name };
      for (const v of valCols) rec[v] = N(c[v + rn]);
      out.push(rec);
    }
    if (out.length) break;
  }
  return out;
}
function integrate(segs, loads, H, mode, widthMode, altEI) {
  const n = 40000, dz = H / n;
  const Mz = z => {
    let M = 0;
    for (const L of loads) if (L.z > z) M += L.F * (L.z - z);
    for (const s of segs) {
      if (z >= s.b) continue;
      const w = widthMode === 'phys' ? s.w0 * s.De : s.w0;
      if (z <= s.a) M += w * (s.b - s.a) * (((s.a + s.b) / 2) - z);
      else { const a = s.b - z; M += w * a * a / 2; }
    }
    return M;
  };
  let u = 0;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz;
    const seg = segs.find(s => z >= s.a && z <= s.b) || segs[segs.length - 1];
    const arm = mode === 'full' ? (H - z) : (seg.b - z);
    u += Mz(z) * arm / (altEI || seg.EI) * dz;
  }
  return u;
}
const rows = [];
for (const file of process.argv.slice(2)) {
  const wb = parse(file);
  const comp = wb.sheets['灯杆部件计算说明书'], force = wb.sheets['灯杆受力计算'];
  if (!comp || !force) continue;
  const b = blocks(comp), wk = labelRow(force, '计算风压', ['M', 'N', 'O']);
  const devRows = colRows(force, '设备名称', 'J', ['M', 'N']);
  const presRows = colRows(force, '结构名称', 'J', ['K']);
  const Hb = b['基座'] && b['基座'].H, Hm = b['主杆'] && b['主杆'].H, Hs = (b['副杆'] && b['副杆'].H) || 0;
  if (!Hb || !Hm || !wk) continue;
  const EI = Ix => 206e6 * Ix;
  const segs = [
    { a: 0, b: Hb, w0: wk.M, De: b['基座'].De, EI: EI(b['基座'].Ix) },
    { a: Hb, b: Hb + Hm, w0: wk.N, De: b['主杆'].De, EI: EI(b['主杆'].Ix) },
    { a: Hb + Hm, b: Hb + Hm + Hs, w0: wk.O, De: (b['副杆'] || b['主杆']).De, EI: EI((b['副杆'] || b['主杆']).Ix) }
  ];
  const loads = [];
  for (let i = 0; i < devRows.length; i++) {
    const d = devRows[i], pz = presRows[i];
    if (d.M === null || d.N === null || !pz || pz.K === null) continue;
    loads.push({ z: d.M, F: pz.K * d.N });
  }
  const H = Hb + Hm + Hs;
  rows.push({
    name: file.replace('dump/', '').replace(/综合杆-计算报告_.*$/, ''),
    H,
    ua: integrate(segs, loads, H, 'local', 'aswritten'),
    ub: integrate(segs, loads, H, 'full', 'aswritten'),
    uc: integrate(segs, loads, H, 'full', 'phys'),
    ud: integrate(segs, loads, H, 'full', 'aswritten', EI(b['主杆'].Ix)),
    Amb: (Hm + Hb) / 75,
    Amt: H / 75
  });
}
const fmt = x => x.toFixed(4), pct = x => Math.round(x * 100) + '%';
const md = [];
const header = ['杆型', '总高m', 'u_a漏传递m', 'u_b逐段不乘De m', 'u_c逐段乘De m', 'u_d主杆EI代全部m', 'b/c', 'b/a', 'u_allow main+base', 'u_allow total', 'b vs total', 'c vs total', 'b vs main+base', 'c vs main+base'];
md.push('| ' + header.join(' | ') + ' |');
md.push('|' + header.map(() => '---').join('|') + '|');
for (const r of rows) {
  md.push('| ' + [r.name, r.H, fmt(r.ua), fmt(r.ub), fmt(r.uc), fmt(r.ud), (r.ub / r.uc).toFixed(2) + 'x', (r.ub / r.ua).toFixed(2) + 'x', fmt(r.Amb), fmt(r.Amt), pct(r.ub / r.Amt), pct(r.uc / r.Amt), pct(r.ub / r.Amb), pct(r.uc / r.Amb)].join(' | ') + ' |');
}
const cnt = sel => rows.reduce((a, r) => a + (sel(r) > 1 ? 1 : 0), 0);
md.push('');
md.push('- 样本 ' + rows.length + ' 份。不满足（>100%）份数：**逐段叠加+不乘De+total（已选组合）= ' + cnt(r => r.ub / r.Amt) + '/' + rows.length + '**；逐段叠加+乘De+total = ' + cnt(r => r.uc / r.Amt) + '/' + rows.length + '；漏传递+total = ' + cnt(r => r.ua / r.Amt) + '/' + rows.length + '；逐段叠加+不乘De+main+base = ' + cnt(r => r.ub / r.Amb) + '/' + rows.length + '；逐段叠加+乘De+main+base = ' + cnt(r => r.uc / r.Amb) + '/' + rows.length + '。');
md.push('- 翻色（total 口径）：b 满足转 c 不满足 = ' + rows.filter(r => r.ub / r.Amt <= 1 && r.uc / r.Amt > 1).length + ' 份；c 满足转 b 不满足 = ' + rows.filter(r => r.uc / r.Amt <= 1 && r.ub / r.Amt > 1).length + ' 份。');
md.push('- 比值：**b/c = ' + Math.min(...rows.map(r => r.ub / r.uc)).toFixed(2) + '~' + Math.max(...rows.map(r => r.ub / r.uc)).toFixed(2) + '**；**b/a = ' + Math.min(...rows.map(r => r.ub / r.ua)).toFixed(2) + '~' + Math.max(...rows.map(r => r.ub / r.ua)).toFixed(2) + '**；d/b = ' + Math.min(...rows.map(r => r.ud / r.ub)).toFixed(2) + '~' + Math.max(...rows.map(r => r.ud / r.ub)).toFixed(2) + '。');
fs.writeFileSync('caliber-table.md', md.join('\n') + '\n', 'utf8');
console.log(md.join('\n'));