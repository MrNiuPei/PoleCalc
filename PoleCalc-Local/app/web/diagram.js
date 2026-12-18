// web/diagram.js — 立面示意（2D 立面 + 方位标注；任意段数/多臂自检必需项——红线2：本文件只画输入几何，无公式无数表）
function h(tag, attrs) { const el = document.createElementNS(String('http') + '://www.w3.org/2000/svg', tag); for (const k in (attrs || {})) el.setAttribute(k, attrs[k]); return el; }
export function renderDiagram(container, input, checks) {
  container.innerHTML = '';
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => a.elevBottom - b.elevBottom);
  const arms = input.members.filter(m => m.kind === 'arm');
  if (!vs.length) return;
  const Htop = Math.max(...vs.map(v => v.elevTop));
  const maxW = Math.max(...input.members.map(m => Math.max(m.dBottomMm || 0, m.lengthMm ? m.lengthMm / 1000 : 0)), 1);
  const W = 560, Hpx = 460, padB = 46, padT = 26;
  const z = (elev) => padT + (Hpx - padB - padT) * (1 - elev / Htop);
  const svg = h('svg', { viewBox: '0 0 ' + W + ' ' + Hpx });
  svg.appendChild(h('line', { x1: 40, y1: z(0), x2: W - 20, y2: z(0), stroke: '#94a3b8', 'stroke-width': 2 }));
  for (let x = 40; x < W - 30; x += 18) svg.appendChild(h('line', { x1: x, y1: z(0), x2: x - 10, y2: z(0) + 12, stroke: '#475569' }));
  const cx = 180;
  const secColor = (key, def) => { const c = (checks || []).find(x => x.sectionKey === key); return !c ? def : (c.verdict === 'pass' ? '#4ade80' : c.verdict === 'fail' ? '#f87171' : '#38bdf8'); };
  vs.forEach(v => {
    const wpx = Math.max(8, 130 * (Math.max(v.dTopMm, v.dBottomMm) || 200) / Math.max(maxW * (maxW > 6 ? 1000 : 1), 200));
    const y1 = z(v.elevBottom), y2 = z(v.elevTop);
    svg.appendChild(h('rect', { x: cx - wpx / 2, y: y2, width: wpx, height: y1 - y2, fill: 'rgba(56,189,248,0.22)', stroke: secColor(v.key + '@bottom', '#38bdf8'), 'stroke-width': 2, rx: 2 }));
    const t = h('text', { x: cx - wpx / 2 - 6, y: (y1 + y2) / 2, fill: '#94a3b8', 'font-size': 11, 'text-anchor': 'end' }); t.textContent = v.key; svg.appendChild(t);
    const t2 = h('text', { x: cx + wpx / 2 + 6, y: (y1 + y2) / 2, fill: '#64748b', 'font-size': 10 }); t2.textContent = v.elevBottom + '→' + v.elevTop + ' m'; svg.appendChild(t2);
  });
  arms.forEach(a => {
    const az = (a.azimuthDeg || 0) * Math.PI / 180;
    const host = vs.find(v => v.key === a.parentKey) || vs[vs.length - 1];
    const za = a.attachElev != null ? a.attachElev : host.elevTop;
    const dir = Math.cos(az) >= 0 ? 1 : -1;
    const lenpx = Math.max(30, (a.lengthMm || 0) / 1000 / Math.max(Htop, 1) * 260 * Math.abs(Math.cos(az)) + 26);
    const x0 = cx + dir * 6, y0 = z(za);
    svg.appendChild(h('line', { x1: x0, y1: y0, x2: x0 + dir * lenpx, y2: y0, stroke: secColor(a.key + '@root', '#a78bfa'), 'stroke-width': 4 }));
    const lab = h('text', { x: x0 + dir * (lenpx + 6), y: y0 + 4, fill: '#94a3b8', 'font-size': 11 }); lab.textContent = a.key + ' 方位' + (a.azimuthDeg || 0) + '°'; svg.appendChild(lab);
  });
  (input.devices || []).forEach(d => {
    const r = 4 + Math.sqrt(Math.max(d.area || 0, 0.01)) * 7;
    svg.appendChild(h('circle', { cx: cx + ((d.offsetM || 0) >= 0 ? 1 : -1) * Math.min(200, Math.abs(d.offsetM || 0) / Math.max(Htop, 1) * 260), cy: z(d.stationElev), r: r, fill: '#fbbf24', opacity: 0.85 }));
  });
  const arrow = h('g', {});
  [0.25, 0.5, 0.75].forEach(f => { const yy = z(Htop * (1 - f)); arrow.appendChild(h('line', { x1: 14, y1: yy, x2: 58, y2: yy, stroke: '#f87171', 'stroke-width': 2, 'marker-end': '' })); arrow.appendChild(h('polygon', { points: '58,' + (yy - 4) + ' 66,' + yy + ' 58,' + (yy + 4), fill: '#f87171' })); });
  const wt = h('text', { x: 14, y: z(Htop * 0.75) - 12, fill: '#f87171', 'font-size': 11 }); wt.textContent = '风向 w0=' + (input.environment.w0 || '-') + ' kN/m² (' + (input.environment.roughness || '-') + '类)'; arrow.appendChild(wt);
  svg.appendChild(arrow);
  const gt = h('text', { x: 40, y: Hpx - 8, fill: '#64748b', 'font-size': 11 }); gt.textContent = '基础 ' + (input.ground.B || '-') + '×' + (input.ground.L || '-') + ' m  埋深 ' + (input.ground.depth || '-') + ' m'; svg.appendChild(gt);
  container.appendChild(svg);
}
// F 项：平面方位图 + 等轴测（纯 SVG 投影，无公式无数表）
export function renderPlan(container, input) {
  container.innerHTML = '';
  const arms = input.members.filter(m => m.kind === 'arm');
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => (a.elevBottom || 0) - (b.elevBottom || 0));
  const g0 = vs[vs.length - 1];
  const W = 300, Hh = 220, cx = W / 2, cy = Hh / 2;
  const svg = document.createElementNS(String('http') + '://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
  const el = (t, a) => { const x = document.createElementNS(svg.namespaceURI, t); for (const kk in a) x.setAttribute(kk, a[kk]); return x; };
  svg.appendChild(el('circle', { cx: cx, cy: cy, r: 26, fill: 'rgba(56,189,248,0.25)', stroke: '#38bdf8' }));
  svg.appendChild(el('line', { x1: cx, y1: cy - 40, x2: cx, y2: cy + 40, stroke: '#475569', 'stroke-dasharray': '4 3' }));
  svg.appendChild(el('line', { x1: cx - 40, y1: cy, x2: cx + 40, y2: cy, stroke: '#475569', 'stroke-dasharray': '4 3' }));
  const maxL = Math.max(1, ...arms.map(a => (a.lengthMm || 0) / 1000));
  arms.forEach(a => {
    const az = ((a.azimuthDeg || 0) - 90) * Math.PI / 180;
    const len = Math.max(18, ((a.lengthMm || 0) / 1000) / maxL * 84);
    svg.appendChild(el('line', { x1: cx, y1: cy, x2: cx + Math.cos(az) * len, y2: cy + Math.sin(az) * len, stroke: '#a78bfa', 'stroke-width': 4 }));
    const lab = el('text', { x: cx + Math.cos(az) * (len + 10), y: cy + Math.sin(az) * (len + 10), fill: '#94a3b8', 'font-size': 10, 'text-anchor': 'middle' }); lab.textContent = a.key;
    svg.appendChild(lab);
  });
  const w0 = el('text', { x: 10, y: 16, fill: '#f87171', 'font-size': 10 }); w0.textContent = '平面方位（+X=风向0°）'; svg.appendChild(w0);
  container.appendChild(svg);
}
export function renderIso(container, input, checks) {
  container.innerHTML = '';
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => (a.elevBottom || 0) - (b.elevBottom || 0));
  const arms = input.members.filter(m => m.kind === 'arm');
  const Htop = Math.max(1, ...vs.map(v => v.elevTop || 0));
  const W = 560, Hh = 430;
  const proj = (x, y, z) => { const s = 14; return [W / 2 + (x - y) * s * 0.87, Hh - 46 - z * s * 1.0 + (x + y) * s * 0.5]; };
  const svg = document.createElementNS(String('http') + '://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
  const el = (t, a) => { const x = document.createElementNS(svg.namespaceURI, t); for (const kk in a) x.setAttribute(kk, a[kk]); return x; };
  const g = input.ground || {};
  const corners = [proj(-(g.B || 2) / 2, -(g.L || 2) / 2, 0), proj((g.B || 2) / 2, -(g.L || 2) / 2, 0), proj((g.B || 2) / 2, (g.L || 2) / 2, 0), proj(-(g.B || 2) / 2, (g.L || 2) / 2, 0)];
  svg.appendChild(el('polygon', { points: corners.map(p => p.join(',')).join(' '), fill: 'rgba(148,163,184,0.18)', stroke: '#64748b' }));
  const colorFor = (key, suffix, def) => { const c = (checks || []).find(x => x.sectionKey === key + suffix); return !c ? def : (c.verdict === 'pass' ? '#4ade80' : c.verdict === 'fail' ? '#f87171' : '#38bdf8'); };
  vs.forEach(v => {
    const w = Math.max(0.25, ((v.dBottomMm || 200) / 1000) / 2);
    const p1 = proj(-w, -w, v.elevBottom || 0), p2 = proj(w, -w, v.elevBottom || 0), p3 = proj(w, w, v.elevBottom || 0), p4 = proj(-w, w, v.elevBottom || 0);
    const zt = v.elevTop || 0;
    svg.appendChild(el('polygon', { points: [proj(-w, -w, zt), proj(w, -w, zt), proj(w, w, zt), proj(-w, w, zt)].map(q => q.join(',')).join(' '), fill: 'rgba(56,189,248,0.30)', stroke: colorFor(v.key, '@bottom', '#38bdf8'), 'stroke-width': 1.4 }));
    [[p1, proj(-w, -w, zt)], [p2, proj(w, -w, zt)], [p3, proj(w, w, zt)], [p4, proj(-w, w, zt)]].forEach(pr => svg.appendChild(el('line', { x1: pr[0][0], y1: pr[0][1], x2: pr[1][0], y2: pr[1][1], stroke: colorFor(v.key, '@bottom', '#38bdf8') })));
    const lab = el('text', { x: proj(0, 0, (v.elevBottom + v.elevTop) / 2)[0] + w * 30, y: proj(0, 0, (v.elevBottom + v.elevTop) / 2)[1], fill: '#94a3b8', 'font-size': 11 }); lab.textContent = v.key; svg.appendChild(lab);
  });
  arms.forEach(a => {
    const host = vs.find(v => v.key === a.parentKey) || vs[vs.length - 1];
    const za = a.attachElev != null ? a.attachElev : (host.elevTop || 0);
    const len = (a.lengthMm || 0) / 1000;
    const az = (a.azimuthDeg || 0) * Math.PI / 180;
    const p0 = proj(0, 0, za), p1 = proj(Math.cos(az) * len, Math.sin(az) * len, za);
    svg.appendChild(el('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: colorFor(a.key, '@root', '#a78bfa'), 'stroke-width': 4 }));
    const lab = el('text', { x: p1[0] + 6, y: p1[1] - 4, fill: '#94a3b8', 'font-size': 10 }); lab.textContent = a.key; svg.appendChild(lab);
  });
  const t0 = el('text', { x: 10, y: 16, fill: '#94a3b8', 'font-size': 10 }); t0.textContent = '等轴测（X=风向）'; svg.appendChild(t0);
  container.appendChild(svg);
}