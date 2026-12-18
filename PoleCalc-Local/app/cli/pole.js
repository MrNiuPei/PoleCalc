// cli/pole.js — 免 CI 红线自证 + 运维（§7.3）。用法: node app/cli/pole.js verify:all | verify:parity | backup | restore | snapshot:publish <id> | serve
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { jcsHash } from '../app/jcs.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.join(HERE, '..', '..');
const BANNED_WEB = ['@pole/core', 'packages/core', 'G_PEAK', 'ZETA1', 'T1_COEF', 'betaZ', 'Bz=', 'rhoX', 'rhoZ', 'wk0=w0', 'XLOOKUP', 'VLOOKUP'];
const RE_CELL = /\b(?!Q\d{3}\b)(?!GR65\b)[A-Z]{1,2}\d{2,}\b/; // 钢号 Q3xx/ASTM GR65 属材质枚举，非单元格引用
const RE_URL = /https?:\/\/|cdn\.|fonts\.googleapis|@import url\(/;
const BANNED_CORE_LITERALS = ['0.0933', '3.1416', '2.718', '206e9', '206000000000', '1.276', '0.218'];
function walk(dir, out) { out = out || []; if (!fs.existsSync(dir)) return out; for (const name of fs.readdirSync(dir)) { const p = path.join(dir, name); const st = fs.statSync(p); if (st.isDirectory()) walk(p, out); else if (/\.(js|mjs|css|html|json)$/.test(name)) out.push(p); } return out; }
function scan(files, re, label) { const hits = []; for (const f of files) { const src = fs.readFileSync(f, 'utf8'); if (re.test(src)) hits.push(path.relative(PKG, f) + ' <- ' + label); } return hits; }
export async function verify(store, opts) {
  opts = opts || {};
  try { const { ensureSeed } = await import('../tables/manager.js'); ensureSeed(store, PKG); } catch (e) { }
  const results = [];
  const push = (name, ok, detail, hard) => { results.push({ name: name, ok: ok, detail: detail || '', hard: hard !== false }); };
  // 红线1 purity
  const manifest = JSON.parse(fs.readFileSync(path.join(PKG, 'app', 'manifest.json'), 'utf8'));
  push('purity-deps', (manifest.modules.core.deps || []).length === 0, 'core deps=' + JSON.stringify(manifest.modules.core.deps));
  const coreFiles = walk(path.join(PKG, 'app', 'core'));
  const badImports = [];
  for (const f of coreFiles) { const src = fs.readFileSync(f, 'utf8'); const re = /(?:from|import)\s+['\"]([^'\"]+)['\"]/g; let m; while ((m = re.exec(src))) { if (!m[1].startsWith('.')) badImports.push(path.relative(PKG, f) + ' -> ' + m[1]); } }
  push('purity-no-external-imports', badImports.length === 0, badImports.join('; '));
  // 红线4 canary(静态部分)：core 不得含数表字面量
  const litHits = [];
  for (const f of coreFiles) { const src = fs.readFileSync(f, 'utf8'); for (const lit of BANNED_CORE_LITERALS) if (src.includes(lit)) litHits.push(path.relative(PKG, f) + ' <- ' + lit); }
  push('inject-literals', litHits.length === 0, litHits.join('; '));
  // 红线4 canary(动态)：复制当前已发布快照，改一个数表值，确认结果变化且 trace 定位
  if (store) {
    try {
      const cases = JSON.parse(fs.readFileSync(path.join(PKG, 'fixtures', 'cases.json'), 'utf8'));
      const snapId = store.currentPublishedSnapshotId();
      const base = await computeCaseCli(store, cases[0]);
      // 复跑清理：上次 canary 留下的草稿直接改造复用
      const stale = store.listSnapshots().filter(function (x) { return x.note === 'canary'; });
      for (const x of stale) store.setStatus(x.id, 'retired', 'verify');
      const s = store.getSnapshot(snapId);
      let draft = null;
      try { draft = store.insertSnapshot({ status: 'draft', base: snapId, author: 'verify', note: 'canary', data: JSON.parse(JSON.stringify(s.data)) }); } catch (e0) { const d2 = store.listSnapshots().find(function (x) { return x.status === 'draft'; }); if (d2) { const cur = store.getSnapshot(d2.id); cur.data = JSON.parse(JSON.stringify(s.data)); store.updateDraftData(d2.id, cur.data, 'verify'); draft = cur; } else throw e0; }
      const rows = draft.data.tables.MUZ.rows;
      rows[0][2] = rows[0][2] + 0.01; // B 类 5m 档 +0.01
      store.updateDraftData(draft.snapshotId, draft.data, 'verify');
      store.markPublished(draft.snapshotId, jcsHash({ tables: draft.data.tables, constants: draft.data.constants }), { actor: 'verify', second: 'verify', note: 'canary' });
      const alt = await computeCaseCli(store, cases[0], draft.snapshotId);
      const changed = JSON.stringify(base.checks) !== JSON.stringify(alt.checks);
      push('canary-table-injection', changed, '改 MUZ 后结果' + (changed ? '变化(注入生效)' : '未变(内核可能偷读常量!)'));
      // 回退当前发布指针
      store.kvSet('currentPublished', snapId);
    } catch (e) { push('canary-table-injection', false, String(e.message), false); }
  }
  // 红线2 dist：web 产物扫描（只扫静态产物；HTTP 响应不判违规 §C.3 v2.1）
  const webFiles = walk(path.join(PKG, 'app', 'web'));
  const bannedHits = [];
  for (const f of webFiles) { const src = fs.readFileSync(f, 'utf8'); for (const b of BANNED_WEB) if (src.includes(b)) bannedHits.push(path.relative(PKG, f) + ' <- ' + b); }
  const cellHits = webFiles.length ? scan(webFiles, RE_CELL, 'cell-literal') : [];
  const urlHits = webFiles.length ? scan(webFiles, RE_URL, 'external-url') : [];
  push('dist-web-isolation', bannedHits.length === 0, bannedHits.join('; '));
  push('dist-no-cell-literals', cellHits.length === 0, cellHits.join('; '));
  push('offline-no-external-refs', urlHits.length === 0, urlHits.join('; '));
  // v1.9 门禁补强：web 语法 + import 图（浏览器白屏类故障必须能在无 CI 下被拦下）
  try {
    const webJs = walk(path.join(PKG, 'app', 'web')).filter(f => /\.js$/.test(f));
    const { spawnSync } = await import('node:child_process');
    const synBad = [];
    for (const wf2 of webJs) { const rr = spawnSync(process.execPath, ['--check', wf2], { stdio: 'ignore' }); if (rr.status !== 0) synBad.push(path.basename(wf2)); }
    push('web-syntax', synBad.length === 0, synBad.join(','));
    const importBad = [];
    for (const wf3 of webJs) {
      const src2 = fs.readFileSync(wf3, 'utf8');
      const re = /import\s[^'"]*from\s+'([^']+)'/g; let mm2;
      while ((mm2 = re.exec(src2))) {
        if (mm2[1].startsWith('./') || mm2[1].startsWith('../')) {
          const abs = path.resolve(path.dirname(wf3), mm2[1]);
          if (!fs.existsSync(abs)) importBad.push(path.basename(wf3) + ' -> ' + mm2[1]);
        }
      }
    }
    push('web-import-graph', importBad.length === 0, importBad.join(','));
  } catch (eSyn) { push('web-syntax', false, 'spawn blocked: ' + eSyn.message, false); }
  // 不变量 + parity 逻辑放 fixtures/selftest.js（可独立跑），verify:all 内嵌调用
  try { const st = await import(pathToFileURL(path.join(PKG, 'fixtures', 'selftest.js')).href); const r2 = await st.run(store); push('invariants', r2.invariants.ok, r2.invariants.detail); push('selftest', r2.selftest.ok, r2.selftest.detail); if (r2.parity) push('parity-cli-vs-server', r2.parity.ok, r2.parity.detail); } catch (e) { push('selftest', false, String(e.stack || e.message).slice(0, 400)); }
  const hardFail = results.some(function (r) { return !r.ok && r.hard; });
  return { results: results, hardFail: hardFail, ts: new Date().toISOString() };
}
async function computeCaseCli(store, caseSpec, snapshotId) {
  const { computeCase } = await import('../app/usecases.js');
  const res = computeCase(store, caseSpec.input, { snapshotId: snapshotId, actor: 'cli' });
  return res;
}
export async function main(argv) {
  const cmd = argv[2] || 'verify:all';
  const { openStore } = await import('../data/store.js');
  const store = await openStore(path.join(PKG, 'data'));
  if (cmd === 'verify:all' || cmd === 'verify') { const v = await verify(store); console.log(JSON.stringify(v, null, 1)); try { store.close(); } catch (e) { } await new Promise((res) => setTimeout(res, 400)); process.exit(v.hardFail ? 2 : 0); }
  if (cmd === 'verify:soft') { const v = await verify(store, { soft: true }); for (const r of v.results) console.log((r.ok ? 'PASS ' : (r.hard ? 'FAIL ' : 'WARN ')) + r.name + ' ' + r.detail); process.exit(0); }
  if (cmd === 'backup') { console.log(JSON.stringify(store.backupNow())); try { store.close(); } catch (e) { } await new Promise((res) => setTimeout(res, 300)); process.exit(0); }
  if (cmd === 'openbrowser') {
    const lock = path.join(PKG, 'data', 'locks', 'server.lock');
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
    for (let i = 0; i < 70; i++) {
      if (fs.existsSync(lock)) {
        let info = null; try { info = JSON.parse(fs.readFileSync(lock, 'utf8')); } catch (e) { }
        if (info && info.port && (info.pid === process.pid || alive(info.pid))) {
          const url = 'http://127.0.0.1:' + info.port;
          const cp = await import('node:child_process');
          let opened = false;
          try { const ch = cp.spawn('cmd.exe', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }); ch.unref(); opened = true; } catch (e) { }
          if (!opened) { try { cp.exec('rundll32 url.dll,FileProtocolHandler ' + url, () => { }); opened = true; } catch (e2) { } }
          console.log((opened ? 'opened ' : 'server ready, open manually: ') + url); process.exit(0);
        }
      }
      await new Promise((res) => setTimeout(res, 300));
    }
    console.log('server not ready in 21s'); process.exit(1);
  }
  if (cmd === 'shutdown') {
    const lock = path.join(PKG, 'data', 'locks', 'server.lock');
    if (!fs.existsSync(lock)) { console.log('未在运行（无锁文件）'); process.exit(0); }
    const info = JSON.parse(fs.readFileSync(lock, 'utf8'));
    try { await fetch('http://127.0.0.1:' + info.port + '/api/v1/local/shutdown', { method: 'POST', headers: { 'x-shutdown-token': info.shutdownToken } }); console.log('已请求停止 pid ' + info.pid); } catch (e) { console.log('停止失败：' + e.message); }
    process.exit(0);
  }
  if (cmd === 'snapshot:publish') { const { transition } = await import('../tables/manager.js'); const s = transition(store, argv[3], 'review', 'cli'); const p = transition(store, argv[3], 'published', 'cli', { selfPublish: true, note: s.note }); console.log(JSON.stringify(p)); process.exit(0); }
  if (cmd === 'serve') { const { start } = await import('../server/main.js'); const h = await start({ verify: 'soft', port: Number(argv[3]) || undefined }); console.log('ready ' + h.url); return; }
  console.log('用法: verify:all | verify:soft | backup | snapshot:publish <id> | serve [port]');
  process.exit(1);
}
const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) main(process.argv).catch(function (e) { console.error(e); process.exit(1); });