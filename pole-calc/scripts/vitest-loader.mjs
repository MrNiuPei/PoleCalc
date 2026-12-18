/**
 * 本机沙箱专用 ESM 解析钩子（不进交付物、不参与构建）：
 * 1) 'vitest' → scripts/vitest-shim.mjs
 * 2) 相对 './x.js' → 若同目录存在 x.ts 则指向 x.ts（源码是 NodeNext 风格，Node 直接跑 .ts）
 * 3) '@pole/<pkg>' → 对应包的 src/index.ts
 * 依赖 Node 24 的原生类型擦除，避免调用 esbuild（沙箱禁 spawn）。
 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const shim = pathToFileURL(path.join(here, 'vitest-shim.mjs')).href;

const PKG_DIR = {
  '@pole/core': path.join(root, 'packages/core/src/index.ts'),
  '@pole/contract': path.join(root, 'packages/contract/src/index.ts'),
  '@pole/fixtures': path.join(root, 'tests/fixtures/src/index.ts'),
  '@pole/server': path.join(root, 'packages/server/src/index.ts'),
  '@pole/cli': path.join(root, 'apps/cli/src/index.ts'),
};

export async function resolve(specifier, context, next) {
  if (specifier === 'vitest') return { url: shim, format: 'module', shortCircuit: true };
  if (Object.prototype.hasOwnProperty.call(PKG_DIR, specifier)) {
    const target = PKG_DIR[specifier];
    if (existsSync(target)) return { url: pathToFileURL(target).href, format: 'module-typescript', shortCircuit: true };
  }
  if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL) {
    const base = fileURLToPath(context.parentURL);
    const asTs = path.resolve(path.dirname(base), specifier.slice(0, -3) + '.ts');
    if (existsSync(asTs)) return { url: pathToFileURL(asTs).href, format: 'module-typescript', shortCircuit: true };
  }
  return next(specifier, context);
}
