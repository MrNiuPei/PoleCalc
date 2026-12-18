// L4 data/auth.js — scrypt 口令 + 会话（安全清单 S2）；P-Local 角色=披露与审计锚点
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
export const ROLES = ['viewer', 'editor', 'reviewer', 'tablePublisher', 'owner'];
export function hashPassword(pw) { const salt = randomBytes(16).toString('hex'); const ph = scryptSync(pw, salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }).toString('hex'); return { salt, ph }; }
export function verifyPassword(pw, salt, ph) {
  const a = Buffer.from(ph, 'hex'); const b = scryptSync(pw, salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  return a.length === b.length && timingSafeEqual(a, b);
}
export function newToken() { return randomBytes(32).toString('hex'); }
export const IDLE_MS = 30 * 60000, ABS_MS = 12 * 3600000;
export function roleAtLeast(role, need) {
  const rank = { viewer: 0, editor: 1, reviewer: 2, owner: 3, tablePublisher: 2 };
  if (need === 'tablePublisher') return role === 'tablePublisher' || role === 'owner' || role === 'reviewer';
  return (rank[role] ?? -1) >= (rank[need] ?? 99);
}