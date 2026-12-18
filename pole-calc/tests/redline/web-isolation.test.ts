import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// §C.3 红线断言（与 scripts/redline.mjs 同源，供 pnpm test 直接跑）。
// 边界（§C.3 v2.1 / ADR-004 澄清）：只约束静态产物与依赖图；
// HTTP 响应体、序列化 TraceNode、前端渲染的动态文本一律不判违规。

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function readJson(rel: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(root, rel), "utf8")) as Record<string, unknown>;
}

function walk(dir: string, re: RegExp, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir)) {
    const full = path.join(dir, e);
    if (statSync(full).isDirectory()) walk(full, re, acc);
    else if (re.test(e)) acc.push(full);
  }
  return acc;
}

const Q = "[\\x27\\x22]";
const RE_EXTERNAL = new RegExp("from\\\s+" + Q + "(?:" + Q + ")?", "u");

describe("红线 1 · core 零依赖纯函数包", () => {
  const pkg = readJson("packages/core/package.json");
  it("dependencies 必须为空对象", () => {
    expect(pkg.dependencies).toEqual({});
  });
  it("不得声明 peerDependencies / optionalDependencies", () => {
    expect(pkg.peerDependencies).toBeUndefined();
    expect(pkg.optionalDependencies).toBeUndefined();
  });
  it("core 源码不含任何非相对 import（外部包 / Node 内建）", () => {
    const files = walk(path.join(root, "packages/core/src"), /\.ts$/);
    expect(files.length).toBeGreaterThan(0);
    const bad: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      const re = new RegExp("from\\s+" + Q + "([^" + Q + "]+)" + Q, "gu");
      let m = re.exec(src);
      while (m !== null) {
        if (!m[1].startsWith(".")) bad.push(path.relative(root, f) + " -> " + m[1]);
        m = re.exec(src);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("红线 2 · web 不得依赖 core", () => {
  it("apps/web/package.json 无 @pole/core 依赖，且 @pole/* 只允许 contract", () => {
    const pkg = readJson("apps/web/package.json");
    const deps = {
      ...(pkg.dependencies as Record<string, string> | undefined),
      ...(pkg.devDependencies as Record<string, string> | undefined),
    };
    expect(deps["@pole/core"]).toBeUndefined();
    expect(Object.keys(deps).filter((k) => k.startsWith("@pole/") && k !== "@pole/contract")).toEqual([]);
  });
  it("apps/web 源码不出现 @pole/core 与 packages/core 路径", () => {
    const files = walk(path.join(root, "apps/web"), /\.(ts|tsx|js|html)$/);
    const hits: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      if (src.includes("@pole/core") || src.includes("packages/core")) hits.push(path.relative(root, f));
    }
    expect(hits).toEqual([]);
  });
  it("apps/web 源码不含 Excel 公式串与单元格字面量", () => {
    const files = walk(path.join(root, "apps/web/src"), /\.(ts|tsx)$/);
    const hits: string[] = [];
    const reFormula = new RegExp(Q + "=[^" + Q + "\n]{4,}[" + Q + "]", "u");
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      // 单元格字面量：形如 "灯杆受力计算!N302"
      const reCell = new RegExp(Q + "[^" + Q + "\n]{0,20}![A-Z]{1,2}[0-9]{2,}" + Q, "gu");
      if (reCell.test(src)) hits.push(path.relative(root, f) + " -> 单元格字面量");
      if (reFormula.test(src) && /[NMOJK]\d{2,}\*|SQRT\(/u.test(src)) hits.push(path.relative(root, f) + " -> 疑似公式串");
    }
    expect(hits).toEqual([]);
  });
  it("构建产物存在时必须通过圈扫", () => {
    const dist = path.join(root, "apps/web/dist");
    if (!existsSync(dist)) {
      expect(existsSync(dist)).toBeFalsy();
      return;
    }
    const assets = walk(dist, /\.(js|mjs|css|html)$/);
    expect(assets.length).toBeGreaterThan(0);
    const hits: string[] = [];
    const reCell = new RegExp(Q + "[^" + Q + "\n]{0,20}![A-Z]{1,2}[0-9]{2,}" + Q, "gu");
    for (const f of assets) {
      const src = readFileSync(f, "utf8");
      if (src.includes("@pole/core") || src.includes("packages/core")) hits.push(path.relative(root, f) + " -> 引用内核包");
      if (/G_PEAK|ZETA1|T1_COEF/.test(src)) hits.push(path.relative(root, f) + " -> 内核常量名");
      if (reCell.test(src)) hits.push(path.relative(root, f) + " -> 单元格字面量");
    }
    expect(hits).toEqual([]);
  });
});
