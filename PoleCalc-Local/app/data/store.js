// L4 data/store.js — 主数据仓储：node:sqlite(WAL) 主方言，JSON 追加式回退；audit 只追加（触发器/等价约束）；published 快照不可变
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { jcsHash } from '../app/jcs.js';
let sqliteMod = null;
try { sqliteMod = (await import('node:sqlite')).default || (await import('node:sqlite')); } catch { sqliteMod = null; }
export async function openStore(dataDir, opts = {}) {
  fs.mkdirSync(path.join(dataDir, 'backups'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'files'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'locks'), { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'logs'), { recursive: true });
  if (sqliteMod && !opts.forceJson) { try { return new SqliteStore(dataDir); } catch (e) { if (opts.strict) throw e; } }
  return new JsonStore(dataDir);
}
class SqliteStore {
  constructor(dir) {
    this.backend = 'sqlite'; this.dir = dir; this.engineVersion = '1.0.0';
    const { DatabaseSync } = sqliteMod;
    this.db = new DatabaseSync(path.join(dir, 'pole.db'));
    this.db.exec('PRAGMA journal_mode=WAL;');
    this.db.exec([
      'CREATE TABLE IF NOT EXISTS user(name TEXT PRIMARY KEY, role TEXT, ph TEXT, salt TEXT, created TEXT);',
      'CREATE TABLE IF NOT EXISTS session(token TEXT PRIMARY KEY, name TEXT, idle_exp INTEGER, abs_exp INTEGER, created TEXT);',
      'CREATE TABLE IF NOT EXISTS cases(id INTEGER PRIMARY KEY, name TEXT, actor TEXT, created TEXT, head INTEGER DEFAULT 0, input TEXT, locked_by TEXT, lock_exp INTEGER);',
      'CREATE TABLE IF NOT EXISTS case_revision(id INTEGER PRIMARY KEY, case_id INTEGER, no INTEGER, actor TEXT, at TEXT, input TEXT, result TEXT, result_hash TEXT, snapshot_id TEXT, UNIQUE(case_id, no));',
      'CREATE TABLE IF NOT EXISTS code_table_snapshot(id TEXT PRIMARY KEY, status TEXT, base TEXT, author TEXT, reviewer TEXT, note TEXT, created TEXT, published TEXT, content_hash TEXT, data TEXT);',
      'CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT, actor TEXT, role TEXT, action TEXT, target TEXT, before_hash TEXT, after_hash TEXT, ref TEXT);',
      'CREATE TRIGGER IF NOT EXISTS audit_no_upd BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,\'audit is append-only\'); END;',
      'CREATE TRIGGER IF NOT EXISTS audit_no_del BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,\'audit is append-only\'); END;',
      'CREATE TABLE IF NOT EXISTS share_link(token TEXT PRIMARY KEY, case_id INTEGER, rev_no INTEGER, disclosure TEXT, expires INTEGER, max_views INTEGER, views INTEGER DEFAULT 0, created_by TEXT, revoked INTEGER DEFAULT 0, expanded INTEGER DEFAULT 0);',
      'CREATE TABLE IF NOT EXISTS report_archive(id INTEGER PRIMARY KEY, case_id INTEGER, rev_no INTEGER, fmt TEXT, at TEXT, actor TEXT, sha TEXT, size INTEGER);',
      'CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);'
      ,
      'CREATE TABLE IF NOT EXISTS pole_template(id INTEGER PRIMARY KEY, name TEXT, kind TEXT, data TEXT, author TEXT, created TEXT)'
    ].join('\n'));
    this.db.exec('CREATE TRIGGER IF NOT EXISTS snap_no_hash_upd BEFORE UPDATE ON code_table_snapshot WHEN old.status=\'published\' AND new.content_hash != old.content_hash BEGIN SELECT RAISE(ABORT,\'published snapshot immutable\'); END;');
    this.db.exec('CREATE TRIGGER IF NOT EXISTS snap_no_del BEFORE DELETE ON code_table_snapshot WHEN old.status=\'published\' BEGIN SELECT RAISE(ABORT,\'published snapshot immutable\'); END;');
    try { this.db.prepare('SELECT deleted FROM cases LIMIT 1').get(); } catch (e0) { this.db.exec('ALTER TABLE cases ADD COLUMN deleted INTEGER DEFAULT 0'); }
  if (!this.kvGet('installId')) this.kvSet('installId', jcsHash(Date.now() + ':' + Math.random()).slice(0, 16));
  }
  kvGet(k) { const r = this.db.prepare('SELECT v FROM kv WHERE k=?').get(k); return r ? r.v : null; }
  kvSet(k, v) { this.db.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v); }
  installId() { return this.kvGet('installId'); }
  // ---- users/sessions ----
  createUser(name, role, ph, salt) { this.db.prepare('INSERT INTO user(name,role,ph,salt,created) VALUES(?,?,?,?,?)').run(name, role, ph, salt, new Date().toISOString()); }
  getUser(name) { return this.db.prepare('SELECT * FROM user WHERE name=?').get(name) || null; }
  listUsers() { return this.db.prepare('SELECT name, role, created FROM user').all(); }
  updateUserPass(name, ph, salt) { this.db.prepare('UPDATE user SET ph=?, salt=? WHERE name=?').run(ph, salt, name); this.db.prepare('DELETE FROM session WHERE name=?').run(name); }
  putSession(tok, name, idleMs, absMs) { const now = Date.now(); this.db.prepare('INSERT INTO session(token,name,idle_exp,abs_exp,created) VALUES(?,?,?,?,?)').run(tok, name, now + idleMs, now + absMs, new Date().toISOString()); }
  getSession(tok) { const s = this.db.prepare('SELECT * FROM session WHERE token=?').get(tok); if (!s) return null; const now = Date.now(); if (s.idle_exp < now || s.abs_exp < now) { this.delSession(tok); return null; } this.db.prepare('UPDATE session SET idle_exp=? WHERE token=?').run(now + 30 * 60000, tok); return s; }
  delSession(tok) { this.db.prepare('DELETE FROM session WHERE token=?').run(tok); }
  // ---- cases/revisions（追加式） ----
  createCase(name, input, actor) { const st = this.db.prepare('INSERT INTO cases(name,actor,created,input,head) VALUES(?,?,?,?,0)').run(name, actor, new Date().toISOString(), JSON.stringify(input)); this.auditAppend({ actor, action: 'case.create', target: 'case:' + st.lastInsertRowid }); return Number(st.lastInsertRowid); }
  updateCase(caseId, input, actor, expectHead) {
    const c = this.getCase(caseId); if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' });
    if (expectHead != null && expectHead !== c.head) { const e = new Error('乐观锁冲突：head=' + c.head + ' 期望=' + expectHead); e.code = 'E_LOCK_CONFLICT'; throw e; }
    this.db.prepare('UPDATE cases SET input=?, head=head+1, name=? WHERE id=?').run(JSON.stringify(input), c.name, caseId);
    this.auditAppend({ actor, action: 'case.update', target: 'case:' + caseId, afterHash: jcsHash(input) }); return true;
  }
  getCase(id) { return this.db.prepare('SELECT * FROM cases WHERE id=?').get(id) || null; }
  purgeCase(id, actor, confirmEcho) {
    const c = this.getCase(id); if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' });
    if (String(id) !== String(confirmEcho)) { const e = new Error('彻底删除需输入案例号二次确认'); e.code = 'E_VALIDATION'; throw e; }
    const revs = this.listRevisions(id);
    const archive = { kind: 'purge-archive', archivedAt: new Date().toISOString(), actor: actor, case: { id: c.id, name: c.name, actor: c.actor, created: c.created, input: c.input ? JSON.parse(c.input) : null }, revisions: revs };
    const fs2 = fs; const path2 = path;
    const dst = path2.join(this.dir, 'backups', 'purge-case' + id + '-' + Date.now() + '.json');
    fs2.writeFileSync(dst, JSON.stringify(archive, null, 1), 'utf8');
    const sha = createHash('sha256').update(fs2.readFileSync(dst)).digest('hex');
    this.db.prepare('DELETE FROM case_revision WHERE case_id=?').run(id);
    this.db.prepare('DELETE FROM cases WHERE id=?').run(id);
    this.auditAppend({ actor: actor, action: 'case.purge', target: 'case:' + id, afterHash: sha, ref: path2.basename(dst) });
    return { id: id, purged: true, archive: path2.basename(dst), sha256: sha };
  }
  softDeleteCase(id, actor) { const c = this.getCase(id); if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' }); this.db.prepare('UPDATE cases SET deleted=1 WHERE id=?').run(id); this.auditAppend({ actor: actor, action: 'case.softDelete', target: 'case:' + id, ref: c.name }); return { id: id, name: c.name, mode: 'soft', note: 'revision 历史完整保留（L4 红线：记录不物理删除），可用 restoreCase 恢复' }; }
  restoreCase(id, actor) { const c = this.getCase(id); if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' }); this.db.prepare('UPDATE cases SET deleted=0 WHERE id=?').run(id); this.auditAppend({ actor: actor, action: 'case.restore', target: 'case:' + id }); return { id: id }; }
  listCases(includeDeleted) { return this.db.prepare('SELECT id,name,actor,created,head,COALESCE(deleted,0) deleted FROM cases ' + (includeDeleted ? '' : 'WHERE COALESCE(deleted,0)=0 ') + 'ORDER BY id DESC').all(); }
  appendRevision(caseId, result, actor) {
    const no = (this.db.prepare('SELECT COALESCE(MAX(no),0)+1 n FROM case_revision WHERE case_id=?').get(caseId)).n;
    this.db.prepare('INSERT INTO case_revision(case_id,no,actor,at,input,result,result_hash,snapshot_id) VALUES(?,?,?,?,?,?,?,?)')
      .run(caseId, no, actor, result.computedAt || new Date().toISOString(), JSON.stringify(result.input || null), JSON.stringify(result), result.resultHash, result.snapshotId || null);
    this.db.prepare('UPDATE cases SET head=? WHERE id=?').run(no, caseId);
    this.auditAppend({ actor, action: 'revision.append', target: 'case:' + caseId + '#' + no, afterHash: result.resultHash });
    return no;
  }
  listRevisions(caseId) { return this.db.prepare('SELECT * FROM case_revision WHERE case_id=? ORDER BY no').all(caseId).map(r => ({ no: r.no, actor: r.actor, at: r.at, input: r.input ? JSON.parse(r.input) : null, result: JSON.parse(r.result) })); }
  latestRevision(caseId) { const r = this.db.prepare('SELECT * FROM case_revision WHERE case_id=? ORDER BY no DESC LIMIT 1').get(caseId); return r ? { no: r.no, actor: r.actor, at: r.at, input: r.input ? JSON.parse(r.input) : null, result: JSON.parse(r.result) } : null; }
  // ---- snapshots ----
  insertSnapshot({ status, base, author, note, data }) {
    const n = this.db.prepare('SELECT COALESCE(COUNT(*),0)+1 m FROM code_table_snapshot').get().m;
    const id = 'v' + n + '-' + jcsHash(data).slice(0, 6);
    if (status === 'draft' && this.db.prepare("SELECT COUNT(*) c FROM code_table_snapshot WHERE status='draft'").get().c > 0) { const e = new Error('同库同时仅允许一个 draft（§D-12.5）'); e.code = 'E_LOCK_CONFLICT'; throw e; }
    this.db.prepare('INSERT INTO code_table_snapshot(id,status,base,author,note,created,data,content_hash) VALUES(?,?,?,?,?,?,?,?)')
      .run(id, status, base || null, author, note || '', new Date().toISOString(), JSON.stringify(data), contentHashOf(data));
    this.auditAppend({ actor: author, action: 'snapshot.create', target: id, afterHash: contentHashOf(data) });
    return this.getSnapshot(id);
  }
  getSnapshot(id) { const r = this.db.prepare('SELECT * FROM code_table_snapshot WHERE id=?').get(id); return r ? { snapshotId: r.id, status: r.status, base: r.base, author: r.author, reviewer: r.reviewer, note: r.note, created: r.created, published: r.published, contentHash: r.content_hash, data: JSON.parse(r.data) } : null; }
  listSnapshots() { return this.db.prepare('SELECT id,status,base,author,published,content_hash,note FROM code_table_snapshot ORDER BY created').all(); }
  updateDraftData(id, data, actor) { const s = this.db.prepare('SELECT status FROM code_table_snapshot WHERE id=?').get(id); if (!s || s.status !== 'draft') throw Object.assign(new Error('仅 draft 可改'), { code: 'E_DOMAIN' });
    this.db.prepare('UPDATE code_table_snapshot SET data=? WHERE id=?').run(JSON.stringify(data), id);
    this.auditAppend({ actor, action: 'snapshot.draftEdit', target: id, afterHash: contentHashOf(data) }); }
  setStatus(id, to, actor) { this.db.prepare('UPDATE code_table_snapshot SET status=? WHERE id=?').run(to, id); this.auditAppend({ actor, action: 'snapshot.status', target: id, afterHash: to }); }
  markPublished(id, hash, meta) { const s = this.db.prepare('SELECT * FROM code_table_snapshot WHERE id=?').get(id);
    if (s && s.status === 'published') throw Object.assign(new Error('已发布快照不可再发布'), { code: 'E_DOMAIN' });
    this.db.prepare("UPDATE code_table_snapshot SET status='published', reviewer=?, published=?, content_hash=?, note=? WHERE id=?").run(meta.second, new Date().toISOString(), hash, meta.note || (s && s.note) || '', id);
    this.kvSet('currentPublished', id);
    this.auditAppend({ actor: meta.actor, action: 'snapshot.publish', target: id, afterHash: hash }); }
  currentPublishedSnapshotId() { return this.kvGet('currentPublished'); }
  // ---- audit ----
  auditAppend(e) { this.db.prepare('INSERT INTO audit(at,actor,role,action,target,before_hash,after_hash,ref) VALUES(?,?,?,?,?,?,?,?)').run(new Date().toISOString(), e.actor || 'local', e.role || '', e.action, e.target || '', e.beforeHash || null, e.afterHash || null, e.ref || null); }
  auditList(limit = 200) { return this.db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT ?').all(limit); }
  // ---- share links / reports ----
  createShareLink(o) { this.db.prepare('INSERT INTO share_link(token,case_id,rev_no,disclosure,expires,max_views,views,created_by,expanded) VALUES(?,?,?,?,?,?,0,?,?)').run(o.token, o.caseId, o.revNo, o.disclosure, o.expires, o.maxViews || 0, o.createdBy, o.expanded ? 1 : 0); this.auditAppend({ actor: o.createdBy, action: 'share.create', target: o.token.slice(0, 8), ref: 'case:' + o.caseId }); }
  getShareLink(token) { return this.db.prepare('SELECT * FROM share_link WHERE token=?').get(token) || null; }
  listShareLinks() { return this.db.prepare('SELECT token,case_id,rev_no,disclosure,expires,views,revoked,created_by FROM share_link ORDER BY rowid DESC').all(); }
  touchShareLink(token) { this.db.prepare('UPDATE share_link SET views=views+1 WHERE token=?').run(token); }
  revokeShareLink(token, actor) { this.db.prepare('UPDATE share_link SET revoked=1 WHERE token=?').run(token); this.auditAppend({ actor, action: 'share.revoke', target: token.slice(0, 8) }); }
  grantExpand(token, actor) { this.db.prepare('UPDATE share_link SET expanded=1 WHERE token=?').run(token); this.auditAppend({ actor, action: 'share.expand-granted', target: token.slice(0, 8) }); }
  putReport(o) { const st = this.db.prepare('INSERT INTO report_archive(case_id,rev_no,fmt,at,actor,sha,size) VALUES(?,?,?,?,?,?,?)').run(o.caseId, o.revNo, o.fmt, new Date().toISOString(), o.actor, o.sha, o.size); return Number(st.lastInsertRowid); }
  getReport(id) { return this.db.prepare('SELECT * FROM report_archive WHERE id=?').get(id) || null; }
  createTemplate(name, kind, data, actor) { const r = this.db.prepare('INSERT INTO pole_template(name,kind,data,author,created) VALUES(?,?,?,?,?)').run(name, kind, JSON.stringify(data), actor, new Date().toISOString()); this.auditAppend({ actor: actor, action: 'template.create', target: 'tpl:' + r.lastInsertRowid, ref: name }); return Number(r.lastInsertRowid); }
  listTemplates() { return this.db.prepare('SELECT id,name,kind,author,created FROM pole_template ORDER BY id DESC').all(); }
  getTemplate(id) { const t = this.db.prepare('SELECT * FROM pole_template WHERE id=?').get(id); return t ? Object.assign({}, t, { data: JSON.parse(t.data) }) : null; }
  instantiateTemplate(id, actor) { const t = this.getTemplate(id); if (!t) throw Object.assign(new Error('模板不存在'), { code: 'E_NOT_FOUND' }); const data = JSON.parse(JSON.stringify(t.data)); if (data.meta) data.meta.name = t.name + '（模板实例）'; const cid = this.createCase(t.name + '（模板实例）', data, actor); this.auditAppend({ actor: actor, action: 'template.instantiate', target: 'case:' + cid, ref: 'tpl:' + id }); return { caseId: cid }; }
  deleteTemplate(id, actor) { this.db.prepare('DELETE FROM pole_template WHERE id=?').run(id); this.auditAppend({ actor: actor, action: 'template.delete', target: 'tpl:' + id }); }
  backupNow() { const dst = path.join(this.dir, 'backups', 'pole-' + new Date().toISOString().replace(/[:.]/g, '-') + '.db'); this.db.exec('VACUUM INTO \'' + dst.replace(/'/g, "''") + '\''); const buf = fs.readFileSync(dst); return { path: dst, sha256: createHash('sha256').update(buf).digest('hex') }; }
  close() { try { this.db.close(); } catch { } }
}
function contentHashOf(data) { return jcsHash({ tables: data.tables, constants: data.constants }); }

class JsonStore {
  // JSON 回退方言：同接口；audit/revision 文件级追加，内存索引；用于旧运行时或排障
  constructor(dir) {
    this.backend = 'json'; this.dir = dir; this.engineVersion = '1.0.0';
    this.f = (n) => path.join(dir, n);
    this.users = this.read('users.json', {}); this.sessions = this.read('sessions.json', {});
    this.cases = this.read('cases.json', {}); this.nextCase = this.read('nextCase.json', 1);
    this.snaps = this.read('snapshots.json', {}); this.currentPub = this.read('currentPub.json', null);
    this.shares = this.read('shares.json', {}); this.reports = this.read('reports.json', {}); this.nextReport = 1;
  }
  read(n, d) { try { return JSON.parse(fs.readFileSync(this.f(n), 'utf8')); } catch { return d; } }
  write(n, v) { const t = this.f(n) + '.tmp'; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, this.f(n)); }
  installId() { let id = this.read('installId.json', null); if (!id) { id = jcsHash(String(Date.now()) + Math.random()).slice(0, 16); this.write('installId.json', id); } return id; }
  auditAppend(e) { fs.appendFileSync(this.f('audit.jsonl'), JSON.stringify(Object.assign({ at: new Date().toISOString(), actor: 'local' }, e)) + '\n'); }
  auditList(limit = 200) { try { return fs.readFileSync(this.f('audit.jsonl'), 'utf8').trim().split('\n').slice(-limit).reverse().map(l => JSON.parse(l)); } catch { return []; } }
  createUser(name, role, ph, salt) { this.users[name] = { name, role, ph, salt, created: new Date().toISOString() }; this.write('users.json', this.users); }
  getUser(name) { return this.users[name] || null; }
  listUsers() { return Object.values(this.users); }
  updateUserPass(name, ph, salt) { this.users[name].ph = ph; this.users[name].salt = salt; this.write('users.json', this.users); this.sessions = {}; this.write('sessions.json', this.sessions); }
  putSession(tok, name, idleMs, absMs) { const now = Date.now(); this.sessions[tok] = { token: tok, name, idle_exp: now + idleMs, abs_exp: now + absMs }; this.write('sessions.json', this.sessions); }
  getSession(tok) { const s = this.sessions[tok]; if (!s) return null; const now = Date.now(); if (s.idle_exp < now || s.abs_exp < now) { this.delSession(tok); return null; } s.idle_exp = now + 30 * 60000; this.write('sessions.json', this.sessions); return s; }
  delSession(tok) { delete this.sessions[tok]; this.write('sessions.json', this.sessions); }
  createCase(name, input, actor) { const id = this.nextCase++; this.cases[id] = { id, name, actor, created: new Date().toISOString(), head: 0, input, revs: [] }; this.write('cases.json', this.cases); this.write('nextCase.json', this.nextCase); this.auditAppend({ actor, action: 'case.create', target: 'case:' + id }); return id; }
  updateCase(id, input, actor, expectHead) { const c = this.cases[id]; if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' }); if (expectHead != null && expectHead !== c.head) throw Object.assign(new Error('乐观锁冲突'), { code: 'E_LOCK_CONFLICT' }); c.input = input; c.head++; this.write('cases.json', this.cases); this.auditAppend({ actor, action: 'case.update', target: 'case:' + id }); return true; }
  getCase(id) { const c = this.cases[id]; return c ? { id: c.id, name: c.name, actor: c.actor, created: c.created, head: c.head, deleted: c.deleted ? 1 : 0, input: JSON.stringify(c.input) } : null; }
  purgeCase(id, actor, confirmEcho) {
    const c = this.cases[id]; if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' });
    if (String(id) !== String(confirmEcho)) { const e = new Error('彻底删除需输入案例号二次确认'); e.code = 'E_VALIDATION'; throw e; }
    const archive = { kind: 'purge-archive', archivedAt: new Date().toISOString(), actor: actor, case: { id: c.id, name: c.name, created: c.created, input: c.input }, revisions: c.revs };
    const dst = this.f('backups-purge-case' + id + '-' + Date.now() + '.json');
    fs.writeFileSync(dst, JSON.stringify(archive, null, 1), 'utf8');
    const sha = createHash('sha256').update(fs.readFileSync(dst)).digest('hex');
    delete this.cases[id]; this.write('cases.json', this.cases);
    this.auditAppend({ actor: actor, action: 'case.purge', target: 'case:' + id, afterHash: sha });
    return { id: id, purged: true, archive: path.basename(dst), sha256: sha };
  }
  softDeleteCase(id, actor) { const c = this.cases[id]; if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' }); c.deleted = true; this.write('cases.json', this.cases); this.auditAppend({ actor: actor, action: 'case.softDelete', target: 'case:' + id }); return { id: id, mode: 'soft', note: 'revision 保留' }; }
  restoreCase(id, actor) { const c = this.cases[id]; if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' }); c.deleted = false; this.write('cases.json', this.cases); this.auditAppend({ actor: actor, action: 'case.restore', target: 'case:' + id }); return { id: id }; }
  listCases(includeDeleted) { return Object.values(this.cases).filter(c => includeDeleted || !c.deleted).map(c => ({ id: c.id, name: c.name, actor: c.actor, created: c.created, head: c.head, deleted: c.deleted ? 1 : 0 })).sort((a, b) => b.id - a.id); }
  appendRevision(caseId, result, actor) { const c = this.cases[caseId]; if (!c) throw Object.assign(new Error('案例不存在'), { code: 'E_NOT_FOUND' }); const no = c.revs.length + 1; c.revs.push({ no, actor, at: result.computedAt || new Date().toISOString(), input: result.input || null, result, resultHash: result.resultHash }); c.head = no; this.write('cases.json', this.cases); this.auditAppend({ actor, action: 'revision.append', target: 'case:' + caseId + '#' + no, afterHash: result.resultHash }); return no; }
  listRevisions(caseId) { return (this.cases[caseId] || { revs: [] }).revs; }
  latestRevision(caseId) { const rs = this.listRevisions(caseId); return rs.length ? rs[rs.length - 1] : null; }
  insertSnapshot({ status, base, author, note, data }) { if (status === 'draft' && Object.values(this.snaps).some(s => s.status === 'draft')) throw Object.assign(new Error('同库仅一个 draft'), { code: 'E_LOCK_CONFLICT' }); const id = 'v' + (Object.keys(this.snaps).length + 1) + '-' + jcsHash(data).slice(0, 6); this.snaps[id] = { id, status, base, author, note, created: new Date().toISOString(), content_hash: contentHashOf(data), data }; this.write('snapshots.json', this.snaps); this.auditAppend({ actor: author, action: 'snapshot.create', target: id }); return this.getSnapshot(id); }
  getSnapshot(id) { const s = this.snaps[id]; return s ? { snapshotId: s.id, status: s.status, base: s.base, author: s.author, reviewer: s.reviewer, note: s.note, created: s.created, published: s.published, contentHash: s.content_hash, data: JSON.parse(JSON.stringify(s.data)) } : null; }
  listSnapshots() { return Object.values(this.snaps).map(s => ({ id: s.id, status: s.status, base: s.base, author: s.author, published: s.published, content_hash: s.content_hash, note: s.note })); }
  updateDraftData(id, data, actor) { const s = this.snaps[id]; if (!s || s.status !== 'draft') throw Object.assign(new Error('仅 draft 可改'), { code: 'E_DOMAIN' }); s.data = data; s.content_hash = contentHashOf(data); this.write('snapshots.json', this.snaps); this.auditAppend({ actor, action: 'snapshot.draftEdit', target: id }); }
  setStatus(id, to, actor) { this.snaps[id].status = to; this.write('snapshots.json', this.snaps); this.auditAppend({ actor, action: 'snapshot.status', target: id, afterHash: to }); }
  markPublished(id, hash, meta) { const s = this.snaps[id]; if (s.status === 'published') throw Object.assign(new Error('已发布'), { code: 'E_DOMAIN' }); s.status = 'published'; s.reviewer = meta.second; s.published = new Date().toISOString(); s.content_hash = hash; s.note = meta.note; this.currentPub = id; this.write('snapshots.json', this.snaps); this.write('currentPub.json', id); this.auditAppend({ actor: meta.actor, action: 'snapshot.publish', target: id, afterHash: hash }); }
  currentPublishedSnapshotId() { return this.currentPub; }
  createTemplate(name, kind, data, actor) { const t = this.read('templates.json', {}); const id = Object.keys(t).length + 1; t[id] = { id: id, name: name, kind: kind, data: data, author: actor, created: new Date().toISOString() }; this.write('templates.json', t); this.auditAppend({ actor: actor, action: 'template.create', target: 'tpl:' + id }); return id; }
  listTemplates() { return Object.values(this.read('templates.json', {})).map(x => ({ id: x.id, name: x.name, kind: x.kind, author: x.author, created: x.created })).sort((a, b) => b.id - a.id); }
  getTemplate(id) { return this.read('templates.json', {})[id] || null; }
  instantiateTemplate(id, actor) { const t = this.getTemplate(id); if (!t) throw Object.assign(new Error('模板不存在'), { code: 'E_NOT_FOUND' }); const data = JSON.parse(JSON.stringify(t.data)); if (data.meta) data.meta.name = t.name + '（模板实例）'; const cid = this.createCase(t.name + '（模板实例）', data, actor); this.auditAppend({ actor: actor, action: 'template.instantiate', target: 'case:' + cid, ref: 'tpl:' + id }); return { caseId: cid }; }
  deleteTemplate(id, actor) { const t = this.read('templates.json', {}); delete t[id]; this.write('templates.json', t); this.auditAppend({ actor: actor, action: 'template.delete', target: 'tpl:' + id }); }
  createShareLink(o) { this.shares[o.token] = Object.assign({ views: 0, revoked: 0 }, o); this.write('shares.json', this.shares); this.auditAppend({ actor: o.createdBy, action: 'share.create', target: o.token.slice(0, 8), ref: 'case:' + o.caseId }); }
  getShareLink(t) { return this.shares[t] ? { token: t, case_id: this.shares[t].caseId, rev_no: this.shares[t].revNo, disclosure: this.shares[t].disclosure, expires: this.shares[t].expires, max_views: this.shares[t].maxViews, views: this.shares[t].views, revoked: this.shares[t].revoked ? 1 : 0, expanded: this.shares[t].expanded ? 1 : 0, created_by: this.shares[t].createdBy } : null; }
  listShareLinks() { return Object.entries(this.shares).map(([t, s]) => ({ token: t, case_id: s.caseId, rev_no: s.revNo, disclosure: s.disclosure, expires: s.expires, views: s.views, revoked: s.revoked ? 1 : 0, created_by: s.createdBy })); }
  touchShareLink(t) { this.shares[t].views++; this.write('shares.json', this.shares); }
  revokeShareLink(t, actor) { this.shares[t].revoked = true; this.write('shares.json', this.shares); this.auditAppend({ actor, action: 'share.revoke', target: t.slice(0, 8) }); }
  grantExpand(t, actor) { this.shares[t].expanded = true; this.write('shares.json', this.shares); this.auditAppend({ actor, action: 'share.expand-granted', target: t.slice(0, 8) }); }
  putReport(o) { const id = this.nextReport++; this.reports[id] = Object.assign({ id }, o); this.write('reports.json', this.reports); return id; }
  getReport(id) { return this.reports[id] || null; }
  backupNow() { const dst = path.join(this.dir, 'backups', 'json-' + Date.now() + '.zip.json'); this.write(path.basename(dst), { cases: this.cases, snaps: this.snaps, users: this.users }); return { path: dst, sha256: jcsHash({ cases: this.cases, snaps: this.snaps, users: this.users }) }; }
  close() { }
}