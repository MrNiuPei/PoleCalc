// L1 app/usecases.js — 用例编排：计算/追加式 revision/六元组/重算/对比/影响预览/fingerprint（公式不写在本层，红线2 之延伸）
import { runCalculation, SCHEMA_VERSION, mergePolicy } from '../core/index.js';
import { detectTopology } from './topology.js';
import { jcsHash, relativeDelta } from './jcs.js';
import { hostname, release } from 'node:os';
let FP = null;
export function runtimeFingerprint() {
  if (!FP) FP = { node: process.version, v8: process.versions.v8, arch: process.arch, platform: process.platform, host: hostname(), installId: null };
  return FP;
}
export function computeSixTuple({ inputHash, policyHash, codeTableSnapshotId, engineVersion }) {
  return { schemaVersion: SCHEMA_VERSION, engineVersion, policyHash, inputHash, codeTableSnapshotId, runtimeFingerprint: jcsHash(runtimeFingerprint()).slice(0, 16) };
}
function coreInputHash(input) { return jcsHash({ environment: input.environment, members: input.members, devices: input.devices, connections: input.connections, ground: input.ground }); }
export function computeCase(store, rawInput, opts = {}) {
  const engineVersion = store.engineVersion;
  const snapshotId = opts.snapshotId || rawInput.codeTableSnapshotId || store.currentPublishedSnapshotId();
  const snapshot = store.getSnapshot(snapshotId);
  if (!snapshot) { const e = new Error('快照不存在: ' + snapshotId); e.code = 'E_SNAPSHOT_NOT_FOUND'; throw e; }
  const policy = mergePolicy(Object.assign({}, rawInput.policy, opts.policy || {}));
  const top = detectTopology(rawInput);
  if (!top.isTree) {
    const e = new Error('拓扑存在闭合传力回路(' + top.cycles.join(',') + ')，需位移法/Tier1 sidecar——本便携版未启用 sidecar（Q-H 仅检测阻断）');
    e.code = 'E_TOPOLOGY_INDETERMINATE'; e.topology = top; throw e;
  }
  const r = runCalculation(rawInput, { snapshot, policy });
  const inputHash = coreInputHash(r.policy ? rawInput : rawInput);
  const policyHash = jcsHash(policy);
  const six = computeSixTuple({ inputHash, policyHash, codeTableSnapshotId: snapshotId, engineVersion });
  const resultHash = jcsHash({ checks: r.checks.map(c => ({ id: c.id, value: c.value, allow: c.allow, verdict: c.verdict, segments: c.segments ? c.segments.map(s => [s.selfU, s.thetaTransfer]) : null })) });
  return { ok: true, checks: r.checks, trace: r.trace, warnings: r.warnings, selfCheck: r.selfCheck, geo: r.geo, sections: r.sections, inputHashNote: undefined, stiffness: r.stiffness,
    topology: top, tier: top.tier, method: top.tier === 0 ? 'static-scalar-chain/Tier0' : 'displacement/Tier1', six, inputHash, policyHash, resultHash, snapshotId, computedAt: new Date().toISOString() };
}
export function saveCaseAndCompute(store, caseId, rawInput, opts) {
  const res = computeCase(store, rawInput, opts);
  if (caseId) store.appendRevision(caseId, res, opts.actor || 'local');
  return res;
}
export function recompute(store, caseId, { at, actor }) {
  const rev = store.latestRevision(caseId);
  if (!rev) { const e = new Error('案例无历史计算'); e.code = 'E_NOT_FOUND'; throw e; }
  const snapId = at === 'current' ? store.currentPublishedSnapshotId() : (at && at !== 'historical' ? at : rev.result.six.codeTableSnapshotId);
  const res = computeCase(store, rev.input, { snapshotId: snapId, actor });
  res.recomputeMode = at === 'current' && snapId !== rev.result.six.codeTableSnapshotId ? 'caliber-changed' : 'reproduce';
  store.appendRevision(caseId, res, actor || 'local');
  return res;
}
export function compareRevisions(store, caseId, revA, revB) {
  const rs = store.listRevisions(caseId);
  const a = rs.find(x => x.no === revA), b = rs.find(x => x.no === revB);
  if (!a || !b) { const e = new Error('revision 不存在'); e.code = 'E_NOT_FOUND'; throw e; }
  const sameInstance = a.result.six.runtimeFingerprint === b.result.six.runtimeFingerprint;
  const rows = [];
  const mapOf = (r) => { const m = {}; for (const c of r.checks) m[c.id + (c.sectionKey || '')] = c; return m; };
  const ma = mapOf(a.result), mb = mapOf(b.result);
  for (const k of new Set([...Object.keys(ma), ...Object.keys(mb)])) {
    const x = ma[k], y = mb[k];
    rows.push({ id: k, a: x ? x.value : null, b: y ? y.value : null, verdictA: x && x.verdict, verdictB: y && y.verdict, flip: x && y && x.verdict !== y.verdict });
  }
  return { sameInstance, rule: sameInstance ? 'hash-equality' : 'relative-tolerance-1e-9', resultHashEqual: a.result.resultHash === b.result.resultHash, maxRelativeDelta: relativeDelta(a.result.checks, b.result.checks), rows };
}
export function impactPreview(store, draftSnapshotId) {
  const cur = store.currentPublishedSnapshotId();
  const flips = [];
  for (const c of store.listCases()) {
    try {
      const base = store.latestRevision(c.id); if (!base) continue;
      const a = base.result.checks.filter(x => x.hasVerdict).map(x => x.verdict).join(',');
      const b = computeCase(store, base.input, { snapshotId: draftSnapshotId }).checks.filter(x => x.hasVerdict).map(x => x.verdict).join(',');
      if (a !== b) flips.push({ caseId: c.id, name: c.name, from: a.split(',').filter(x => x === 'fail').length, to: b.split(',').filter(x => x === 'fail').length });
    } catch (e) { flips.push({ caseId: c.id, error: e.code || e.message }); }
  }
  return { base: cur, draft: draftSnapshotId, flips, note: 'dry-run：仅列判定翻转，不落库、不改历史（§D-12.3）' };
}