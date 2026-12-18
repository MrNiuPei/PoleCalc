// server/main.js — 单进程单端口装配（§E.3-1）：绑 127.0.0.1、seed v0、软自检、单实例锁
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from '../data/store.js';
import { buildRouter } from './routes.js';
import { ensureSeed } from '../tables/manager.js';
import { jcsHash } from '../app/jcs.js';
import { randomBytes } from 'node:crypto';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.join(HERE, '..', '..');
export async function start(opts) {
  opts = opts || {};
  var dataDir = opts.dataDir || path.join(PKG, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  if (/program files/i.test(dataDir)) throw new Error('data 目录位于只读系统目录，WAL 无法工作，请移动整包');
  var store = await openStore(dataDir);
  ensureSeed(store, PKG);
  // autoschedule: 每次启动对 pole.db 做一次当日快照（保留最近14份），防误删/损坏
  try {
    const dbf = path.join(dataDir, 'pole.db');
    if (fs.existsSync(dbf)) {
      const day = new Date().toISOString().slice(0, 10);
      const bak = path.join(dataDir, 'backups', 'auto-' + day + '.db');
      if (!fs.existsSync(bak)) {
        fs.copyFileSync(dbf, bak);
        if (fs.existsSync(dbf + '-wal')) fs.copyFileSync(dbf + '-wal', bak + '-wal');
        const olds = fs.readdirSync(path.join(dataDir, 'backups')).filter(n => n.startsWith('auto-')).sort();
        while (olds.length > 14) { fs.rmSync(path.join(dataDir, 'backups', olds.shift()), { force: true }); }
      }
    }
  } catch (e) { }
  var verifyResult = null;
  if (opts.verify !== 'skip') {
    try { var cli = await import('../cli/pole.js'); verifyResult = await cli.verify(store, { soft: opts.verify === 'soft' }); } catch (e) { verifyResult = { fatal: String(e && e.message), hardFail: false }; }
  }
  var readonly = !!(verifyResult && verifyResult.hardFail && opts.verify !== 'soft');
  var shared = { shutdownToken: null };
  var router = buildRouter({ store: store, verifyResult: verifyResult, readonly: readonly, shared: shared });
  var port = (opts.port === undefined || opts.port === null) ? 8633 : opts.port;
  var listen;
  var candidates = [port, port + 1, port + 2, 0];
  for (var ci = 0; ci < candidates.length; ci++) {
    var tryPort = port === 0 ? 0 : candidates[ci];
    try { listen = await router.serve({ host: opts.host || '127.0.0.1', port: tryPort, ctx: { store: store }, shared: shared, onRequest: opts.onRequest }); break; }
    catch (e) { if (/EADDRINUSE|EACCES|EPERM/.test(String(e.code) + String(e.message))) continue; throw e; }
  }
  if (!listen) throw new Error('无可用端口（127.0.0.1 绑定被拒）');
  var lockFile = path.join(dataDir, 'locks', 'server.lock');
  try {
    if (fs.existsSync(lockFile)) {
      var old = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
      if (old.pid !== process.pid && isAlive(old.pid)) { var e2 = new Error('检测到已有实例（pid ' + old.pid + '），拒绝双开（WAL 单写者）'); e2.code = 'E_LOCK_CONFLICT'; throw e2; }
    }
  } catch (e3) { if (e3.code === 'E_LOCK_CONFLICT') throw e3; }
  const shutdownToken = randomBytes(16).toString('hex');
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, port: listen.port, started: new Date().toISOString(), shutdownToken: shutdownToken }));
  var url = 'http://127.0.0.1:' + listen.port;
  try { fs.writeFileSync(path.join(PKG, '打开计算软件.url'), '[InternetShortcut]\r\nURL=' + url + '\r\n'); } catch (e) { }
  shared.shutdownToken = shutdownToken;
  return { url: url, port: listen.port, store: store, server: listen.server, verify: verifyResult, readonly: readonly, shutdownToken: shutdownToken, close: function () { listen.server.close(); try { store.close(); } catch (e) { } } };
}
function isAlive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return false; } }
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start({ verify: 'soft' }).then(function (h) { console.log('PoleCalc-Local 就绪: ' + h.url); }).catch(function (e) { console.error('启动失败:', e.message); process.exit(1); });
}