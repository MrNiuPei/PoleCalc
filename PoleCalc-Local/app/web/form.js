// web/form.js — 五步向导（仅本地域检查：必填/范围/量纲/枚举，不含公式与数表——红线2）
export const STEPS = ['环境与总体', '几何与构件', '设备与荷载', '连接副', '基础与口径'];
export function defaultInput() {
  return {
    meta: { name: '新案例', region: '' },
    environment: { w0: 0.75, roughness: 'B', gammaG: 1.3, gammaQ: 1.5, kaBasis: '高耸结构' },
    members: [
      { key: '基座', kind: 'vsegment', role: '基座', parentKey: null, elevBottom: 0, elevTop: 2, shape: '十六边形', material: 'Q355', dTopMm: 380, dBottomMm: 380, tMm: 12, muS: 0.9, angleApply: true, angleDeg: 11.25 },
      { key: '主杆', kind: 'vsegment', role: '主杆', parentKey: '基座', elevBottom: 2, elevTop: 7, shape: '八边形', material: 'Q355', dTopMm: 300, dBottomMm: 300, tMm: 10, muS: 1.2 },
      { key: '副杆', kind: 'vsegment', role: '副杆', parentKey: '主杆', elevBottom: 7, elevTop: 15, shape: '四边形', material: 'Q235', dTopMm: 160, dBottomMm: 160, tMm: 6, muS: 1.3 },
      { key: '横臂', kind: 'arm', armType: '横臂', parentKey: '副杆', attachElev: 15, azimuthDeg: 0, lengthMm: 8000, shape: '四边形', material: 'Q235', dTopMm: 160, dBottomMm: 160, tMm: 6 }
    ],
    devices: [],
    connections: [],
    ground: { B: 2.5, L: 2.5, depth: 1.5, fak: 110, etaB: 0, etaD: 1, gammaBelow: 8, gammaAbove: 16, baseHeightM: 0.5 },
    codeTableSnapshotId: null,
    policy: {}
  };
}
export function localValidate(input) {
  const errs = [];
  if (!input.meta || !input.meta.name) errs.push(['meta.name', '案例名必填']);
  const e = input.environment;
  if (!(e.w0 > 0)) errs.push(['environment.w0', '基本风压需 > 0']);
  if (!['A', 'B', 'C', 'D'].includes(e.roughness)) errs.push(['environment.roughness', '必须 A/B/C/D']);
  if (!(e.gammaG > 0)) errs.push(['environment.gammaG', '需 > 0']);
  if (!(e.gammaQ > 0)) errs.push(['environment.gammaQ', '需 > 0']);
  let prevTop = null;
  input.members.filter(m => m.kind === 'vsegment').sort((a, b) => a.elevBottom - b.elevBottom).forEach(m => {
    if (!m.key) errs.push(['member', '缺构件键']);
    if (prevTop !== null && Math.abs(m.elevBottom - prevTop) > 1e-9) errs.push([m.key, '立杆段标高不连续']);
    prevTop = m.elevTop;
    if (!(m.dTopMm > 0 && m.dBottomMm > 0)) errs.push([m.key, '口径(mm)需 > 0']);
    if (!(m.tMm > 0)) errs.push([m.key, '壁厚(mm)需 > 0']);
    if (m.tMm >= m.dBottomMm / 2) errs.push([m.key, '壁厚不小于半径：薄壁假设失效']);
  });
  input.members.filter(m => m.kind === 'arm').forEach(m => { if (!(m.lengthMm > 0)) errs.push([m.key, '臂长(mm)需 > 0']); });
  const top = Math.max(0, ...input.members.filter(m => m.kind === 'vsegment').map(m => m.elevTop));
  input.devices.forEach(d => {
    if (!(d.area > 0)) errs.push([d.key, '迎风面积需 > 0']);
    if (!(d.stationElev >= 0 && d.stationElev <= top + 1e-9)) errs.push([d.key, '设备标高需在杆高范围内']);
    if (!d.hostMemberKey) errs.push([d.key, '需挂接构件']);
  });
  const g = input.ground;
  ['B', 'L', 'depth'].forEach(k => { if (!(g[k] > 0)) errs.push(['ground.' + k, '需 > 0']); });
  return errs;
}
function h(tag, attrs, kids) { const el = document.createElement(tag); if (attrs) for (const k in attrs) { if (k === 'class') el.className = attrs[k]; else if (k === 'text') el.textContent = attrs[k]; else el.setAttribute(k, attrs[k]); } (kids || []).forEach(x => el.appendChild(x)); return el; }
export function field(labelText, obj, key, type, onDone, check) {
  const wrap = h('div', { class: 'field' });
  wrap.appendChild(h('label', { text: labelText }));
  let inp;
  if (type === 'select') { inp = h('select'); (check || []).forEach(v => { const o = h('option', { text: v }); o.value = v; if (String(obj[key]) === v) o.selected = true; inp.appendChild(o); }); }
  else { inp = h('input'); inp.type = type || 'text'; inp.value = obj[key] == null ? '' : obj[key]; }
  const err = h('div', { class: 'err' });
  inp.addEventListener('change', () => {
    let val = type === 'number' ? Number(inp.value) : inp.value;
    obj[key] = val;
    err.textContent = check && check(val) ? check(val) : '';
    if (onDone) onDone();
    window.dispatchEvent(new Event('pole-diagram-refresh'));
  });
  wrap.appendChild(inp); wrap.appendChild(err);
  return wrap;
}
export function renderWizard(el, st, api) {
  el.innerHTML = '';
  const steps = h('div', { class: 'steps' });
  STEPS.forEach((s, i) => { const b = h('div', { class: 'st' + (i === st.step ? ' on' : ''), text: (i + 1) + '. ' + s }); b.onclick = () => { st.step = i; renderWizard(el, st, api); }; steps.appendChild(b); });
  el.appendChild(steps);
  const card = h('div', { class: 'card' });
  el.appendChild(card);
  const inp = st.input;
  const g = h('div', { class: 'grid' });
  const pos = v => (!(v >= 0)) ? '需为数字' : '';
  const p25 = v => (!(v > 0)) ? '需 > 0' : '';
  if (st.step === 0) {
    g.appendChild(field('案例名(报告名/杆型)', inp.meta, 'name', 'text'));
    g.appendChild(field('项目地区(用于 1.1 首句)', inp.meta, 'region', 'text'));
    g.appendChild(field('基本风压 w0 (kN/m²)', inp.environment, 'w0', 'number', null, p25));
    g.appendChild(field('地面粗糙度', inp.environment, 'roughness', 'select', null, ['A', 'B', 'C', 'D']));
    g.appendChild(field('恒载分项系数 γG', inp.environment, 'gammaG', 'number', null, p25));
    g.appendChild(field('风分项系数 γQ', inp.environment, 'gammaQ', 'number', null, p25));
    g.appendChild(field('k/α1 取值行', inp.environment, 'kaBasis', 'select', null, ['高耸结构', '高层建筑']));
    card.appendChild(g);
    card.appendChild(h('p', { class: 'note', text: '说明：本步为环境参数；构件与设备几何在第 2 步以数组录入（支持任意段数立杆与任意根横臂）。' }));
  } else if (st.step === 1) {
    card.appendChild(tableEditor(card, inp.members.filter(m => m.kind === 'vsegment'), vOn, inp.members, { kind: 'vsegment' }));
    card.appendChild(tableEditor(card, inp.members.filter(m => m.kind === 'arm'), aOn, inp.members, { kind: 'arm' }));
  } else if (st.step === 2) {
    card.appendChild(tableEditor(card, inp.devices, dOn, inp.devices, {}));
  } else if (st.step === 3) {
    card.appendChild(tableEditor(card, inp.connections, cOn, inp.connections, {}));
    card.appendChild(h('p', { class: 'note', text: '连接副按构件挂接：boltMode=arm 用三对螺栓组式；base 用 X1..X7 位次式（D7/D8 待签字口径，见计算书签字栏）。' }));
  } else {
    const gg = h('div', { class: 'grid' });
    ['B', 'L', 'depth', 'fak', 'etaB', 'etaD', 'gammaBelow', 'gammaAbove', 'baseHeightM'].forEach(k => {
      const names = { B: '基底宽度 B (m)', L: '基底长度 L (m)', depth: '埋深 d (m)', fak: '地基承载力特征值 fak (kPa)', etaB: '宽度修正 ηb', etaD: '深度修正 ηd', gammaBelow: '底面以下土重度', gammaAbove: '底面以上土加权重度', baseHeightM: '基础台高度 (m)' };
      gg.appendChild(field(names[k], inp.ground, k, 'number'));
    });
    card.appendChild(gg);
    card.appendChild(h('h3', { text: '口径开关（默认= v2.2 冻结三件套；对照开关常驻可切）' }));
    const pg = h('div', { class: 'grid' });
    pg.appendChild(field('挠度线荷载口径', inp.policy, 'stiffnessLoadSource', 'select', null, ['withWidth', 'excel']));
    pg.appendChild(field('挠度求和方法', inp.policy, 'deflectionMethod', 'select', null, ['perSegment', 'independent']));
    pg.appendChild(field('容许挠度口径', inp.policy, 'deflectionAllow', 'select', null, ['total', 'mainPlusBase']));
    pg.appendChild(field('螺栓双重1.3', inp.policy, 'boltDouble13', 'select', null, ['both', 'single']));
    pg.appendChild(field('主杆强度引用', inp.policy, 'mainPoleStrengthRef', 'select', null, ['corrected', 'excelParity']));
    pg.appendChild(field('T1 高度基准', inp.policy, 't1Basis', 'select', null, ['segment', 'total']));
    card.appendChild(pg);
    card.appendChild(h('p', { class: 'note', text: 'armAmplification / 标准值口径等其余开关在保存的 policy 对象内透传；所有开关均计入 policyHash。' }));
  }
}
const vOn = [
  { k: 'key', t: '构件键' }, { k: 'role', t: '角色', s: ['基座', '主杆', '副杆', ''] },
  { k: 'parentKey', t: '父构件' }, { k: 'elevBottom', t: '底标高(m)', n: 1 }, { k: 'elevTop', t: '顶标高(m)', n: 1 },
  { k: 'shape', t: '形状', s: ['圆形', '十六边形', '十二边形', '八边形', '六边形', '四边形'] },
  { k: 'material', t: '材质', s: ['Q235', 'Q355', 'Q420', 'Q460', 'ASTM GR65', '硬质铝合金T5', '硬质铝合金T6'] },
  { k: 'dBottomMm', t: '下口径(mm)', n: 1 }, { k: 'dTopMm', t: '上口径(mm)', n: 1 }, { k: 'tMm', t: '壁厚(mm)', n: 1 },
  { k: 'muS', t: 'μs', n: 1 }, { k: 'angleDeg', t: '折角°', n: 1 }, { k: 'angleApply', t: '折角系数应用(1/0)', n: 1 }
];
const aOn = [
  { k: 'key', t: '臂名(键=类型名,重复自动加序号)' }, { k: 'parentKey', t: '挂接立杆段' }, { k: 'attachElev', t: '挂点标高(m)', n: 1 },
  { k: 'azimuthDeg', t: '方位角°', n: 1 }, { k: 'lengthMm', t: '臂长(mm)', n: 1 },
  { k: 'shape', t: '形状', s: ['圆形', '四边形', '八边形'] }, { k: 'material', t: '材质', s: ['Q235', 'Q355'] },
  { k: 'dBottomMm', t: '下口径(mm)', n: 1 }, { k: 'dTopMm', t: '上口径(mm)', n: 1 }, { k: 'tMm', t: '壁厚(mm)', n: 1 }
];
const dOn = [
  { k: 'key', t: '设备键' }, { k: 'hostMemberKey', t: '挂接构件' }, { k: 'stationElev', t: '标高(m)', n: 1 },
  { k: 'area', t: '迎风面积(m²)', n: 1 }, { k: 'weightKN', t: '自重(kN)', n: 1 }, { k: 'offsetM', t: '水平偏距(m)', n: 1 },
  { k: 'shape', t: '形状', s: ['不规则截面', '四边形', '八边形'] }, { k: 'muS', t: 'μs(可空)', n: 1 }
];
const cOn = [
  { k: 'key', t: '连接键' }, { k: 'memberKey', t: '所在构件' }, { k: 'boltMode', t: '连接类型', s: [['arm', '臂连接'], ['base', '基座连接']] },
  { k: 'n', t: '螺栓数', n: 1 }, { k: 'diaMm', t: '公称直径(mm)', n: 1 },
  { k: 'X', t: 'X1..X7 逗号分隔', x: 1 }, { k: 'tRealMm', t: '法兰实厚(mm)', n: 1 },
  { k: 'L', t: '布置径距 L(mm)', n: 1 }, { k: 'l', t: '内圈距 l(mm)', n: 1 }, { k: 'sectionKey', t: '截面键(可空)' }
];
function tableEditor(host, rows, cols, all, defaults) {
  var table = h('table', { class: 'rows' });
  var head = h('tr'); cols.forEach(function (c) { head.appendChild(h('th', { text: c.t })); }); head.appendChild(h('th', { text: '' }));
  table.appendChild(head);
  rows.forEach(function (row) {
    var tr = h('tr');
    cols.forEach(function (c) {
      var td = h('td');
      if (c.s) {
        var sel = h('select');
        c.s.forEach(function (v) { var val = Array.isArray(v) ? v[0] : v; var lab = Array.isArray(v) ? v[1] : v; var o = h('option', { text: lab }); o.value = val; if (String(row[c.k]) === val) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', function () { row[c.k] = sel.value; window.dispatchEvent(new Event('pole-diagram-refresh')); });
        td.appendChild(sel);
      } else {
        var input = h('input');
        input.type = c.n ? 'number' : 'text';
        input.value = c.x ? (row[c.k] || []).join(',') : (row[c.k] == null ? '' : row[c.k]);
        input.addEventListener('change', function () { row[c.k] = c.x ? input.value.split(',').map(Number).filter(Number.isFinite) : (c.n ? Number(input.value) : input.value); cascadeElev(all, row, c.k); window.dispatchEvent(new Event('pole-diagram-refresh')); });
        td.appendChild(input);
      }
      tr.appendChild(td);
    });
    var del = h('td'); var b = h('button', { class: 'btn warnb', text: '删' }); b.onclick = function () { var gi = all.indexOf(row); if (gi >= 0) all.splice(gi, 1); renderAfterDelete(); }; del.appendChild(b); tr.appendChild(del);
    table.appendChild(tr);
  });
  var addRow = h('p');
  if (defaults.kind === 'arm') {
    ['照明灯臂', '横臂', '小挑臂'].forEach(function (tp) {
      var ba = h('button', { class: 'btn', text: '+ ' + tp });
      ba.style.marginRight = '6px';
      ba.onclick = function () {
        var key = tp; var n2 = 1;
        while (all.some(function (r) { return r.key === key; })) { n2++; key = tp + n2; }
        var proto = { key: key, armType: tp, parentKey: (all[0] && all[0].parentKey) || '', attachElev: 0, azimuthDeg: 0, lengthMm: 2000, shape: '四边形', material: 'Q235', dTopMm: 120, dBottomMm: 120, tMm: 5 };
        all.push(proto); renderAfterDelete();
      };
      addRow.appendChild(ba);
    });
  } else {
    var b2 = h('button', { class: 'btn', text: '+ 增行' });
    b2.onclick = function () {
      var proto = Object.assign({ key: (defaults.kind === 'vsegment' ? '新立杆段' : 'x') + (all.length + 1) }, defaults);
      cols.forEach(function (c) { proto[c.k] = c.x ? [] : (c.n ? (c.k === 'diaMm' ? 30 : 0) : ''); });
      all.push(proto); renderAfterDelete();
    };
    addRow.appendChild(b2);
  }
  host.appendChild(table); host.appendChild(addRow);
  return table;
}
function renderAfterDelete() { window.dispatchEvent(new Event('pole-rerender')); }
// 立杆段标高级联：保持基座/主杆/副杆（及任意段数）连续，编辑一段自动衔接相邻段
export function cascadeElev(all, row, key) {
  if (!row || row.kind !== 'vsegment') return;
  if (key !== 'elevTop' && key !== 'elevBottom') return;
  var vs = all.filter(function (m) { return m.kind === 'vsegment'; }).sort(function (a, b) { return (Number(a.elevBottom) || 0) - (Number(b.elevBottom) || 0); });
  var i = vs.indexOf(row);
  if (key === 'elevTop' && i >= 0 && i < vs.length - 1) {
    vs[i + 1].elevBottom = row.elevTop;
  }
  if (key === 'elevBottom' && i > 0) {
    vs[i - 1].elevTop = row.elevBottom;
  }
}