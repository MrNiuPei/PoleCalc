// server/router.js — node:http 薄路由（§B.2 文档明示的降级备选：Fastify→node:http，路由表与 DTO 不变）
import http from 'node:http';
export function createRouter() {
  const routes = [];
  const add = (method, pattern, handler) => {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:[A-Za-z]+/g, m => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, handler });
  };
  return {
    get: (p, h) => add('GET', p, h), post: (p, h) => add('POST', p, h), put: (p, h) => add('PUT', p, h), del: (p, h) => add('DELETE', p, h),
    match(method, path) { for (const r of routes) { if (r.method !== method) continue; const m = r.re.exec(path); if (m) { const params = {}; r.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1])); return { handler: r.handler, params }; } } return null; },
    serve({ host = '127.0.0.1', port, ctx, onRequest, shared }) {
      this._shared = shared;
      const server = http.createServer((req, res) => { handle(req, res); });
      const handle = async (req, res) => {
        try {
          const u = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
          if (onRequest) onRequest(req);
          // 安全清单 S1：Host 头校验（防 DNS rebinding）
          const hh = (req.headers.host || '').replace(/:\d+$/, '');
          if (!['127.0.0.1', 'localhost', '::1'].includes(hh)) { res.writeHead(421, { 'Content-Type': 'application/json' }); return res.end('{"code":"E_HOST"}'); }
          const body = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await readBody(req) : null;
          req.body = body; req.url2 = u;
          const hit = this.match(req.method, u.pathname);
          if (hit) { const out = await hit.handler(Object.assign({ params: hit.params, query: u.searchParams, ctxShared: (this._shared && this._shared.shutdownToken) }, ctx, { req, res })); if (out !== undefined && !res.writableEnded) send(res, out); return; }
          res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"code":"E_NOT_FOUND"}');
        } catch (e) {
          const code = e.code || 'E_INTERNAL'; const status = e.status || (code === 'E_UNAUTHORIZED' ? 401 : code === 'E_LOCK_CONFLICT' ? 409 : code === 'E_NOT_FOUND' ? 404 : code === 'E_VALIDATION' || code === 'E_DOMAIN' || code === 'E_SNAPSHOT_NOT_FOUND' || code === 'E_TOPOLOGY_INDETERMINATE' || code === 'E_UNSUPPORTED' ? 400 : 500);
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, code: String(code), message: String(e.message || code), details: e.details || undefined }));
        }
      };
      return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve({ server, port: server.address().port, host })); });
    }
  };
}
function readBody(req) { return new Promise((resolve, reject) => { let n = 0; const chunks = []; req.on('data', c => { n += c.length; if (n > 20e6) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); }); req.on('end', () => { const raw = Buffer.concat(chunks).toString('utf8'); if (!raw) return resolve(null); try { resolve(JSON.parse(raw)); } catch { resolve(raw); } }); req.on('error', reject); }); }
export function send(res, out, status) {
  if (out && out.__raw) { res.writeHead(status || out.status || 200, out.headers || { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(out.body); }
  res.writeHead(status || (out && out.ok === false ? 400 : 200), { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(out));
}