// L3 adapters/polepack.js — .pole 包（JSON 单文件；六元组+可选内嵌快照；导入按 inputHash+policyHash+snapshotId 查重，绝不静默覆盖 R-18/§E.4）
import { jcsHash } from '../app/jcs.js';
import { mergePolicy } from '../core/domain.js';
export const POLE_FORMAT = 'pole-json-1';
function coreInputHash(input) { return jcsHash({ environment: input.environment, members: input.members, devices: input.devices, connections: input.connections, ground: input.ground }); }
function slimResult(r, disclosure) {
  var out = { checks: r.checks, six: r.six, tier: r.tier, method: r.method, resultHash: r.resultHash, snapshotId: r.snapshotId, computedAt: r.computedAt, warnings: r.warnings, selfCheck: r.selfCheck, topology: r.topology, geo: r.geo };
  if (disclosure === 'full') out.trace = r.trace;
  return out;
}
export function packPole(store, caseId, revNo, opts) {
  opts = opts || {};
  var embedTables = opts.embedTables !== false;
  var disclosure = opts.disclosure || 'folded';
  var actor = opts.actor || 'local';
  var revs = store.listRevisions(caseId);
  var rev = revs.find(function (r) { return r.no === revNo; }) || revs[revs.length - 1];
  if (!rev) throw Object.assign(new Error('无 revision 可导出'), { code: 'E_NOT_FOUND' });
  var caseRow = store.getCase(caseId);
  var snapshot = embedTables && rev.result.snapshotId ? store.getSnapshot(rev.result.snapshotId) : null;
  var pack = {
    formatVersion: POLE_FORMAT, kind: 'case',
    manifest: { producer: store.engineVersion + '/' + (rev.result.six ? rev.result.six.runtimeFingerprint : 'unknown'), exportedAt: new Date().toISOString(), exportedBy: actor, disclosure: disclosure },
    meta: { id: caseRow.id, name: caseRow.name, created: caseRow.created },
    input: rev.input || JSON.parse(caseRow.input),
    result: slimResult(rev.result, disclosure),
    tables: snapshot ? { snapshotId: snapshot.snapshotId, contentHash: snapshot.contentHash, status: snapshot.status, data: snapshot.data } : null
  };
  pack.checksums = { input: coreInputHash(pack.input), result: rev.result.resultHash || null, tables: pack.tables ? pack.tables.contentHash : null };
  store.auditAppend({ actor: actor, action: 'pole.export', target: 'case:' + caseId + '#' + rev.no });
  return pack;
}
export function unpackPole(store, pack, opts) {
  opts = opts || {};
  var actor = opts.actor || 'local';
  if (!pack || pack.formatVersion !== POLE_FORMAT) throw Object.assign(new Error('非 .pole JSON 包'), { code: 'E_VALIDATION' });
  var inputHash = coreInputHash(pack.input);
  var policyHash = pack.result && pack.result.six ? pack.result.six.policyHash : jcsHash(pack.input.policy || {});
  var snapId = pack.tables ? pack.tables.snapshotId : (pack.result && pack.result.snapshotId) || null;
  if (!snapId) { var e = new Error('包缺 codeTableSnapshotId 且无内嵌快照——口径未知、结论不可复现，禁作签发正本（§D-06R）'); e.code = 'E_DOMAIN'; throw e; }
  var localSnapId = snapId;
  if (pack.tables) {
    var snaps = store.listSnapshots();
    var existing = snaps.find(function (s) { return s.content_hash === pack.tables.contentHash; });
    if (existing) localSnapId = existing.id;
    else {
      var s2 = store.insertSnapshot({ status: 'draft', base: null, author: actor, note: '导入自 .pole 包（原 ' + snapId + '，status=' + pack.tables.status + '，保留双快照并列 §E.4）', data: pack.tables.data });
      localSnapId = s2.snapshotId;
      if (pack.tables.status === 'published') store.markPublished(localSnapId, pack.tables.contentHash, { actor: actor, second: 'import-preserved', note: s2.note });
    }
  }
  var cases = store.listCases();
  for (var i = 0; i < cases.length; i++) {
    var rev = store.latestRevision(cases[i].id);
    if (!rev || !rev.result.six) {
      // 无计算历史的案例：按存量 input/policy 判重（仍不覆盖）
      try {
        var raw = store.getCase(cases[i].id);
        var cin = raw.input ? JSON.parse(raw.input) : null;
        if (cin && coreInputHash(cin) === inputHash) {
          var cp2 = jcsHash(mergePolicy(cin.policy || {}));
          if (cp2 === policyHash) { store.auditAppend({ actor: actor, action: 'pole.import-skip-dup', target: 'case:' + cases[i].id }); return { action: 'skipped', caseId: cases[i].id, note: '同口径案例已存在，跳过（R-18 不覆盖）' }; }
          var cid2 = store.createCase(cases[i].name + '（不同口径）', pack.input, actor);
          return { action: 'coexist', caseId: cid2, note: '同案例不同口径并存（R-18）' };
        }
      } catch (eDup) { }
      continue;
    }
    var six = rev.result.six;
    if (six.inputHash === inputHash && six.policyHash === policyHash && six.codeTableSnapshotId === localSnapId) {
      store.auditAppend({ actor: actor, action: 'pole.import-skip-dup', target: 'case:' + cases[i].id });
      return { action: 'skipped', caseId: cases[i].id, note: '同口径已存在，跳过（R-18 不覆盖）' };
    }
    if (six.inputHash === inputHash && (six.policyHash !== policyHash || six.codeTableSnapshotId !== localSnapId)) {
      var id = store.createCase(cases[i].name + '（不同口径）', pack.input, actor);
      store.auditAppend({ actor: actor, action: 'pole.import-coexist', target: 'case:' + id, ref: 'case:' + cases[i].id });
      return { action: 'coexist', caseId: id, note: '同案例不同口径：并存提示，未静默覆盖（R-18）' };
    }
  }
  var nid = store.createCase((pack.meta && pack.meta.name) || '导入案例', pack.input, actor);
  store.auditAppend({ actor: actor, action: 'pole.import', target: 'case:' + nid });
  return { action: 'created', caseId: nid, snapshotId: localSnapId };
}