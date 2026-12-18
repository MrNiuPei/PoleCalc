// fixtures/selftest.js — 属性测试与验收自证（退化不变量/parity/披露/审计/导入查重），无外部测试框架
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runCalculation, solveStiffness, analyticUniform, CHECK_IDS } from '../app/core/index.js';
import { jcsHash } from '../app/app/jcs.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.join(HERE, '..');
const CASES = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'));
function rng(seed) { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }
function assert(ok, name, detail) { return { name: name, ok: !!ok, detail: detail || '' }; }
export async function run(store) {
  const out = { invariants: { ok: false, detail: '' }, selftest: { ok: false, detail: '' }, parity: { ok: false, detail: '' } };
  // —— A. 退化不变量（§X-F 事实 4，验收硬标准第⑤条） ——
  const seedRng = rng(20261214);
  let worstA = 0, worstB = 0, worstC = 0;
  for (let t = 0; t < 200; t++) {
    const H = 3 + seedRng() * 17, w = 0.2 + seedRng() * 3, E = 2.06e11, I = 1e-5 + seedRng() * 2.5e-4;
    const st1 = solveStiffness({ vs: [{ key: 'a', zb: 0, zt: H, EI: E * I }], qsegs: [{ z0: 0, z1: H, q: w, memberKey: 'a' }], points: [], Htop: H, steps: 24 });
    worstA = Math.max(worstA, Math.abs(st1.perSegmentTotal - analyticUniform({ w: w, H: H, E: E, I: I })) / analyticUniform({ w: w, H: H, E: E, I: I }));
    const H2 = 4 + seedRng() * 8, EI2 = E * (2e-5 + seedRng() * 1e-4);
    const st2 = solveStiffness({ vs: [{ key: 'a', zb: 0, zt: H2, EI: EI2 }, { key: 'b', zb: H2, zt: 2 * H2, EI: EI2 }], qsegs: [{ z0: 0, z1: H2, q: w, memberKey: 'a' }, { z0: H2, z1: 2 * H2, q: w, memberKey: 'b' }], points: [], Htop: 2 * H2, steps: 24 });
    const ana2 = analyticUniform({ w: w, H: 2 * H2, E: 1, I: 1 }) * 0 + (w * Math.pow(2 * H2, 4) / (8 * EI2));
    worstB = Math.max(worstB, Math.abs(st2.perSegmentTotal - ana2) / ana2);
    const hs = [0, H2, 2 * H2, 3 * H2];
    const vs3 = [{ key: 's1', zb: 0, zt: H2, EI: EI2 }, { key: 's2', zb: H2, zt: 2 * H2, EI: EI2 }, { key: 's3', zb: 2 * H2, zt: 3 * H2, EI: EI2 * 0.6 }];
    const st3 = solveStiffness({ vs: vs3, qsegs: vs3.map(v => ({ z0: v.zb, z1: v.zt, q: 0, memberKey: v.key })), points: [{ z: 3 * H2, F: 1 }], Htop: 3 * H2, steps: 24 });
    const expectTransfer = st3.segments.reduce((a, s) => a + s.thetaOwn * (3 * H2 - s.z1), 0);
    worstC = Math.max(worstC, Math.abs((st3.perSegmentTotal - st3.independent) - expectTransfer) / Math.max(expectTransfer, 1e-12));
  }
  const invOk = worstA <= 1e-9 && worstB <= 1e-9 && worstC <= 1e-9;
  out.invariants = assert(invOk, 'invariants', 'relerr 1段=' + worstA.toExponential(2) + ' 2段=' + worstB.toExponential(2) + ' 传递=' + worstC.toExponential(2));
  // —— B. 引擎全链自测（store 已 seed） ——
  const details = [];
  if (store) {
    const { computeCase } = await import('../app/app/usecases.js');
    const { projectCase, disclosureForRole } = await import('../app/server/disclosure.js');
    const { packPole, unpackPole } = await import('../app/adapters/polepack.js');
    const legacy = CASES[0];
    const res = computeCase(store, JSON.parse(JSON.stringify(legacy.input)), { actor: 'selftest' });
    const ids = res.checks.map(c => c.id);
    const miss = CHECK_IDS.filter(id => !ids.includes(id));
    details.push('legacy19=' + (miss.length === 0 ? 'OK' : '缺' + miss.join('/')));
    const st = res.checks.find(c => c.id === 'stiffness.pole');
    details.push('segcount=' + (st && st.segments ? st.segments.length : 0));
    details.push('tier=' + res.tier + ' tree=' + res.topology.isTree);
    const foldText = JSON.stringify(projectCase(res, 'folded'));
    details.push('foldedClean=' + (!foldText.includes('formula') && !foldText.includes('substitution') && !foldText.includes('VLOOKUP') ? 'OK' : 'FAIL'));
    const fullText = JSON.stringify(projectCase(res, 'full'));
    const vOk = JSON.stringify(JSON.parse(fullText).checks.map(c => [c.id, c.value])) === JSON.stringify(JSON.parse(foldText).checks.map(c => [c.id, c.value]));
    details.push('foldKeepsNumbers=' + (vOk ? 'OK' : 'FAIL'));
    const { detectTopology } = await import('../app/app/topology.js');
    const bad = CASES[2];
    let blocked = false;
    try { computeCase(store, JSON.parse(JSON.stringify(bad.input)), {}); } catch (e) { blocked = e.code === 'E_TOPOLOGY_INDETERMINATE'; }
    details.push('braceBlocked=' + (blocked ? 'OK' : 'FAIL'));
    const dual = CASES[1];
    const res2 = computeCase(store, JSON.parse(JSON.stringify(dual.input)), {});
    details.push('dualArm=' + (res2.checks.length >= 19 ? 'OK(' + res2.checks.length + ')' : 'FAIL'));
    // .pole 往返 + 查重（新建临时库）
    const { openStore } = await import('../app/data/store.js');
    const c1 = store.createCase('selftest-pole', JSON.parse(JSON.stringify(legacy.input)), 'selftest');
    store.appendRevision(c1, res, 'selftest');
    const pack = packPole(store, c1, 1, { disclosure: 'full' });
    const tmpDir = path.join(PKG, 'data', 'tmp-selftest-import');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    const store2 = await openStore(tmpDir, { forceJson: true });
    const imp = unpackPole(store2, pack, { actor: 'selftest' });
    const imp2 = unpackPole(store2, pack, { actor: 'selftest' });
    details.push('poleRoundTrip=' + (imp.action === 'created' ? 'OK' : 'FAIL:' + imp.action));
    details.push('importDedup=' + (imp2.action === 'skipped' ? 'OK' : 'FAIL:' + imp2.action));
    store2.close();
    // B/C 交付物结构断言
    const { exportDxf } = await import('../app/adapters/dxf.js');
    const { buildXlsx } = await import('../app/adapters/xlsx.js');
    const dxfStr = exportDxf(JSON.parse(JSON.stringify(legacy.input)), res);
    const xb = buildXlsx({ id: 1, name: '结构断言' }, res, legacy.input);
    const dxfOk = dxfStr.includes('AC1009') && dxfStr.includes('ENTITIES') && dxfStr.includes('EOF') && dxfStr.includes('U+57FA') && dxfStr.includes('LINE');
    const xStr = xb.toString('latin1');
    const xlsxOk = xb[0] === 0x50 && xb[1] === 0x4b && xStr.includes('xl/worksheets/sheet5.xml') && xStr.includes('xl/styles.xml') && xStr.includes('cellXfs') && xStr.includes('mergeCell');
    details.push('dxf=' + (dxfOk ? 'OK' : 'FAIL') + ' xlsx报告级=' + (xlsxOk ? 'OK(styles+merge+5sheet)' : 'FAIL'));
    // purge：软删→彻底删除（自动归档+审计）
    let purgeOk = false, purgeNote = '';
    try {
      const cp = store.createCase('purge试删', JSON.parse(JSON.stringify(legacy.input)), 'selftest');
      store.appendRevision(cp, res, 'selftest');
      store.softDeleteCase(cp, 'selftest');
      let wrongBlocked = false;
      try { store.purgeCase(cp, 'selftest', 'wrong'); } catch (pe) { wrongBlocked = pe.code === 'E_VALIDATION'; }
      const pr = store.purgeCase(cp, 'selftest', String(cp));
      const gone = !store.getCase(cp) && store.listRevisions(cp).length === 0;
      const arch = fs.existsSync(path.join(PKG, 'data', 'backups', pr.archive));
      purgeOk = wrongBlocked && pr.purged && gone && arch && !!pr.sha256;
      purgeNote = 'purge=' + (purgeOk ? 'OK' : 'FAIL') + '（confirm 拦截/物理删/归档 sha256）';
      try { fs.unlinkSync(path.join(PKG, 'data', 'backups', pr.archive)); } catch (e2) { }
    } catch (pe2) { purgeNote = 'purge=ERR:' + pe2.message; }
    details.push(purgeNote);
    // audit 只追加（sqlite 方言才有触发器；json 回退记录说明）
    if (store.backend === 'sqlite') {
      let guarded = false;
      try { store.db.prepare('UPDATE audit SET action=? WHERE id=1').run('hacked'); } catch (e) { guarded = true; }
      let snapGuard = false;
      try { store.db.prepare('UPDATE code_table_snapshot SET content_hash=? WHERE status=?').run('x', 'published'); } catch (e) { snapGuard = true; }
      details.push('auditAppendOnly=' + (guarded ? 'OK' : 'FAIL') + ' snapImmutable=' + (snapGuard ? 'OK' : 'FAIL'));
      out.selftest = assert(miss.length === 0 && blocked && imp.action === 'created' && imp2.action === 'skipped' && guarded && snapGuard && !foldText.includes('formula') && vOk && purgeOk && dxfOk && xlsxOk, 'selftest', details.join(' | '));
    } else {
      out.selftest = assert(miss.length === 0 && blocked && imp.action === 'created' && imp2.action === 'skipped' && !foldText.includes('formula') && vOk, 'selftest', 'json回退方言(无触发器) ' + details.join(' | '));
    }
    // —— C. parity：直调 vs 全新实例经 HTTP /calculate（同种子=同快照 id） ——
    try {
      const { start } = await import('../app/server/main.js');
      const tmpSrv = path.join(PKG, 'data', 'tmp-selftest-server');
      fs.rmSync(tmpSrv, { recursive: true, force: true });
      const h = await start({ verify: 'skip', port: 0, dataDir: tmpSrv });
      const base = h.url + '/api/v1/';
      const sres = await fetch(base + 'auth/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'owner', password: 'parity-pass-1' }) });
      const sc = (typeof sres.headers.getSetCookie === 'function' ? sres.headers.getSetCookie() : []).concat(sres.headers.get('set-cookie') || '');
      const cookie = String((sc.find(Boolean) || '')).split(';')[0];
      const cres = await fetch(base + 'calculate', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ input: JSON.parse(JSON.stringify(legacy.input)) }) });
      const viaHttp = await cres.json();
      const direct = computeCase(store, JSON.parse(JSON.stringify(legacy.input)), {});
      const eq = viaHttp.resultHash && viaHttp.resultHash === direct.resultHash;
      out.parity = assert(eq, 'parity', eq ? 'resultHash 逐位相等（同实例语义）' : 'setupStatus=' + sres.status + ' cookie=' + (cookie ? cookie.slice(0, 12) + '…' : 'NONE') + ' http=' + String(viaHttp.resultHash || viaHttp.code) + ' direct=' + direct.resultHash.slice(0, 16) + '…');
      h.close();
    } catch (e) { out.parity = assert(false, 'parity', 'server/HTTP 失败: ' + (e.message || e)); }
  } else {
    out.selftest = assert(false, 'selftest', 'store 未提供');
  }
  out.allOk = [out.invariants.ok, out.selftest.ok, out.parity.ok].every(Boolean);
  return out;
}
const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const { openStore } = await import('../app/data/store.js');
  const store = await openStore(path.join(PKG, 'data'));
  if (!store.currentPublishedSnapshotId()) {
    const seed = JSON.parse(fs.readFileSync(path.join(PKG, 'app', 'tables', 'seed-v0.json'), 'utf8'));
    const s = store.insertSnapshot({ status: 'draft', base: null, author: 'selftest', note: 'seed v0', data: { tables: seed.tables, constants: seed.constants } });
    store.markPublished(s.snapshotId, jcsHash({ tables: seed.tables, constants: seed.constants }), { actor: 'selftest', second: 'seed', note: 'seed v0' });
  }
  run(store).then(async r => { console.log(JSON.stringify(r, null, 1)); try { store.close(); } catch (e) { } await new Promise((res) => setTimeout(res, 350)); process.exit(r.allOk ? 0 : 2); }).catch(e => { console.error('SELFTEST ERROR', e && e.stack || e); process.exit(3); });
}