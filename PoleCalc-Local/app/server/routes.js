// server/routes.js — API 装配（§3.2 路由表；鉴权→角色→计算→追加 revision→序列化阶段裁剪）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouter, send } from './router.js';
import { projectCase, disclosureForRole } from './disclosure.js';
import { computeCase, saveCaseAndCompute, recompute, compareRevisions, impactPreview, runtimeFingerprint, computeSixTuple } from '../app/usecases.js';
import { detectTopology } from '../app/topology.js';
import { createDraft, editDraftItem, transition, diffSnapshots } from '../tables/manager.js';
import { packPole, unpackPole } from '../adapters/polepack.js';
import { importWorkbook, importDumpText } from '../adapters/excelimport.js';
import { renderReportHtml } from '../adapters/report.js';
import { exportDxf } from '../adapters/dxf.js';
import { buildXlsx } from '../adapters/xlsx.js';
import { hashPassword, verifyPassword, newToken, IDLE_MS, ABS_MS, roleAtLeast } from '../data/auth.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(HERE, '..', 'web');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
function getCookie(req, name) { var h = req.headers.cookie || ''; var m = new RegExp('(?:^|; )' + name + '=([^;]+)').exec(h); return m ? m[1] : null; }
function auth(ctx) {
  var tok = getCookie(ctx.req, 'POLESID');
  var sess = tok && ctx.store.getSession(tok);
  var user = sess && ctx.store.getUser(sess.name);
  if (user) return { name: user.name, role: user.role };
  // P-Local 信任模式（v1.1，按 MrNiu 要求去除登录页）：本机访问默认 owner；
  // 分享链接为匿名访问，走链接自身的折叠语义，不享受该回退（见 /share 路由）。
  // 诚实边界不变（§D-13.2）：口令本来就不防本机使用者；集中共享需求出现时切 P-Team 再启用 /auth。
  return { name: 'local', role: 'owner' };
}
function need(ctx, min) { var u = auth(ctx); if (!u) { var e = new Error('未登录'); e.code = 'E_UNAUTHORIZED'; throw e; } u.min = min; if (!roleAtLeast(u.role, min)) { var e2 = new Error('角色权限不足（需 ' + min + '）'); e2.code = 'E_UNAUTHORIZED'; e2.status = 403; throw e2; } return u; }
function readonlyGuard(ctx) { if (ctx.readonly) { var e = new Error('红线自检未通过，服务处于只读模式（§7.3）'); e.code = 'E_DOMAIN'; e.status = 503; throw e; } }
export function buildRouter(ctx) {
  var r = createRouter();
  // ---- 认证 ----
  r.get('/api/v1/auth/me', function (c) { var u = auth(c); var users = c.store.listUsers(); return { ok: true, user: u, needsSetup: users.length === 0, backend: c.store.backend }; });
  r.post('/api/v1/auth/setup', function (c) {
    if (c.store.listUsers().length > 0) { var e = new Error('已初始化'); e.code = 'E_DOMAIN'; e.status = 409; throw e; }
    var b = c.req.body || {}; if (!b.password || String(b.password).length < 6) { var e2 = new Error('口令至少 6 位'); e2.code = 'E_VALIDATION'; throw e2; }
    var hp = hashPassword(String(b.password));
    c.store.createUser(String(b.name || 'owner'), 'owner', hp.ph, hp.salt);
    c.store.auditAppend({ actor: 'owner', action: 'auth.setup', target: 'system' });
    return login(c, String(b.name || 'owner'), String(b.password));
  });
  r.post('/api/v1/auth/login', function (c) { var b = c.req.body || {}; return login(c, String(b.name || 'owner'), String(b.password || '')); });
  function login(c, name, pw) {
    var u = c.store.getUser(name);
    if (!u || !verifyPassword(pw, u.salt, u.ph)) { c.store.auditAppend({ actor: name, action: 'auth.fail', target: 'login' }); var e = new Error('口令或用户不正确'); e.code = 'E_UNAUTHORIZED'; throw e; }
    var tok = newToken(); c.store.putSession(tok, name, IDLE_MS, ABS_MS);
    c.res.setHeader('Set-Cookie', 'POLESID=' + tok + '; HttpOnly; SameSite=Lax; Path=/');
    c.store.auditAppend({ actor: name, action: 'auth.ok', target: 'login', role: u.role });
    return { ok: true, user: { name: name, role: u.role } };
  }
  r.post('/api/v1/auth/logout', function (c) { var tok = getCookie(c.req, 'POLESID'); if (tok) c.store.delSession(tok); c.res.setHeader('Set-Cookie', 'POLESID=; HttpOnly; Max-Age=0; Path=/'); return { ok: true }; });
  // ---- 案例 ----
  r.get('/api/v1/cases', function (c) { need(c, 'viewer'); return { ok: true, cases: c.store.listCases() }; });
  r.del('/api/v1/cases/:id', function (c) {
    readonlyGuard(c); var u = need(c, 'editor');
    var res = c.store.softDeleteCase(Number(c.params.id), u.name);
    return Object.assign({ ok: true }, res);
  });
  r.del('/api/v1/cases/:id/purge', function (c) {
    readonlyGuard(c); var u = need(c, 'reviewer');
    var res = c.store.purgeCase(Number(c.params.id), u.name, (c.req.body && c.req.body.confirm) || c.query.get('confirm'));
    return Object.assign({ ok: true }, res);
  });
  r.get('/api/v1/cases-trash', function (c) { need(c, 'viewer'); return { ok: true, cases: c.store.listCases(true).filter(function (x) { return x.deleted; }) }; });
  r.post('/api/v1/cases/:id/restore', function (c) { readonlyGuard(c); var u = need(c, 'editor'); return Object.assign({ ok: true }, c.store.restoreCase(Number(c.params.id), u.name)); });
  r.post('/api/v1/cases', function (c) {
    readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body || {};
    var id = c.store.createCase(String(b.name || '未命名案例'), b.input || b, u.name);
    return { ok: true, caseId: id };
  });
  r.put('/api/v1/cases/:id', function (c) {
    readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body || {};
    c.store.updateCase(Number(c.params.id), b.input || b, u.name, b.expectHead);
    return { ok: true };
  });
  r.get('/api/v1/cases/:id', function (c) { need(c, 'viewer'); var row = c.store.getCase(Number(c.params.id)); if (!row) { var e = new Error('不存在'); e.code = 'E_NOT_FOUND'; throw e; } return { ok: true, case: { id: row.id, name: row.name, head: row.head, input: row.input ? JSON.parse(row.input) : null }, revisions: c.store.listRevisions(row.id).map(function (rv) { return { no: rv.no, actor: rv.actor, at: rv.at, resultHash: rv.result.resultHash }; }) }; });
  r.post('/api/v1/cases/:id/calculate', function (c) {
    readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body || {};
    var row = c.store.getCase(Number(c.params.id)); if (!row) { var e = new Error('不存在'); e.code = 'E_NOT_FOUND'; throw e; }
    var input = b.input || JSON.parse(row.input);
    var res = computeCase(c.store, input, { snapshotId: b.codeTableSnapshotId, policy: b.policy, actor: u.name });
    res.input = input;
    var no = c.store.appendRevision(row.id, res, u.name);
    res.revisionNo = no;
    return Object.assign({ ok: true, caseId: row.id, revisionNo: no }, projectCase(res, disclosureForRole(u.role)));
  });
  r.post('/api/v1/calculate', function (c) {
    readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body || {};
    var res = computeCase(c.store, b.input || b, { snapshotId: b.codeTableSnapshotId, policy: b.policy, actor: u.name });
    return Object.assign({ ok: true, stateless: true }, projectCase(res, disclosureForRole(u.role)));
  });
  r.get('/api/v1/cases/:id/revisions', function (c) { need(c, 'viewer'); var u = auth(c); var rv = c.store.listRevisions(Number(c.params.id)); return { ok: true, revisions: rv.map(function (x) { return { no: x.no, actor: x.actor, at: x.at, six: x.result.six, resultHash: x.result.resultHash, summary: x.result.checks.map(function (k) { return { id: k.id, verdict: k.verdict, value: k.value, allow: k.allow }; }) }; }) }; });
  r.get('/api/v1/cases/:id/revisions/:no', function (c) { need(c, 'viewer'); var u = auth(c); var rv = c.store.listRevisions(Number(c.params.id)).find(function (x) { return x.no === Number(c.params.no); }); if (!rv) { var e = new Error('无该 revision'); e.code = 'E_NOT_FOUND'; throw e; } var snap = c.store.getSnapshot(rv.result.snapshotId); return Object.assign({ ok: true, no: rv.no }, projectCase(rv.result, disclosureForRole(u.role)), { snapshotLabel: snap ? snap.snapshotId + '（' + snap.status + '）' : '' }); });
  r.post('/api/v1/compare', function (c) { need(c, 'viewer'); var b = c.req.body || {}; return Object.assign({ ok: true }, compareRevisions(c.store, Number(b.caseId), Number(b.a), Number(b.b))); });
  r.post('/api/v1/cases/:id/recompute', function (c) { readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body || {}; var res = recompute(c.store, Number(c.params.id), { at: b.at || 'historical', actor: u.name }); res.input = null; return Object.assign({ ok: true }, projectCase(res, disclosureForRole(u.role))); });
  // ---- .pole 导入导出 ----
  r.get('/api/v1/cases/:id/pole', function (c) {
    need(c, 'viewer'); var u = auth(c);
    var pack = packPole(c.store, Number(c.params.id), null, { disclosure: disclosureForRole(u.role), actor: u.name });
    return { __raw: true, status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename=case-' + c.params.id + '.pole.json' }, body: JSON.stringify(pack, null, 1) };
  });
  r.post('/api/v1/import', function (c) { readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body; var pack = typeof b === 'string' ? JSON.parse(b) : b; return Object.assign({ ok: true }, unpackPole(c.store, pack, { actor: u.name })); });
  r.post('/api/v1/import/xlsx', function (c) { readonlyGuard(c); need(c, 'editor'); return importWorkbook(Buffer.from((c.req.body && c.req.body.base64) || '', 'base64')).then(function () { return { ok: true }; }); });
  // ---- 数表快照 ----
  r.get('/api/v1/code-tables/snapshots', function (c) { need(c, 'viewer'); return { ok: true, snapshots: c.store.listSnapshots(), current: c.store.currentPublishedSnapshotId() }; });
  r.get('/api/v1/code-tables/snapshots/:id', function (c) { need(c, 'viewer'); var s = c.store.getSnapshot(c.params.id); if (!s) { var e = new Error('快照不存在'); e.code = 'E_SNAPSHOT_NOT_FOUND'; throw e; } return { ok: true, snapshot: s }; });
  r.post('/api/v1/code-tables/snapshots', function (c) { readonlyGuard(c); var u = need(c, 'tablePublisher'); var b = c.req.body || {}; return Object.assign({ ok: true }, { snapshot: createDraft(c.store, b.base || c.store.currentPublishedSnapshotId(), u.name, b.note || '') }); });
  r.put('/api/v1/code-tables/snapshots/:id/items', function (c) { readonlyGuard(c); var u = need(c, 'tablePublisher'); var b = c.req.body || {}; return Object.assign({ ok: true }, { snapshot: editDraftItem(c.store, c.params.id, b.patch || [], u.name) }); });
  r.post('/api/v1/code-tables/snapshots/:id/publish', function (c) {
    readonlyGuard(c); var u = need(c, 'tablePublisher'); var b = c.req.body || {};
    if (!b.selfPublish && !b.secondSigner) { var e = new Error('发布需第二人会签或显式 selfPublish（Q-G）'); e.code = 'E_DOMAIN'; throw e; }
    transition(c.store, c.params.id, 'review', u.name);
    var s = transition(c.store, c.params.id, 'published', u.name, { selfPublish: !!b.selfPublish, secondSigner: b.secondSigner, note: b.note });
    return { ok: true, snapshot: s };
  });
  r.get('/api/v1/code-tables/snapshots/:id/diff', function (c) { need(c, 'viewer'); var base = c.query.get('base') || (c.store.getSnapshot(c.params.id) || {}).base; var a = c.store.getSnapshot(base), b2 = c.store.getSnapshot(c.params.id); if (!a || !b2) { var e = new Error('快照不存在'); e.code = 'E_SNAPSHOT_NOT_FOUND'; throw e; } return Object.assign({ ok: true }, diffSnapshots(a, b2)); });
  r.post('/api/v1/code-tables/snapshots/:id/impact-preview', function (c) { need(c, 'reviewer'); return Object.assign({ ok: true }, impactPreview(c.store, c.params.id)); });
  // ---- 引擎指纹 / 健康 ----
  r.get('/api/v1/engine/fingerprint', function (c) { var fp = runtimeFingerprint(); fp.installId = c.store.installId(); return { ok: true, fingerprint: { engineVersion: c.store.engineVersion, schemaVersion: 'polecalc-1.0', node: fp.node, v8: fp.v8, arch: fp.arch, platform: fp.platform, host: fp.host, installId: fp.installId }, verify: ctx.verifyResult || null, readonly: !!ctx.readonly }; });
  r.get('/api/v1/health', function (c) { return { ok: true, backend: c.store.backend, uptime: Math.round(process.uptime()) }; });
  // ---- 分享链接 ----
  r.post('/api/v1/share-links', function (c) {
    var u = need(c, 'reviewer'); var b = c.req.body || {};
    var tok = newToken();
    c.store.createShareLink({ token: tok, caseId: Number(b.caseId), revNo: Number(b.revNo || 0) || null, disclosure: b.disclosure === 'full' ? 'full' : 'folded', expires: Date.now() + (Number(b.days || 30) * 86400000), maxViews: Number(b.maxViews || 0), createdBy: u.name, expanded: false });
    return { ok: true, token: tok, url: '/share/' + tok };
  });
  r.get('/api/v1/share-links', function (c) { need(c, 'reviewer'); return { ok: true, links: c.store.listShareLinks() }; });
  r.post('/api/v1/share-links/:token/expand', function (c) { var u = need(c, 'reviewer'); c.store.grantExpand(c.params.token, u.name); return { ok: true }; });
  r.del('/api/v1/share-links/:token', function (c) { var u = need(c, 'reviewer'); c.store.revokeShareLink(c.params.token, u.name); return { ok: true }; });
  r.get('/share/:token', function (c) {
    var link = c.store.getShareLink(c.params.token);
    if (!link || link.revoked) { var e = new Error('链接无效或已撤销'); e.code = 'E_NOT_FOUND'; e.status = 404; throw e; }
    if (link.expires < Date.now()) { var e2 = new Error('链接已过期'); e2.code = 'E_NOT_FOUND'; e2.status = 410; throw e2; }
    if (link.max_views && link.views >= link.max_views) { var e3 = new Error('访问次数用尽'); e3.code = 'E_NOT_FOUND'; e3.status = 410; throw e3; }
    c.store.touchShareLink(c.params.token);
    var caseRow = c.store.getCase(link.case_id); var rv = c.store.listRevisions(link.case_id).find(function (x) { return x.no === link.rev_no; }) || c.store.latestRevision(link.case_id);
    if (!rv) { var e4 = new Error('无计算结果'); e4.code = 'E_NOT_FOUND'; e4.status = 404; throw e4; }
    var mode = link.expanded ? 'full' : 'folded';
    var snap = c.store.getSnapshot(rv.result.snapshotId);
    var html = renderReportHtml({ id: caseRow.id, name: caseRow.name }, rv.result, { disclosure: mode, snapshotLabel: snap ? snap.snapshotId : '', profile: rv.result.topology && rv.result.topology.legacy ? 'legacy' : 'generic', input: rv.input || (caseRow.input ? JSON.parse(caseRow.input) : {}) });
    return { __raw: true, status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: html };
  });
  // ---- 模板库（A 项） ----
  r.get('/api/v1/templates', function (c) { need(c, 'viewer'); return { ok: true, templates: c.store.listTemplates() }; });
  r.post('/api/v1/templates', function (c) {
    readonlyGuard(c); var u = need(c, 'editor'); var b = c.req.body || {};
    var id = c.store.createTemplate(String(b.name || '未命名模板'), b.kind || 'pole', b.data || {}, u.name);
    return { ok: true, id: id };
  });
  r.post('/api/v1/templates/:id/instantiate', function (c) { readonlyGuard(c); var u = need(c, 'editor'); return Object.assign({ ok: true }, c.store.instantiateTemplate(Number(c.params.id), u.name)); });
  r.del('/api/v1/templates/:id', function (c) { readonlyGuard(c); var u = need(c, 'reviewer'); c.store.deleteTemplate(Number(c.params.id), u.name); return { ok: true }; });
  // ---- 报告 ----
  r.get('/api/v1/cases/:id/report.html', function (c) {
    need(c, 'viewer'); var u = auth(c);
    var caseRow = c.store.getCase(Number(c.params.id)); var rv = c.store.latestRevision(caseRow.id);
    if (!rv) { var e = new Error('先计算再导出'); e.code = 'E_NOT_FOUND'; throw e; }
    var snap = c.store.getSnapshot(rv.result.snapshotId);
    var html = renderReportHtml({ id: caseRow.id, name: caseRow.name }, rv.result, { disclosure: disclosureForRole(u.role), snapshotLabel: snap ? snap.snapshotId : '', profile: rv.result.topology && rv.result.topology.legacy ? 'legacy' : 'generic', input: rv.input || (caseRow.input ? JSON.parse(caseRow.input) : {}) });
    c.store.putReport({ caseId: caseRow.id, revNo: rv.no, fmt: 'html', actor: u.name, sha: rv.result.resultHash, size: html.length });
    c.store.auditAppend({ actor: u.name, action: 'report.render', target: 'case:' + caseRow.id + '#' + rv.no });
    return { __raw: true, status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: html };
  });
  r.get('/api/v1/cases/:id/report.xlsx', function (c) {
    need(c, 'viewer');
    var caseRow = c.store.getCase(Number(c.params.id)); var rv = c.store.latestRevision(caseRow.id);
    if (!rv) { var e = new Error('先计算再导出'); e.code = 'E_NOT_FOUND'; throw e; }
    var buf = buildXlsx({ id: caseRow.id, name: caseRow.name }, rv.result, rv.input);
    c.res.writeHead(200, { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename=report-' + caseRow.id + '.xlsx', 'Content-Length': buf.length });
    c.res.end(buf);
    return undefined;
  });
  r.get('/api/v1/cases/:id/dxf', function (c) {
    need(c, 'viewer');
    var caseRow = c.store.getCase(Number(c.params.id)); var rv = c.store.latestRevision(caseRow.id);
    if (!rv) { var e = new Error('先计算再导出'); e.code = 'E_NOT_FOUND'; throw e; }
    var d = exportDxf(rv.input || JSON.parse(caseRow.input), rv.result);
    return { __raw: true, status: 200, headers: { 'Content-Type': 'application/dxf', 'Content-Disposition': 'attachment; filename=pole-' + caseRow.id + '.dxf' }, body: d };
  });
  r.get('/api/v1/cases/:id/report.data.json', function (c) { need(c, 'viewer'); var u = auth(c); var rv = c.store.latestRevision(Number(c.params.id)); if (!rv) { var e = new Error('无结果'); e.code = 'E_NOT_FOUND'; throw e; } return Object.assign({ ok: true }, projectCase(rv.result, disclosureForRole(u.role))); });
  // ---- 审计 ----
  r.get('/api/v1/audit', function (c) { need(c, 'reviewer'); return { ok: true, entries: c.store.auditList(200) }; });
  // ---- 本地管理 ----
  r.post('/api/v1/local/shutdown', function (c) {
    var tok = c.req.headers['x-shutdown-token'];
    var byToken = tok && c.ctxShared && tok === c.ctxShared;
    if (!byToken) {
      var ownerOk = false;
      try { need(c, 'owner'); ownerOk = true; } catch (e) { }
      if (!ownerOk) { var e2 = new Error('需要 owner 会话或本机 shutdown token'); e2.code = 'E_UNAUTHORIZED'; throw e2; }
    }
    c.store.auditAppend({ actor: 'local', action: 'server.shutdown', target: 'self' });
    setTimeout(function () { process.exit(0); }, 200);
    return { ok: true, bye: true };
  });
  r.post('/api/v1/local/backup', function (c) { need(c, 'owner'); return Object.assign({ ok: true }, c.store.backupNow()); });
  // ---- 静态资源（L2 web，不含公式；红线2 扫描对象） ----
  r.get('/', function (c) { return serveStatic(c, 'index.html'); });
  r.get('/:file', function (c) { return serveStatic(c, c.params.file); });
  function serveStatic(c, name) {
    if (!name || name.indexOf('..') >= 0 || /[\\]/.test(name)) { c.res.writeHead(400); return c.res.end('bad path'); }
    var p = path.join(WEB_DIR, name);
    if (!fs.existsSync(p)) { c.res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return c.res.end('404'); }
    var ext = path.extname(p);
    c.res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    c.res.end(fs.readFileSync(p));
    return undefined;
  }
  return r;
}