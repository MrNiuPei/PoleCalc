import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectInputSchema } from '@pole/contract';
import { CASE_FIXTURES, loadCase, fixtureRoot } from './helpers.js';

// fixture 纪律测试（本轮指令的硬约束）：
// ① 只取无公式输入格与明确覆盖型手填格；② 派生值一律不入库；
// ③ #REF! 不写进输入，记入 importReport.brokenRefs；④ 数值全部从 dump 解析。
describe('fixture 集合', () => {
  it('9 份 dump 全部产出 input.json', () => {
    expect(CASE_FIXTURES.length).toBe(9);
    for (const c of CASE_FIXTURES) {
      expect(existsSync(path.join(fixtureRoot(), 'cases', c.name + '.input.json'))).toBeTruthy();
    }
  });

  it('每份 input 通过契约 schema（本地域检查）', () => {
    for (const c of CASE_FIXTURES) {
      const r = projectInputSchema.safeParse(loadCase(c.name).input);
      if (!r.success) throw new Error(c.name + ' 校验失败: ' + JSON.stringify(r.error.issues.slice(0, 4)));
      expect(r.success).toBeTruthy();
    }
  });

  it('输入里不出现 #REF!', () => {
    for (const c of CASE_FIXTURES) {
      const raw = readFileSync(path.join(fixtureRoot(), 'cases', c.name + '.input.json'), 'utf8');
      expect(raw.includes('#REF!')).toBeFalsy();
    }
  });

  it('#REF! 均记入 importReport.brokenRefs', () => {
    for (const c of CASE_FIXTURES) {
      const rep = loadCase(c.name).report;
      expect(rep.brokenRefs.length).toBeGreaterThan(0);
      for (const b of rep.brokenRefs) expect(b.cell.length).toBeGreaterThan(0);
    }
  });

  it('派生值不入库：B 恒等 L / As / ds / I10 等公式格只能出现在 derivedNotStored', () => {
    const forbiddenKey = /^(weightKn|asMm2|dsM|dM|faKpa)$/;
    for (const c of CASE_FIXTURES) {
      const obj = loadCase(c.name).input;
      const walk = (v: unknown, key: string) => {
        if (forbiddenKey.test(key)) throw new Error('派生键入库: ' + key);
        if (Array.isArray(v)) v.forEach((x) => walk(x, key));
        else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k));
      };
      walk(obj, '');
      expect(c.name.length).toBeGreaterThan(0);
    }
  });

  it('手填 μs 覆盖按字面量入库（原表即手填，D11）', () => {
    const withOverride = CASE_FIXTURES.map((c) => loadCase(c.name)).filter((c) =>
      c.input.devices.some((d) => d.muSOverride !== undefined),
    );
    expect(withOverride.length).toBeGreaterThan(0);
  });

  it('期望值为占位，不含任何数值断言（本轮无公式）', () => {
    for (const c of CASE_FIXTURES) {
      const exp = loadCase(c.name).expected;
      expect(exp.status).toBe('pending-kernel');
      expect(exp.checks).toBe(null);
    }
  });

  it('解析成功率与失败项汇总可读', () => {
    const summary = CASE_FIXTURES.map((c) => loadCase(c.name).report.summary);
    expect(summary.length).toBe(9);
    for (const s of summary) expect(s.caseName.length).toBeGreaterThan(0);
  });
}));
