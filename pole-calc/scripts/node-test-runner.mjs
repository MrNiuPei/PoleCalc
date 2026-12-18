/**
 * 本机测试执行器（沙箱受限时的等价路径）：与 vitest 跑同一批测试文件与断言。
 * 用法：node scripts/node-test-runner.mjs [过滤子串]
 * 说明：CI 与正常环境用 pnpm test（vitest）。本机因 esbuild 无法 spawn 而使用本脚本。
 */
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
register('./vitest-loader.mjs', import.meta.url);

function walk(dir, acc) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist' || e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (/\.test\.ts$/.test(e.name)) acc.push(full);
  }
  return acc;
}

const filter = process.argv[2] || '';
const roots = ['packages', 'apps', 'tests'].map((d) => path.join(root, d));
const files = roots.flatMap((d) => walk(d, [])).filter((f) => f.includes(filter)).sort();

if (files.length === 0) {
  console.error('未找到测试文件（过滤：' + filter + '）');
  process.exit(1);
}

for (const f of files) await import(pathToFileURL(f).href);

const shim = await import(pathToFileURL(path.join(here, 'vitest-shim.mjs')).href);
const suites = shim.__suites();

let passed = 0;
let failed = 0;
const failures = [];

for (const s of suites) {
  if (s.before) await s.before();
  for (const t of s.tests) {
    if (s.each) await s.each();
    try {
      await t.fn();
      passed += 1;
      console.log('  ✓ ' + s.name + ' › ' + t.name);
    } catch (err) {
      failed += 1;
      failures.push({ suite: s.name, test: t.name, message: (err && err.message) || String(err) });
      console.log('  ✗ ' + s.name + ' › ' + t.name);
    }
  }
}

if (failures.length) {
  console.log('');
  console.log('失败详情：');
  for (const f of failures) console.log('  ✗ ' + f.suite + ' › ' + f.test + '\n      ' + f.message);
}
console.log('');
console.log('Test Files ' + files.length + ' | Pass ' + passed + ' | Fail ' + failed);
process.exit(failed ? 1 : 0);
