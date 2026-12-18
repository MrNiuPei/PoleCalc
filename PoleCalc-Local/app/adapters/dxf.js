// L3 adapters/dxf.js — DXF R12 导出（B 项，零依赖：LINE/CIRCLE/TEXT+图层；中文标签走 \U+ 转义供 CAD 正确显示）
const LAYERS = { AXIS: 7, POLE: 1, ARM: 3, BASE: 5, DEVICE: 6, ANNOT: 2 };
function t(s) {
  let out = '';
  for (const ch of String(s)) { const cp = ch.codePointAt(0); out += cp < 128 ? ch : '\\U+' + cp.toString(16).toUpperCase().padStart(4, '0'); }
  return out;
}
function line(x1, y1, x2, y2, layer) { return [0, 'LINE', 8, layer, 10, x1, 20, y1, 11, x2, 21, y2]; }
function text(x, y, str, hh, layer) { return [0, 'TEXT', 8, layer, 10, x, 20, y, 40, hh || 8, 1, t(str), 72, 0, 11, x, 21, y]; }
function circle(x, y, r, layer) { return [0, 'CIRCLE', 8, layer, 10, x, 20, y, 40, r]; }
export function exportDxf(input, result) {
  if (!input || !input.members) { const e = new Error('缺少输入'); e.code = 'E_VALIDATION'; throw e; }
  const out = [];
  const push = (pairs) => { for (let i = 0; i < pairs.length; i += 2) out.push(String(pairs[i]), String(pairs[i + 1])); };
  push([0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 0, 'ENDSEC']);
  push([0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, Object.keys(LAYERS).length]);
  for (const name of Object.keys(LAYERS)) push([0, 'LAYER', 2, name, 70, 0, 62, LAYERS[name], 6, 'CONTINUOUS']);
  push([0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES']);
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => (a.elevBottom ?? a.zb ?? 0) - (b.elevBottom ?? b.zb ?? 0));
  const arms = input.members.filter(m => m.kind === 'arm');
  let Htop = 1;
  for (const v of vs) Htop = Math.max(Htop, v.elevTop ?? v.zt ?? 0);
  const S = 60; const z2y = (z) => z * S; const X = 220;
  push(line(X - 160, z2y(0), X + 320, z2y(0), 'AXIS'));
  const step = Math.max(1, Math.round(Htop / 10));
  for (let z = step; z <= Htop; z += step) push(line(X - 10, z2y(z), X + 10, z2y(z), 'AXIS'), text(X + 16, z2y(z) - 3, z + 'm', 6, 'ANNOT'));
  for (const v of vs) {
    const zb = v.elevBottom ?? v.zb ?? 0, zt = v.elevTop ?? v.zt ?? 0;
    const wpx = Math.max(10, ((v.dBottomMm ?? (v.dBottom || 0) * 1000) / 1000) * 55);
    const wpt = Math.max(8, ((v.dTopMm ?? (v.dTop || 0) * 1000) / 1000) * 55);
    push(line(X - wpx / 2, z2y(zb), X - wpt / 2, z2y(zt), 'POLE'), line(X + wpx / 2, z2y(zb), X + wpt / 2, z2y(zt), 'POLE'),
      line(X - wpx / 2, z2y(zb), X + wpx / 2, z2y(zb), 'POLE'), line(X - wpt / 2, z2y(zt), X + wpt / 2, z2y(zt), 'POLE'),
      text(X - wpx / 2 - 150, z2y((zb + zt) / 2), (v.key || '') + ' ' + (v.shape || '') + ' ' + (v.material || '') + ' t' + (v.tMm ?? Math.round((v.t || 0) * 1000)), 7, 'ANNOT'));
  }
  for (const a of arms) {
    const za = a.attachElev ?? Htop;
    const lenM = (a.lengthMm ?? (a.len || 0) * 1000) / 1000;
    const dir = Math.cos(((a.azimuthDeg || 0) * Math.PI) / 180) >= 0 ? 1 : -1;
    push(line(X, z2y(za), X + dir * lenM * S * 0.6, z2y(za), 'ARM'), circle(X + dir * lenM * S * 0.6, z2y(za), 5, 'ARM'),
      text(X + dir * lenM * S * 0.3, z2y(za) + 8, (a.key || '') + ' ' + (a.armType || '横臂') + ' L=' + lenM.toFixed(1), 7, 'ANNOT'));
  }
  for (const d of (input.devices || [])) {
    const off = Math.abs((d.offsetM || 0)) * S * 0.6;
    push(circle(X + off, z2y(d.stationElev), 6, 'DEVICE'), text(X + off + 9, z2y(d.stationElev) - 3, (d.key || '') + ' A=' + (d.area || '-'), 6, 'ANNOT'));
  }
  const g = input.ground || {};
  const bx = 560, by = 0, bw = Math.max(30, (g.B || 2) * 45), bl = Math.max(30, (g.L || 2) * 45);
  push(text(bx, by + bl + 50, '基础平面 BASE PLAN  Fk=' + ((result && result.geo && result.geo.Nk) || '-') + ' kN  Mk=' + ((result && result.geo && result.geo.Mk) || '-') + ' kN·m', 9, 'ANNOT'));
  push(line(bx, by, bx + bw, by, 'BASE'), line(bx + bw, by, bx + bw, by + bl, 'BASE'), line(bx + bw, by + bl, bx, by + bl, 'BASE'), line(bx, by + bl, bx, by, 'BASE'),
    circle(bx + bw / 2, by + bl / 2, Math.min(bw, bl) * 0.34, 'BASE'),
    text(bx, by - 14, (g.B || '-') + ' x ' + (g.L || '-') + ' m  cover ' + (g.depth || '-') + ' m', 8, 'ANNOT'));
  push(text(X - 160, z2y(Htop) + 60, (input.meta && (input.meta.region ? input.meta.region + ' ' : '') + (input.meta && input.meta.name || '')) + '  立面示意 ELEVATION (1:' + Math.round(1000 / S) + ')', 12, 'ANNOT'));
  push([0, 'ENDSEC', 0, 'EOF']);
  return out.join('\r\n') + '\r\n';
}