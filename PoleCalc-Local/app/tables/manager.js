// L1 tables/manager.js — 数表快照状态机（draft→review→published→retired；published 不可变；同 tableKey 单 draft）
import { jcsHash, canonical } from '../app/jcs.js';
import fs from 'node:fs';
import path from 'node:path';
export function ensureSeed(store, pkgRoot) {
  if (store.currentPublishedSnapshotId()) return store.getSnapshot(store.currentPublishedSnapshotId());
  const seed = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'app', 'tables', 'seed-v0.json'), 'utf8'));
  const s = store.insertSnapshot({ status: 'draft', base: null, author: 'system', note: 'seed v0（照抄基线文档与 9 份 dump，含 D11/G 系冲突标注）', data: { tables: seed.tables, constants: seed.constants } });
  store.markPublished(s.snapshotId, contentHash(seed.tables, seed.constants), { actor: 'system', second: 'seed', note: s.note });
  try {
    fs.mkdirSync(path.join(pkgRoot, 'tables'), { recursive: true });
    if (!fs.existsSync(path.join(pkgRoot, 'tables', 'seed-v0.json'))) fs.copyFileSync(path.join(pkgRoot, 'app', 'tables', 'seed-v0.json'), path.join(pkgRoot, 'tables', 'seed-v0.json'));
  } catch (e) { }
  return store.getSnapshot(s.snapshotId);
}
export function contentHash(tables, constants) { return jcsHash({ tables, constants }); }
export function createDraft(store, baseSnapshotId, author, note) {
  const base = store.getSnapshot(baseSnapshotId);
  if (!base) throw Object.assign(new Error('基准快照不存在'), { code: 'E_SNAPSHOT_NOT_FOUND' });
  const data = JSON.parse(JSON.stringify(base.data));
  return store.insertSnapshot({ status: 'draft', base: baseSnapshotId, author, note, data });
}
export function editDraftItem(store, snapshotId, patch, actor) {
  const s = store.getSnapshot(snapshotId);
  if (!s) throw Object.assign(new Error('快照不存在'), { code: 'E_SNAPSHOT_NOT_FOUND' });
  if (s.status !== 'draft') throw Object.assign(new Error('仅 draft 可编辑（published 不可变，R-13）'), { code: 'E_DOMAIN' });
  const d = JSON.parse(JSON.stringify(s.data));
  for (const p of patch) {
    const t = d.tables[p.tableKey]; if (!t) throw Object.assign(new Error('表不存在: ' + p.tableKey), { code: 'E_DOMAIN' });
    if (t.rows && p.rowIndex != null) t.rows[p.rowIndex][p.colIndex] = p.value;
    else if (t.map && p.mapKey != null) t.map[p.mapKey] = p.value;
    else if (t.rows && t.unit === undefined && p.z != null) { t.rows = [...t.rows, [p.z, p.value]].sort((a, b) => a[0] - b[0]); }
    else throw Object.assign(new Error('编辑定位失败'), { code: 'E_DOMAIN' });
  }
  store.updateDraftData(snapshotId, d, actor);
  return store.getSnapshot(snapshotId);
}
export function transition(store, snapshotId, to, actor, opts = {}) {
  const s = store.getSnapshot(snapshotId);
  if (!s) throw Object.assign(new Error('快照不存在'), { code: 'E_SNAPSHOT_NOT_FOUND' });
  const allowed = { draft: ['review', 'retired'], review: ['published', 'draft'], published: ['retired'] };
  if (!(allowed[s.status] || []).includes(to)) throw Object.assign(new Error('非法状态迁移 ' + s.status + '→' + to), { code: 'E_DOMAIN' });
  if (to === 'published') {
    // hash 由系统重算，禁手改（R-13）；发布需 reviewer 会签或 self-publish 标记（Q-G 降级：口令复验=reviewer opts.confirm）
    if (!opts.selfPublish && !opts.secondSigner) { const e = new Error('发布需第二人会签或显式 selfPublish（Q-G）'); e.code = 'E_DOMAIN'; throw e; }
    const h = contentHash(s.data.tables, s.data.constants);
    store.markPublished(snapshotId, h, { actor, second: opts.secondSigner || 'self-publish', note: opts.note || s.note });
    return store.getSnapshot(snapshotId);
  }
  store.setStatus(snapshotId, to, actor);
  return store.getSnapshot(snapshotId);
}
export function diffSnapshots(a, b) {
  const rows = [];
  const keys = new Set([...Object.keys(a.data.tables), ...Object.keys(b.data.tables)]);
  for (const k of keys) {
    const ta = JSON.stringify(a.data.tables[k] || null), tb = JSON.stringify(b.data.tables[k] || null);
    if (ta !== tb) rows.push({ tableKey: k, before: a.data.tables[k], after: b.data.tables[k] });
  }
  return { from: a.snapshotId, to: b.snapshotId, changes: rows, changed: rows.length > 0 };
}