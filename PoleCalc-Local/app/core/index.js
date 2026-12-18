// L0 core/index.js — @pole/core 入口。§C.3 硬规则1：exports 只暴露纯函数与常量；dependencies 恒为空。
export { runCalculation } from './kernel.js';
export { normalize, validateInput, mergePolicy, DEFAULT_POLICY, SCHEMA_VERSION } from './domain.js';
export { resolveCodeTables } from './tables.js';
export { CHECK_IDS, CHECK_SPEC } from './checks.js';
export { solveStiffness, analyticUniform, analyticUniformTheta, mohrSingle, momentAt } from './stiffness.js';
export { sectionProps } from './section.js';
export { node, fmt } from './trace.js';