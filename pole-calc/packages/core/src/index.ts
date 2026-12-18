/**
 * @pole/core 对外入口。
 * §C.3 硬规则 1：`exports` 只暴露纯函数入口与类型；包 dependencies 必须为空。
 * 本包无 IO、无副作用、无 DOM，且**不得被 apps/web 依赖**（§C.3 红线 2）。
 * 披露裁剪不在本包：按 §A.4 时序约束，裁剪只发生在响应序列化阶段，见 @pole/contract。
 */
export * from './domain.js';
export * from './result.js';
export * from './checks.js';
export * from './kernel.js';
