import { defineConfig } from 'vitest/config';

// 回归分层（§E.7 / §D-11.4）：本轮只覆盖骨架行为 ——
// fixture 解析纪律、红线门禁、服务端契约与披露分级、前端本地域检查。
// 1e-9 逐位对照属 S3/S4，此处不含任何公式断言。
export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.{ts,tsx}',
      'tests/*/src/**/*.test.ts',
      'tests/redline/**/*.test.ts',
    ],
    testTimeout: 60000,
    hookTimeout: 120000,
  },
});
