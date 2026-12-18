import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

// 门禁层 1（源码级）：§C.3 红线 1 与红线 2 的静态 import 约束。
// 真正的发布门槛在 scripts/redline.mjs（依赖图 + 构建产物扫描）。
export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // 红线 1：core 零依赖、无 IO、无副作用
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [
          'fs', 'path', 'os', 'child_process', 'http', 'https', 'net', 'crypto', 'worker_threads', 'process',
          'node:fs', 'node:path', 'node:os', 'node:child_process', 'node:http', 'node:https', 'node:crypto', 'node:process',
        ],
        patterns: ['@pole/*'],
      }],
    },
  },
  {
    // 红线 2：web 不得引用内核包与数表包
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'no-restricted-imports': ['error', {
        paths: ['@pole/core'],
        patterns: ['@pole/core/*', '@pole/tables', '@pole/tables/*'],
      }],
    },
  },
);
