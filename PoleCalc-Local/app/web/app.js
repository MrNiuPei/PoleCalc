// web/app.js — 应用外壳：登录/案例/向导/计算/主数据/分享/审计/自检（瘦客户端：仅提交输入并渲染服务端返回）
import { defaultInput, renderWizard, localValidate } from './form.js';
import { renderDiagram, renderPlan, renderIso } from './diagram.js';
import { renderResults } from './results.js';
let st = { input: defaultInput(), step: 0, caseId: null };
let viewMode = 'elev'; // F 项：默认立面（与 v1.6 及以前一致），平面/等轴测经按钮切换
const $ = (id) => document.getElementById(id);
const api = {
  base: '/api/v1/',
  async call(path, opts) {
    const r = await fetch(this.base + path, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } }, opts || {}));
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) { const e = new Error(j.message || ('HTTP ' + r.status)); e.code = j.code; throw e; }
    return j;
  },
  get(p) { return this.call(p); },
  post(p, body) { return this.call(p, { method: 'POST', body: JSON.stringify(body || {}) }); },
  put(p, body) { return this.call(p, { method: 'PUT', body: JSON.stringify(body || {}) }); },
  del(p) { return this.call(p, { method: 'DELETE' }); },
  toast(msg) { const d = document.createElement('div'); d.className = 'banner-warn'; d.style.cssText = 'position:fixed;right:18px;bottom:18px;max-width:60vw;z-index:9'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 5200); },
  showResult(res, caseId) { renderResults($('result'), res, api, caseId); const cv = st.canvas; if (cv) { if (viewMode === 'plan') renderPlan(cv, st.input); else if (viewMode === 'iso') renderIso(cv, st.input, res.checks); else renderDiagram(cv, st.input, res.checks); } }
};
async function boot() {
  const me = await api.get('auth/me');
  $('app').classList.remove('hidden');
  $('who').textContent = '本机 · ' + (me.user ? me.user.role : 'owner') + ' 存储:' + me.backend;
  loadFingerprint(); loadCases(); newCase();
}
function banner(msg, cls) { const b = $('banner'); b.innerHTML = ''; const d = document.createElement('div'); d.className = cls === 'err' ? 'banner-err' : 'banner-warn'; d.textContent = msg; b.appendChild(d); }
async function loadFingerprint() {
  try {
    const f = await api.get('engine/fingerprint');
    const fp = f.fingerprint;
    $('fp').textContent = 'node ' + fp.node + ' / v8 ' + fp.v8 + ' / install ' + fp.installId + ' / engine ' + fp.engineVersion;
    const bad = (f.verify && f.verify.results || []).filter(x => !x.ok && x.hard);
    const warn = (f.verify && f.verify.results || []).filter(x => !x.ok && !x.hard);
    if (f.readonly || bad.length) banner('红线自检未通过，当前只读模式：' + bad.map(x => x.name).join(','), 'err');
    else if (warn.length) banner('自检软告警：' + warn.map(x => x.name).join(','), 'warn');
  } catch (e) { }
}
async function loadCases() {
  const r = await api.get('cases');
  const ul = $('caseList'); ul.innerHTML = '';
  r.cases.forEach(c => {
    const li = document.createElement('li');
    const sp = document.createElement('span'); sp.textContent = '#' + c.id + ' ' + c.name; sp.style.flex = '1'; sp.style.overflow = 'hidden'; sp.style.textOverflow = 'ellipsis';
    li.appendChild(sp);
    const del = document.createElement('button'); del.textContent = '×'; del.title = '删除（软删，历史保留，可从回收站恢复）'; del.className = 'mini-del';
    del.onclick = async (ev) => {
      ev.stopPropagation();
      if (!confirm('删除案例 #' + c.id + ' ' + c.name + ' ？\n（软删除：计算历史完整保留，可在回收站恢复）')) return;
      try { await api.del('cases/' + c.id); if (st.caseId === c.id) newCase(); loadCases(); api.toast('已删除（回收站可恢复）'); } catch (e) { api.toast('删除失败：' + e.message); }
    };
    li.appendChild(del);
    if (c.id === st.caseId) li.className = 'on';
    li.onclick = () => openCase(c.id); ul.appendChild(li);
  });
}
async function trashPanel() {
  const r = await api.get('cases-trash');
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '回收站（软删除案例；revision 历史保留）'; card.appendChild(h3);
  if (!r.cases.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = '空。'; card.appendChild(p); }
  r.cases.forEach(c => {
    const div = document.createElement('div'); div.className = 'note'; div.textContent = '#' + c.id + ' ' + c.name;
    const rs = document.createElement('button'); rs.className = 'btn'; rs.textContent = '恢复';
    rs.onclick = async () => { await api.post('cases/' + c.id + '/restore', {}); trashPanel(); loadCases(); };
    const pu = document.createElement('button'); pu.className = 'btn warnb'; pu.textContent = '彻底删除'; pu.style.marginLeft = '6px';
    pu.onclick = async () => {
      if (!confirm('彻底删除案例 #' + c.id + '？\n将先从回收站导出归档（含全部计算历史）到 data/backups，再从库中物理删除。此操作不可在界面撤销。')) return;
      const echo = prompt('请输入案例号以确认（防误删）：', '');
      if (echo === null) return;
      try { const r = await api.del('cases/' + c.id + '/purge?confirm=' + encodeURIComponent(echo.trim())); api.toast('已彻底删除，归档：' + r.archive); trashPanel(); } catch (e) { api.toast('删除被拒：' + e.message); }
    };
    div.appendChild(rs); div.appendChild(pu); card.appendChild(div);
  });
  el.appendChild(card);
}
function newCase() { st = { input: defaultInput(), step: 0, caseId: null }; $('result').innerHTML = ''; drawWizard(); loadCases(); }
async function openCase(id) {
  const r = await api.get('cases/' + id);
  st = { input: r.case.input || defaultInput(), step: 0, caseId: id };
  drawWizard(); loadCases();
  const rv = await api.get('cases/' + id + '/revisions');
  if (rv.revisions.length) { const full = await api.get('cases/' + id + '/revisions/' + rv.revisions[rv.revisions.length - 1].no); api.showResult(full, id); }
}
async function templatesPanel() {
  const r = await api.get('templates');
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '杆型/灯具模板库（A 项）'; card.appendChild(h3);
  if (!r.templates.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = '暂无模板。案例结果区点「存为模板」保存完整输入（构件/设备/连接/基础/口径）。'; card.appendChild(p); }
  r.templates.forEach(t => {
    const div = document.createElement('div'); div.className = 'note';
    div.textContent = '#' + t.id + ' ' + t.name + ' · ' + (t.kind || 'pole') + ' · ' + (t.author || '');
    const use = document.createElement('button'); use.className = 'btn primary'; use.textContent = '用模板新建案例';
    use.onclick = async () => { const ir = await api.post('templates/' + t.id + '/instantiate', {}); loadCases(); openCase(ir.caseId); };
    const del = document.createElement('button'); del.className = 'btn warnb'; del.textContent = '删'; del.style.marginLeft = '6px';
    del.onclick = async () => { if (confirm('删除模板 #' + t.id + '？（模板非计算历史，可直接删）')) { await api.del('templates/' + t.id); templatesPanel(); } };
    div.appendChild(use); div.appendChild(del); card.appendChild(div);
  });
  el.appendChild(card);
}
function drawDiagramInto(canvas) {
  if (viewMode === 'plan') renderPlan(canvas, st.input);
  else if (viewMode === 'iso') renderIso(canvas, st.input, null);
  else renderDiagram(canvas, st.input, null);
}
function drawWizard() {
  const el = $('wizard'); el.innerHTML = '';
  const diag = document.createElement('div'); diag.className = 'card svgwrap'; diag.id = 'wizardDiagram';
  const seg = document.createElement('div'); seg.className = 'btnrow'; seg.style.marginBottom = '8px';
  [['立面', 'elev'], ['平面', 'plan'], ['等轴测', 'iso']].forEach(v => {
    const bb = document.createElement('button'); bb.className = 'btn' + (viewMode === v[1] ? ' primary' : ''); bb.textContent = v[0];
    bb.onclick = () => { viewMode = v[1]; drawWizard(); }; seg.appendChild(bb);
  });
  diag.appendChild(seg);
  const canvas = document.createElement('div'); diag.appendChild(canvas);
  el.appendChild(diag);
  st.canvas = canvas;
  const holder = document.createElement('div'); el.appendChild(holder);
  renderWizard(holder, st, api);
  drawDiagramInto(canvas);
  const errs = localValidate(st.input);
  if (errs.length) { const n = document.createElement('p'); n.className = 'note'; n.style.color = 'var(--warn)'; n.textContent = '域检查提示：' + errs.map(x => x[0] + ' ' + x[1]).join('；'); el.appendChild(n); }
  const btns = document.createElement('div'); btns.className = 'btnrow';
  const mk = (label, fn, cls) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = label; b.onclick = fn; btns.appendChild(b); };
  mk('保存案例', async () => {
    if (localValidate(st.input).length) { api.toast('域检查未过，详见黄色提示'); return; }
    if (st.caseId) await api.put('cases/' + st.caseId, { input: st.input });
    else { const r = await api.post('cases', { name: st.input.meta.name, input: st.input }); st.caseId = r.caseId; }
    api.toast('已保存 case#' + st.caseId); loadCases();
  });
  mk('计算并存档', async () => {
    if (localValidate(st.input).length) { api.toast('域检查未过'); return; }
    let r;
    if (st.caseId) r = await api.post('cases/' + st.caseId + '/calculate', { input: st.input, codeTableSnapshotId: st.input.codeTableSnapshotId || undefined });
    else r = await api.post('calculate', { input: st.input });
    if (r.caseId) st.caseId = r.caseId;
    api.lastInput = JSON.parse(JSON.stringify(st.input));
    api.showResult(r, st.caseId); loadCases();
  }, 'primary');
  mk('无状态试算', async () => {
    if (localValidate(st.input).length) { api.toast('域检查未过'); return; }
    const r = await api.post('calculate', { input: st.input });
    api.showResult(r, null);
  });
  el.appendChild(btns);
}
async function tablesPanel() {
  const r = await api.get('code-tables/snapshots');
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '数表快照（draft→review→published；published 不可变；当前已发布：' + r.current + '）'; card.appendChild(h3);
  const tb = document.createElement('table'); tb.className = 'rows';
  const head = document.createElement('tr');
  ['id', '状态', '作者', 'hash', '说明'].forEach(x => { const th = document.createElement('th'); th.textContent = x; head.appendChild(th); });
  const th2 = document.createElement('th'); th2.textContent = '操作'; head.appendChild(th2); tb.appendChild(head);
  r.snapshots.forEach(s => {
    const tr = document.createElement('tr');
    [s.id, s.status, s.author || '', String(s.content_hash || '').slice(0, 10), s.note || ''].forEach(v => { const td = document.createElement('td'); td.textContent = String(v); tr.appendChild(td); });
    const td = document.createElement('td');
    if (s.status === 'draft') {
      const b1 = document.createElement('button'); b1.className = 'btn'; b1.textContent = '改值'; b1.onclick = () => editSnapshot(s.id); td.appendChild(b1);
      const b2 = document.createElement('button'); b2.className = 'btn primary'; b2.textContent = '发布';
      b2.onclick = async () => {
        try {
          const ip = await api.post('code-tables/snapshots/' + s.id + '/impact-preview', {});
          api.toast('影响预览：判定翻转 ' + ip.flips.length + ' 例');
          await api.post('code-tables/snapshots/' + s.id + '/publish', { selfPublish: true, note: s.note });
          tablesPanel();
        } catch (e) { api.toast('发布被拒：' + e.message); }
      };
      td.appendChild(b2);
    }
    tr.appendChild(td); tb.appendChild(tr);
  });
  card.appendChild(tb);
  const add = document.createElement('button'); add.className = 'btn'; add.textContent = '+ 新建草稿';
  add.onclick = async () => { try { await api.post('code-tables/snapshots', {}); tablesPanel(); } catch (e) { api.toast(e.message); } };
  card.appendChild(add);
  const note = document.createElement('p'); note.className = 'note'; note.textContent = '发布后仅影响新计算；历史案例锁原快照，可用重算（按历史/按当前）对照。';
  card.appendChild(note);
  el.appendChild(card);
}
async function editSnapshot(id) {
  const r = await api.get('code-tables/snapshots/' + id);
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '编辑草稿 ' + id; card.appendChild(h3);
  const sel = document.createElement('select');
  Object.keys(r.snapshot.data.tables).forEach(k => { const o = document.createElement('option'); o.textContent = k; o.value = k; sel.appendChild(o); });
  const info = document.createElement('pre'); info.className = 'note';
  const show = () => { info.textContent = JSON.stringify(r.snapshot.data.tables[sel.value], null, 1); };
  sel.onchange = show; show();
  const inp = document.createElement('input'); inp.style.width = '100%'; inp.placeholder = 'patch JSON 数组：[{tableKey,rowIndex,colIndex,value}] 或 [{tableKey,mapKey,value}]';
  const save = document.createElement('button'); save.className = 'btn primary'; save.textContent = '保存草稿修改';
  save.onclick = async () => { try { await api.put('code-tables/snapshots/' + id + '/items', { patch: JSON.parse(inp.value || '[]') }); api.toast('草稿已保存'); editSnapshot(id); } catch (e) { api.toast(e.message); } };
  card.appendChild(sel); card.appendChild(info); card.appendChild(inp); card.appendChild(save);
  el.appendChild(card);
}
async function sharePanel() {
  const r = await api.get('share-links');
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '分享链接（默认折叠公式；授权展开=落审计）'; card.appendChild(h3);
  if (!r.links.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = '暂无链接。在结果区点「分享链接」创建。'; card.appendChild(p); }
  r.links.forEach(l => {
    const div = document.createElement('div'); div.className = 'note';
    div.textContent = '案例' + l.case_id + ' · 到期 ' + new Date(l.expires).toLocaleDateString() + ' · 访问 ' + l.views + (l.revoked ? ' · 已撤销' : '');
    const ce = document.createElement('button'); ce.className = 'btn'; ce.textContent = '复制链接';
    ce.onclick = () => { const u = location.origin + '/share/' + l.token; if (navigator.clipboard) navigator.clipboard.writeText(u); api.toast(u); };
    const ex = document.createElement('button'); ex.className = 'btn'; ex.textContent = '授权展开';
    ex.onclick = async () => { try { await api.post('share-links/' + l.token + '/expand', {}); api.toast('已授权展开（落审计）'); } catch (e) { api.toast(e.message); } };
    const rv = document.createElement('button'); rv.className = 'btn warnb'; rv.textContent = '撤销';
    rv.onclick = async () => { await api.del('share-links/' + l.token); sharePanel(); };
    div.appendChild(ce); div.appendChild(ex); div.appendChild(rv); card.appendChild(div);
  });
  el.appendChild(card);
}
async function auditPanel() {
  const r = await api.get('audit');
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '审计（追加式，库级禁改禁删）'; card.appendChild(h3);
  const pre = document.createElement('pre'); pre.className = 'note';
  pre.textContent = r.entries.map(e => e.at + ' ' + (e.actor || '-') + ' ' + e.action + ' ' + (e.target || '') + (e.afterHash ? ' [' + String(e.afterHash).slice(0, 8) + ']' : '')).join('\n');
  card.appendChild(pre);
  el.appendChild(card);
}
async function verifyPanel() {
  api.toast('红线自检执行中…');
  const f = await api.get('engine/fingerprint');
  const v = f.verify || {};
  const el = $('result'); el.innerHTML = '';
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = '红线自证结果（无 CI 方案）'; card.appendChild(h3);
  (v.results || []).forEach(x => { const d = document.createElement('div'); d.className = 'note'; d.textContent = (x.ok ? 'PASS' : (x.hard ? 'FAIL' : 'WARN')) + ' · ' + x.name + ' · ' + (x.detail || ''); card.appendChild(d); });
  if (!v.results) { const d = document.createElement('div'); d.className = 'note'; d.textContent = '启动时以 verify:soft 运行；结果仅存内存，完整报告见 data/logs。'; card.appendChild(d); }
  el.appendChild(card);
}
$('btnNew').onclick = newCase;
$('btnTables').onclick = tablesPanel;
$('btnShare').onclick = sharePanel;
$('btnAudit').onclick = auditPanel;
$('btnTrash').onclick = trashPanel;
$('btnTpl').onclick = templatesPanel;
$('btnVerify').onclick = verifyPanel;
window.addEventListener('pole-rerender', () => drawWizard());
window.addEventListener('pole-diagram-refresh', function () { if (st.canvas) drawDiagramInto(st.canvas); });
boot().catch(function (e) { document.body.insertAdjacentHTML('afterbegin', '<div class="banner-err" style="margin:20px">初始化失败：' + e.message + '</div>'); });