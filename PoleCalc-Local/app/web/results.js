// web/results.js — 结果卡/利用率条/各段贡献表/告警/溯源折叠/导出与分享（红线2：只渲染服务端数据，无任何求值）
function h(tag, attrs, kids) { const el = document.createElement(tag); if (attrs) for (const k in attrs) { if (k === 'class') el.className = attrs[k]; else if (k === 'text') el.textContent = attrs[k]; else if (k === 'html') el.innerHTML = attrs[k]; else el.setAttribute(k, attrs[k]); } (kids || []).forEach(x => el.appendChild(x)); return el; }
function fmt(v, sg) { sg = sg || 5; if (v == null) return '-'; if (typeof v === 'object') return JSON.stringify(v); if (!Number.isFinite(v)) return '-'; const n = Number(v.toPrecision(sg)); return (Math.abs(n) < 1e-4 && n !== 0) ? n.toExponential(3) : String(n); }
export function renderResults(el, res, api, caseId) {
  el.innerHTML = '';
  const six = res.six || {};
  const bar = h('div', { class: 'sumbar' }, [
    h('span', { html: 'tier <b>Tier' + (res.tier ?? '-') + '</b>' }),
    h('span', { html: '方法 <b>' + (res.method || '-') + '</b>' }),
    h('span', { html: '快照 <b>' + (six.codeTableSnapshotId || '-') + '</b>' }),
    h('span', { html: 'revision <b>' + (res.revisionNo || '-') + '</b>' }),
    h('span', { html: 'hash <b>' + String(res.resultHash || '').slice(0, 12) + '…</b>' }),
    h('span', { html: '实例 <b>' + String(six.runtimeFingerprint || '').slice(0, 8) + '…</b>' })
  ]);
  el.appendChild(bar);
  const wrap = h('div', { class: 'checks' });
  (res.checks || []).forEach(c => {
    const cls = c.verdict === 'pass' ? 'pass' : c.verdict === 'fail' ? 'fail' : 'info';
    const card = h('div', { class: 'check ' + cls });
    card.appendChild(h('div', { class: 't' }, [h('b', { text: c.title || c.id }), h('span', { text: c.verdict === 'pass' ? '满足' : c.verdict === 'fail' ? '不满足' : '数值' })]));
    card.appendChild(h('div', { class: 't', style: 'color:var(--dim);font-size:12px' }, [h('span', { text: '值 ' + fmt(c.value) + (c.unit ? ' ' + c.unit : '') }), h('span', { text: c.allow == null ? '' : '容许 ' + fmt(c.allow) })]));
    if (c.utilization != null) {
      const pct = Math.min(150, c.utilization * 100);
      const tierCls = c.utilization < 0.7 ? 'tier-ok' : c.utilization < 1 ? 'tier-mid' : 'tier-bad';
      const b = h('div', { class: 'bar' }, [h('i', { class: tierCls, style: 'width:' + pct + '%' })]);
      card.appendChild(b);
      card.appendChild(h('div', { style: 'font-size:12px;color:var(--dim)', text: '利用率 ' + (c.utilization * 100).toFixed(1) + '%' }));
    }
    if (c.notes && c.notes.length) card.appendChild(h('div', { class: 'note', text: c.notes.join('；') }));
    if (c.trace) card.appendChild(traceDetails(c.trace));
    wrap.appendChild(card);
  });
  el.appendChild(wrap);
  const st = (res.checks || []).find(c => c.id === 'stiffness.pole');
  if (st) el.appendChild(stiffTable(st));
  if (st && st.curve) el.appendChild(curveCard(st));
  if (res.warnings && res.warnings.length) {
    const wd = h('div', { class: 'card' }, [h('h3', { text: '告警（呈现纪律）' })]);
    const ul = h('ul'); res.warnings.forEach(x => ul.appendChild(h('li', { text: '[' + x.id + '] ' + (x.field || '') + '：' + (x.msg === 'STIFFNESS_CALIBER_WARNING' ? '量纲与口径告警全文见计算书页脚（判定已乘 De；对照列按 kN/m² 直接代入放大约 1/De 倍）' : x.msg) })));
    wd.appendChild(ul); el.appendChild(wd);
  }
  if (res.trace && res.trace.length) { const card = h('div', { class: 'card' }); card.appendChild(traceDetails({ symbol: '全链溯源', children: res.trace, value: null })); el.appendChild(card); }
  const btns = h('div', { class: 'btnrow' });
  const mk = (label, fn, cls) => { const b = h('button', { class: 'btn ' + (cls || ''), text: label }); b.onclick = fn; btns.appendChild(b); return b; };
  if (caseId) {
    mk('计算书 HTML', () => window.open(api.base + 'cases/' + caseId + '/report.html', '_blank'), 'primary');
    mk('🖨 打印计算书', () => window.open(api.base + 'cases/' + caseId + '/report.html?print=1', '_blank'), 'primary');
    mk('导出 .pole 包', () => window.open(api.base + 'cases/' + caseId + '/pole', '_blank'));
    mk('导出 DXF 图', () => window.open(api.base + 'cases/' + caseId + '/dxf', '_blank'));
    mk('导出 XLSX', () => window.open(api.base + 'cases/' + caseId + '/report.xlsx', '_blank'));
    mk('存为模板', async () => { const nm = prompt('模板名称：', '模板-' + caseId); if (!nm) return; await api.post('templates', { name: nm, kind: 'pole', data: api.lastInput || {} }); api.toast('模板已保存：' + nm); });
    mk('分享链接（默认折叠）', async () => { const r = await api.post('share-links', { caseId: caseId, days: 30 }); api.toast(location.origin + r.url); });
    mk('按历史快照重算', async () => { const r = await api.post('cases/' + caseId + '/recompute', { at: 'historical' }); api.showResult(r, caseId); });
    mk('按当前快照重算(标记口径变更)', async () => { const r = await api.post('cases/' + caseId + '/recompute', { at: 'current' }); api.toast('重算完成：' + (r.recomputeMode || '')); api.showResult(r, caseId); });
  }
  el.appendChild(btns);
}
function curveCard(st) {
  var cur = st.curve || {};
  var card = document.createElement('div'); card.className = 'card svgwrap';
  var h3 = document.createElement('h3'); h3.textContent = '沿高度分布曲线（风压线荷载 / 风致挠度）'; card.appendChild(h3);
  var W = 560, Hh = 300, padL = 56, padR = 20, padT = 14, padB = 26;
  var zs = (cur.zs || []).slice(), us = (cur.u || []).slice(), qs = (cur.q || []).slice();
  var zmax = Math.max.apply(null, zs) || 1, umax = Math.max.apply(null, us.map(Math.abs)) || 1e-6, qmax = Math.max.apply(null, qs.map(Math.abs)) || 1e-6;
  var svg = document.createElementNS(String('http') + '://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + Hh);
  function el(t, a) { var x = document.createElementNS(svg.namespaceURI, t); for (var kk in a) x.setAttribute(kk, a[kk]); return x; }
  var yOf = function (z) { return padT + (Hh - padB - padT) * (1 - z / zmax); };
  svg.appendChild(el('line', { x1: padL, y1: padT, x2: padL, y2: Hh - padB, stroke: '#334155' }));
  svg.appendChild(el('line', { x1: padL, y1: Hh - padB, x2: W - padR, y2: Hh - padB, stroke: '#334155' }));
  var pu = us.map(function (u, i) { return (padL + (W - padL - padR) * (Math.abs(u) / umax)) + ',' + yOf(zs[i]); }).join(' ');
  var pq = qs.map(function (qq, i) { return (padL + (W - padL - padR) * (Math.abs(qq) / qmax)) + ',' + yOf(zs[i]); }).join(' ');
  svg.appendChild(el('polyline', { points: pq, fill: 'none', stroke: '#f87171', 'stroke-width': 2 }));
  svg.appendChild(el('polyline', { points: pu, fill: 'none', stroke: '#38bdf8', 'stroke-width': 2 }));
  var lt1 = el('text', { x: padL + 6, y: padT + 12, fill: '#f87171', 'font-size': 11 }); lt1.textContent = 'q0(z) kN/m  max=' + qs.reduce(function (a, b) { return Math.max(a, Math.abs(b)); }, 0).toPrecision(4);
  var lt2 = el('text', { x: padL + 6, y: padT + 26, fill: '#38bdf8', 'font-size': 11 }); lt2.textContent = 'u(z) m  顶=' + us[us.length - 1].toExponential(3);
  svg.appendChild(lt1); svg.appendChild(lt2);
  card.appendChild(svg);
  return card;
}
function stiffTable(st) {
  const card = h('div', { class: 'card' });
  card.appendChild(h('h3', { text: '风致挠度各段贡献（' + (st.method || '') + ' / 容许口径 ' + (st.allowBasis || '') + '）' }));
  const t = h('table', { class: 'stifftab' });
  t.appendChild(h('tr', {}, ['段', 'EI', '段顶弯矩', '本段转角', 'θ·h 传递', '本段挠度', '累计'].map(x => h('th', { text: x }))));
  (st.segments || []).forEach(s => t.appendChild(h('tr', {}, [s.memberKey, fmt(s.EI, 6), fmt(s.mTop), fmt(s.thetaOwn, 4), fmt(s.thetaTransfer, 4), fmt(s.selfU, 4), fmt(s.cumulativeU, 4)].map(x => h('td', { text: String(x) })))));
  const cmp = st.compare || {};
  t.appendChild(h('tr', {}, ['合计', '', '', '', fmt(cmp.independentExcess, 4), fmt(cmp.independent, 4), fmt(st.value, 4)].map(x => h('td', { text: String(x) }))));
  card.appendChild(t);
  card.appendChild(h('p', { class: 'note', text: '判定 u=' + fmt(st.value, 6) + ' vs 容许 ' + fmt(st.allow, 6) + '；对照：excel 线荷载口径 u=' + fmt(cmp.excelCaliber, 6) + '，independent（去传递）=' + fmt(cmp.independent, 6) + '，mainPlusBase 容许=' + fmt(cmp.mainPlusBase, 6) + '。' }));
  card.appendChild(h('p', { class: 'note', text: '原表刚度合计与判定单元为 #REF!，本项无可对照 Excel 合计基线；本表为分段贡献自洽核验（合计行=各段之和）。' }));
  if (st.trace) card.appendChild(traceDetails(st.trace));
  return card;
}
function traceDetails(n) {
  const d = h('details'); const full = hasFormula(n);
  d.appendChild(h('summary', { text: (full ? '展开溯源（公式原文/代入式）' : '展开溯源（折叠模式：仅数值与来源）') + ' · ' + n.symbol }));
  d.appendChild(h('ul', { class: 'trace' }, [traceLi(n, full)]));
  return d;
}
function hasFormula(n) { if (n.formula) return true; return (n.children || []).some(hasFormula); }
function traceLi(n, full) {
  const li = h('li');
  li.appendChild(h('b', { text: n.symbol })); li.appendChild(document.createTextNode(' = ' + fmt(n.value, 8) + (n.unit ? ' ' + n.unit : ' ') + ' '));
  if (n.clause) li.appendChild(h('span', { class: 'cellref', text: n.clause }));
  if (full && n.formula) li.appendChild(h('div', { class: 'fx', text: n.formula }));
  if (full && n.substitution) li.appendChild(h('div', { class: 'sub', text: n.substitution }));
  if (n.warn) li.appendChild(h('div', { class: 'w', text: n.warn }));
  if (n.children && n.children.length) li.appendChild(h('ul', {}, n.children.map(c => traceLi(c, full))));
  return li;
}