import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

// 服务端最小契约测试（本轮返回 fixture 预置结果，不含任何公式实现）。
async function req(role?: string) {
  const app = buildApp();
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: "/api/v1/cases/A类10m综合杆-计算报告_1/compute",
    headers: role === undefined ? {} : { "x-pole-role": role },
  });
  await app.close();
  return res;
}

describe("POST /cases/:id/compute", () => {
  it("返回 19 条 check 与阶段标注", async () => {
    const res = await req("editor");
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.checks.length).toBe(19);
    expect(body.kernelStage).toBe("S3/S4");
    expect(body.resultOrigin).toBe("fixture-preset");
  });

  it("editor / reviewer 见全量 trace（ADR-004）", async () => {
    for (const role of ["editor", "reviewer"]) {
      const body = (await req(role)).json();
      expect(body.disclosure).toBe("full");
      const withFormula = body.checks.filter((c: { formula?: string }) => typeof c.formula === "string" && c.formula.length > 0);
      expect(withFormula.length).toBeGreaterThan(0);
    }
  });

  it("viewer / tablePublisher 折叠公式原文与代入式", async () => {
    for (const role of ["viewer", "tablePublisher"]) {
      const body = (await req(role)).json();
      expect(body.disclosure).toBe("folded");
      for (const c of body.checks) {
        expect(c.formula).toBeUndefined();
        for (const n of c.inputs ?? []) expect(n.substitution).toBeUndefined();
      }
      // 折叠态仍可核验：保留来源单元格
      const kept = body.checks.find((c: { sourceCells?: string[] }) => (c.sourceCells ?? []).length > 0);
      expect(kept).toBeTruthy();
    }
  });

  it("未知角色按最小权限处理", async () => {
    const res = await req("someone-else" as never);
    expect(res.statusCode).toBe(403);
  });

  it("未知案例返回 E_CASE_NOT_FOUND", async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: "POST", url: "/api/v1/cases/不存在/compute", headers: { "x-pole-role": "editor" } });
    await app.close();
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("E_CASE_NOT_FOUND");
  });
});

describe("验收硬标准④ · 刚度不得显示满足", () => {
  it("stiffness.pole 在任何角色下都是 not-evaluated / 未评价", async () => {
    for (const role of ["editor", "reviewer", "viewer", "tablePublisher"]) {
      const body = (await req(role)).json();
      const stiff = body.checks.find((c: { id: string }) => c.id === "stiffness.pole");
      expect(stiff).toBeTruthy();
      expect(stiff.verdict).toBe("not-evaluated");
      expect(stiff.verdictText).toBe("未评价");
      expect(stiff.value).toBe(null);
      expect(stiff.ratio).toBe(null);
    }
  });
});

describe("其余契约端点", () => {
  it("GET /cases 列出 9 份 fixture 案例", async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: "GET", url: "/api/v1/cases", headers: { "x-pole-role": "viewer" } });
    await app.close();
    expect(res.statusCode).toBe(200);
    expect(res.json().cases.length).toBe(9);
  });

  it("POST /cases 非法输入走 E_INPUT_DOMAIN", async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/cases",
      headers: { "x-pole-role": "editor", "content-type": "application/json" },
      payload: JSON.stringify({ schemaVersion: "1.0" }),
    });
    await app.close();
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("E_INPUT_DOMAIN");
  });

  it("GET /engine/fingerprint 返回实例指纹（§D-08R）", async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({ method: "GET", url: "/api/v1/engine/fingerprint" });
    await app.close();
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.runtimeFingerprint.includes(process.versions.node)).toBeTruthy();
    expect(body.kernelStage).toBe("S3/S4");
  });

  it("POST /calculate 明确返回内核未实现（不假造结果）", async () => {
    const app = buildApp();
    await app.ready();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/calculate",
      headers: { "x-pole-role": "editor", "content-type": "application/json" },
      payload: JSON.stringify({ schemaVersion: "1.0" }),
    });
    await app.close();
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("E_INPUT_DOMAIN");
  });
});
