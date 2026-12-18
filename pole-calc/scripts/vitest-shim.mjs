/**
 * 沙箱受限时的 vitest 兼容层（仅本机执行用，不进入任何交付产物、不被应用代码引用）。
 * 原因：本机 DSH 沙箱禁止子进程 spawn，esbuild 起不来 → vitest/vite 无法运行。
 * 测试文件本身仍 import { describe, it, expect } from 'vitest'；CI 与正常本机走真 vitest，
 * 本机由 scripts/node-test-runner.mjs 用模块钩子把 'vitest' 指向本文件，保证跑的是同一批断言。
 */

const suites = [];
let current = null;

function ensureSuite(name) {
  const s = { name, tests: [], before: null, each: null };
  suites.push(s);
  return s;
}

export function describe(name, fn) {
  const prev = current;
  current = ensureSuite(name);
  fn();
  current = prev;
}

export function it(name, fn) {
  if (!current) current = ensureSuite('(root)');
  current.tests.push({ name, fn });
}

export const test = it;

export function beforeAll(fn) { if (current) current.before = fn; }
export function beforeEach(fn) { if (current) current.each = fn; }

export const vi = {
  fn: (impl) => (...a) => (impl ? impl(...a) : undefined),
};

function deepEq(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEq(a[k], b[k]));
}

function fmt(v) {
  if (typeof v === 'function') return '[function]';
  try { return JSON.stringify(v); } catch { return String(v); }
}

class AssertionError extends Error {}

export function expect(actual) {
  const m = {
    toBe(e) { if (!Object.is(actual, e)) throw new AssertionError('期望 ' + fmt(e) + '，实得 ' + fmt(actual)); },
    toEqual(e) { if (!deepEq(actual, e)) throw new AssertionError('期望 ' + fmt(e) + '，实得 ' + fmt(actual)); },
    toBeTruthy() { if (!actual) throw new AssertionError('应为真值，实得 ' + fmt(actual)); },
    toBeFalsy() { if (actual) throw new AssertionError('应为假值，实得 ' + fmt(actual)); },
    toBeNull() { if (actual !== null) throw new AssertionError('应为 null，实得 ' + fmt(actual)); },
    toBeUndefined() { if (actual !== undefined) throw new AssertionError('应为 undefined，实得 ' + fmt(actual)); },
    toBeDefined() { if (actual === undefined) throw new AssertionError('不应为 undefined'); },
    toBeGreaterThan(n) { if (!(actual > n)) throw new AssertionError('期望 > ' + n + '，实得 ' + fmt(actual)); },
    toBeGreaterThanOrEqual(n) { if (!(actual >= n)) throw new AssertionError('期望 >= ' + n + '，实得 ' + fmt(actual)); },
    toBeLessThan(n) { if (!(actual < n)) throw new AssertionError('期望 < ' + n + '，实得 ' + fmt(actual)); },
    toContain(x) {
      const ok = Array.isArray(actual)
        ? actual.some((e) => deepEq(e, x))
        : typeof actual === 'string'
          ? actual.includes(x)
          : false;
      if (!ok) throw new AssertionError('期望包含 ' + fmt(x) + '，实得 ' + fmt(actual));
    },
    toMatch(re) { if (!String(actual).match(re)) throw new AssertionError('期望匹配 ' + String(re) + '，实得 ' + fmt(actual)); },
    toHaveLength(n) { const len = actual == null ? actual : actual.length; if (len !== n) throw new AssertionError('期望长度 ' + n + '，实得 ' + fmt(len)); },
    toThrow(msg) {
      let threw = false;
      let err = null;
      try { actual(); } catch (e) { threw = true; err = e; }
      if (!threw) throw new AssertionError('期望抛出异常');
      if (msg !== undefined && !String(err && err.message).includes(String(msg))) {
        throw new AssertionError('期望异常含 ' + fmt(msg) + '，实得 ' + (err && err.message));
      }
    },
  };
  m.resolved = m;
  return new Proxy(m, {
    get(t, k) {
      if (k === 'not') {
        return new Proxy({}, {
          get(_p, name) {
            return (...args) => {
              let failed = false;
              try { t[name](...args); } catch { failed = true; }
              if (!failed) throw new AssertionError('期望 not.' + String(name) + ' 成立');
            };
          },
        });
      }
      return t[k];
    },
  });
}

export function __suites() { return suites; }
