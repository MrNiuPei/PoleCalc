import { describe, expect, it } from "vitest";
import { projectInputSchema, utilizationTier, disclosureForRole, projectCheck, projectTraceNode, WIZARD_STEPS, UTILIZATION_THRESHOLDS } from "./index.js";

describe("zod 本地域检查（不含公式）", () => {
  const base = {
    schemaVersion: "1.0",
    meta: { caseId: "c1", caseName: "n", poleClass: "A", heightM: 10, projectName: "", site: "", author: "", checker: "", date: "" },
    basics: { w0: 0.75, roughness: "B", gammaG: 1.3, gammaQ: 1.5, serviceLife: 50, safetyClass: "二级", gamma0: 1, codes: [] },
    devices: [{ id: "d1", name: "主灯", offsetXM: 0.9, massKg: 30, heightM: 11, areaM2: 0.3, mount: "灯臂", shape: "不规则截面" }],
    members: {},
    baseFlange: { shape: "圆形", LM: 0.6, tRealM: 0.025, boltPitchM: 0.48, boltDiaMm: 42, boltCount: 8, sigmaDesignMpa: 200, eta: 0.0273, fbDesignMpa: 290 },
    boltBase: { fdDesignMpa: 200, grade: "Q355", kFl: 1.3, kCompound: 1.3, clRatio: 0.2, fatigue: { eps: 0.74, kt: 1, ku: 1.5, sigmaMinus1T: 160, kSigma: 3, sa: 2 } },
    foundation: { HsM: 1, hcM: 0.8, bcM: 0.8, BM: 2.5, LM: 2.5, HM: 0.3, h1M: 0.3, fakKpa: 110, etaB: 0, etaD: 1, gammaKnM3: 8, gammaMKnM3: 16, gammaCKnM3: 20, mu: 0.25, concrete: { grade: "C30", fcMpa: 14.33, ftMpa: 1.433, coverMm: 50 }, rebar: { grade: "HRB400", fyMpa: 400 }, loadSource: "baseBottom" },
    policy: { mainPoleStrengthRef: "corrected", subPoleMyTypo: "excelParity", stiffnessMode: "notEvaluated", foundationLoadSource: "baseBottom", boltDouble13: "both", armAmplification: { windMoment: 2, gravityMoment: 3, torque: 3, selfWind: 3 }, flangeCoeff: 5, flangeLoadBasis: "boltDesignStrength", boltSumXi: "asWritten", mainShearIncludeBaseWind: true, codeLookup: { device: "nextHigher", member: "prevLower" }, muSMode: "handFill", t1Basis: "perSegment", gammaGBinding: "handFill1.3", aluminumE: "table(70e11)", verdictText: "both" },
    codeTableSnapshotId: "v0",
  };

  it("合法输入通过", () => {
    const r = projectInputSchema.safeParse(base);
    if (!r.success) throw new Error(JSON.stringify(r.error.issues.slice(0, 5)));
    expect(r.success).toBeTruthy();
  });

  it("必填缺失被拒", () => {
    const bad = structuredClone(base);
    delete (bad.basics as Record<string, unknown>).w0;
    expect(projectInputSchema.safeParse(bad).success).toBe(false);
  });

  it("枚举外取值被拒（粗糙度 E）", () => {
    const bad = structuredClone(base);
    (bad.basics as Record<string, unknown>).roughness = "E";
    expect(projectInputSchema.safeParse(bad).success).toBe(false);
  });

  it("§3.2 行内校验：迎风面积必须 > 0", () => {
    const bad = structuredClone(base);
    (bad.devices[0] as Record<string, unknown>).areaM2 = 0;
    expect(projectInputSchema.safeParse(bad).success).toBe(false);
  });

  it("轴距允许为负（A类11m K157=−0.9）", () => {
    const ok = structuredClone(base);
    (ok.devices[0] as Record<string, unknown>).offsetXM = -0.9;
    expect(projectInputSchema.safeParse(ok).success).toBeTruthy();
  });

  it("非有限数值被拒", () => {
    const bad = structuredClone(base);
    (bad.basics as Record<string, unknown>).w0 = Number.NaN;
    expect(projectInputSchema.safeParse(bad).success).toBe(false);
  });

  it("未知字段被拒（strict，防止把派生值偷偷塞进输入）", () => {
    const bad = structuredClone(base);
    (bad as Record<string, unknown>).derivedLeak = 1;
    expect(projectInputSchema.safeParse(bad).success).toBe(false);
  });
});

describe("利用率分色（§3.4 阈值 70/95/100）", () => {
  it("四档 + 未评价 + 错误", () => {
    expect(UTILIZATION_THRESHOLDS).toEqual({ okMax: 70, watchMax: 95, highMax: 100 });
    expect(utilizationTier(0.7, "pass")).toBe("ok");
    expect(utilizationTier(0.8, "pass")).toBe("watch");
    expect(utilizationTier(0.95, "pass")).toBe("watch");
    expect(utilizationTier(0.96, "pass")).toBe("high");
    expect(utilizationTier(1.0, "pass")).toBe("high");
    expect(utilizationTier(1.01, "fail")).toBe("over");
    expect(utilizationTier(null, "not-evaluated")).toBe("not-evaluated");
    expect(utilizationTier(0.5, "error")).toBe("error");
  });
  it("未评价优先于数值：有 ratio 也不得着色为满足", () => {
    expect(utilizationTier(0.5, "not-evaluated")).toBe("not-evaluated");
  });
});

describe("披露分级（ADR-004）", () => {
  it("角色映射", () => {
    expect(disclosureForRole("editor")).toBe("full");
    expect(disclosureForRole("reviewer")).toBe("full");
    expect(disclosureForRole("viewer")).toBe("folded");
    expect(disclosureForRole("tablePublisher")).toBe("folded");
  });
  it("折叠态剥离公式原文与代入式，保留数值/判定/来源单元格", () => {
    const node = { symbol: "βz", value: 1.65, sourceCell: "S!N302", substitution: "1+2*2.5*0.14" };
    const p = projectTraceNode(node, "folded");
    expect(p.substitution).toBeUndefined();
    expect(p.sourceCell).toBe("S!N302");
    expect(p.value).toBe(1.65);
    const check = { id: "x", title: "t", symbol: "s", value: 1, limit: 2, unit: "", ratio: 0.5, verdict: "pass" as const, verdictText: "满足", formula: "=M1*M2", inputs: [node] };
    const c = projectCheck(check, "folded");
    expect(c.formula).toBeUndefined();
    expect(c.verdict).toBe("pass");
    expect(projectCheck(check, "full").formula).toBe("=M1*M2");
  });
  it("向导五步与 §2.1 G1~G5 对齐", () => {
    expect(WIZARD_STEPS.map((s) => s.key)).toEqual(["basics", "devices", "members", "connections", "foundation"]);
  });
});
