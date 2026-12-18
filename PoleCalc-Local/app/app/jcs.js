// L1 app/jcs.js — JCS(RFC 8785) 规范化 + SHA-256（Node 内建 crypto；红线只约束 core，app 可用内建）
import { createHash } from 'node:crypto';
export function canonical(v) {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (typeof v === 'object') {
    const ks = Object.keys(v).filter(k => v[k] !== undefined).sort();
    return '{' + ks.map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  return 'null';
}
export function jcsHash(v) { return createHash('sha256').update(canonical(v), 'utf8').digest('hex'); }
export function sha256(buf) { return createHash('sha256').update(buf).digest('hex'); }
export function relativeDelta(a, b) { // 跨实例容差比对（裁决 6）：max |a−b|/|b|
  const walk = (x, y, acc) => {
    if (typeof x === 'number' && typeof y === 'number') { if (x === y) return; acc.push(Math.abs(x - y) / Math.max(Math.abs(y), 1e-30)); return; }
    if (Array.isArray(x) && Array.isArray(y)) { for (let i = 0; i < Math.min(x.length, y.length); i++) walk(x[i], y[i], acc); return; }
    if (x && y && typeof x === 'object') { for (const k of Object.keys(x)) if (k in y) walk(x[k], y[k], acc); }
  };
  const acc = []; walk(a, b, acc);
  return acc.length ? Math.max(...acc) : 0;
}