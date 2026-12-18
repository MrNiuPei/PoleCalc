// 门禁层 2（依赖图）：§C.2 唯一允许的箭头 + §C.3 硬规则 1/2/4。
// 运行：pnpm deps:graph（由 scripts/redline.mjs 调用）
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: '循环依赖',
      from: {},
      to: { circular: true },
    },
    {
      name: 'web-must-not-depend-on-core',
      severity: 'error',
      comment: '§C.3 红线 2 / 裁决 3：公式不进浏览器 —— apps/web 不得依赖 @pole/core',
      from: { path: '^apps[\\\\/]web' },
      to: { path: '(^node_modules)?[/\\\\]@pole[/\\\\]core|(^packages[/\\\\]core)' },
    },
    {
      name: 'web-must-not-depend-on-tables',
      severity: 'error',
      comment: '§C.2：禁止 web -> tables（数表属服务端主数据）',
      from: { path: '^apps[\\\\/]web' },
      to: { path: '(^packages[/\\\\]tables)' },
    },
    {
      name: 'core-no-external-dependencies',
      severity: 'error',
      comment: '§C.3 红线 1：core 零 npm 依赖',
      from: { path: '^packages[/\\\\]core' },
      to: { external: true },
    },
    {
      name: 'core-no-node-io',
      severity: 'error',
      comment: '§C.3 红线 1：core 无 IO（文件系统/网络/子进程/环境）',
      from: { path: '^packages[/\\\\]core' },
      to: { path: '^(node:)?(fs|path|os|child_process|http|https|http2|net|dns|tls|crypto|worker_threads|process|module|v8|perf_hooks)$' },
    },
    {
      name: 'core-no-dom',
      severity: 'error',
      comment: '§A.2 L0：core 无 DOM',
      from: { path: '^packages[/\\\\]core' },
      to: { path: '^(document|window|navigator|localStorage)$' },
    },
    {
      name: 'contract-no-kernel-or-io',
      severity: 'error',
      comment: '契约包只含 schema 与类型，不得引用内核/数表/IO',
      from: { path: '^packages[/\\\\]contract' },
      to: { path: '(^packages[/\\\\]core)|^(node:)?(fs|path|os|child_process|http|https|net|crypto)$' },
    },
    {
      name: 'app-only-server-side',
      severity: 'warn',
      comment: '§C.2：server/app/cli 之外不应引用 core（当前 app 层并入 server）',
      from: { pathNot: '(^packages[/\\\\]server)|(^apps[/\\\\]cli)|(^packages[/\\\\]core)|(^tests)' },
      to: { path: '^packages[/\\\\]core' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^node_modules$)|(\\\\dist\\\\)|(\\\\node_modules\\\\)' },
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'default', 'types'] },
    reporterOptions: { issuesToShow: 40, ruleOptions: { noCode: false } },
    prefix: '',
    outputType: 'err',
  },
};
