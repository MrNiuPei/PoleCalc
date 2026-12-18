/**
 * 前端可执行的输入契约 —— **只做本地域检查**（必填 / 枚举 / 单位后缀 / 资料已写明的范围）。
 * 依据：架构 §D-05R「客户端可以保留域检查（必填、范围、t ≥ D/2 薄壁失效、螺栓直径区间等），
 *       不得做任何求值」；§X-A 把即时校验拆成 本地域检查 与 需服务端返回的口径告警 两类。
 *
 * 纪律：本文件不得出现任何公式、规范取值、判定阈值推导。
 * 资料未给出范围的字段只校验「有限数值 + 必填 + 符号允许」，其余留 TODO 到待决清单。
 */

import { z } from 'zod';

export const roughnessSchema = z.enum(['A', 'B', 'C', 'D']);

export const shapeSchema = z.enum([
  '圆形', '十六边形', '十二边形', '八边形', '六边形', '四边形', '不规则截面', '异形',
]);

export const materialSchema = z.enum([
  'Q235', 'Q355', 'Q420', 'Q460', 'ASTM GR65', '201不锈钢', '铝合金', '硬质铝合金T5', '硬质铝合金T6',
]);

export const mountSchema = z.enum(['灯臂', '横臂']);

export const memberKeySchema = z.enum(['subPole', 'mainPole', 'arm', 'base']);

export const poleClassSchema = z.enum(['A', 'B', 'C', 'E', 'F']);

/** 有限数值；正数约束仅在资料写明处使用（§3.2「面积 > 0」等） */
const finite = z.number().finite();
const positiveFinite = z.number().finite().positive();
const nonNegativeFinite = z.number().finite().nonnegative();

export const basicsSchema = z
  .object({
    /** w0 kN/m²，N43。资料未给许可区间 → TODO 待决 */
    w0: nonNegativeFinite,
    roughness: roughnessSchema,
    gammaG: finite,
    gammaQ: finite,
    serviceLife: z.union([z.literal(50), z.literal(100)]),
    safetyClass: z.enum(['一级', '二级', '三级']),
    gamma0: finite,
    codes: z.array(z.string().min(1)),
  })
  .strict();

export const deviceSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    /** 轴距 m，可负（A类11m K157=−0.9） */
    offsetXM: finite,
    massKg: nonNegativeFinite,
    heightM: nonNegativeFinite,
    /** §3.2 行内即时校验：面积 > 0 */
    areaM2: positiveFinite,
    mount: mountSchema,
    shape: shapeSchema,
    muSOverride: finite.optional(),
  })
  .strict();

export const memberSchema = z
  .object({
    key: memberKeySchema,
    /** 口径与壁厚单位 mm（§4.1 命名规则：xxxMm 后缀区分单位） */
    topDiaMm: positiveFinite,
    bottomDiaMm: positiveFinite,
    thicknessMm: positiveFinite,
    lengthMm: positiveFinite,
    shape: shapeSchema,
    material: materialSchema,
    muSOverride: finite.optional(),
    weightAddKn: z.array(finite),
    heightAddM: finite.optional(),
  })
  .strict();

export const flangeSchema = z
  .object({
    shape: z.enum(['圆形', '四边形']),
    /** L/B/t/分布圆单位 m（§2.1 G4 单位列） */
    LM: positiveFinite,
    BM: positiveFinite.optional(),
    tRealM: positiveFinite,
    boltPitchM: positiveFinite,
    /** 螺栓直径单位 mm */
    boltDiaMm: positiveFinite,
    boltCount: z.number().int().positive(),
    /** σ设计 MPa */
    sigmaDesignMpa: positiveFinite,
    eta: finite,
    fbDesignMpa: positiveFinite,
    betaDeg: finite.optional(),
  })
  .strict();

export const boltFatigueSchema = z
  .object({
    eps: finite,
    kt: finite,
    ku: finite,
    sigmaMinus1T: finite,
    kSigma: finite,
    sa: finite,
  })
  .strict();

export const boltSchema = z
  .object({
    fdDesignMpa: positiveFinite,
    grade: z.string().min(1),
    kFl: finite,
    kCompound: finite,
    clRatio: finite,
    fatigue: boltFatigueSchema,
    asMm2: positiveFinite.optional(),
  })
  .strict();

export const foundationSchema = z
  .object({
    HsM: finite,
    hcM: positiveFinite,
    bcM: positiveFinite,
    BM: positiveFinite,
    LM: positiveFinite,
    HM: positiveFinite,
    h1M: positiveFinite,
    fakKpa: positiveFinite,
    etaB: finite,
    etaD: finite,
    gammaKnM3: finite,
    gammaMKnM3: finite,
    gammaCKnM3: finite,
    mu: finite,
    comboFactor: finite.optional(),
    concrete: z
      .object({
        grade: z.string().min(1),
        fcMpa: finite,
        ftMpa: finite,
        coverMm: nonNegativeFinite,
      })
      .strict(),
    rebar: z.object({ grade: z.string().min(1), fyMpa: finite }).strict(),
    /** D4：原表 E152/E154 断链时必须由用户选择来源 */
    loadSource: z.enum(['excelRef', 'baseBottom', 'manual']),
    manualLoads: z
      .object({ PhKn: finite, NKn: finite, MkNm: finite })
      .strict()
      .optional(),
  })
  .strict();

export const policyModeSchema = z.enum(['excelParity', 'corrected', 'manual']);

export const policySchema = z
  .object({
    mainPoleStrengthRef: policyModeSchema,
    subPoleMyTypo: policyModeSchema,
    /** §4.3 枚举原样；本轮默认 notEvaluated（MrNiu 2026-12-14 新指令） */
    stiffnessMode: z.enum(['notEvaluated', 'formula', 'off']),
    foundationLoadSource: z.enum(['excelRef', 'baseBottom', 'manual']),
    boltDouble13: z.union([policyModeSchema, z.literal('both')]),
    armAmplification: z
      .object({
        windMoment: finite,
        gravityMoment: finite,
        torque: finite,
        selfWind: finite,
      })
      .strict(),
    flangeCoeff: z.union([z.literal(4), z.literal(5), z.literal(6)]),
    flangeLoadBasis: z.enum(['boltDesignStrength', 'externalForce']),
    boltSumXi: z.enum(['asWritten', 'byCount']),
    mainShearIncludeBaseWind: z.boolean(),
    codeLookup: z.union([
      z.object({ device: z.literal('nextHigher'), member: z.literal('prevLower') }).strict(),
      z.literal('unified'),
    ]),
    muSMode: z.enum(['handFill', 'byShape']),
    t1Basis: z.enum(['perSegment', 'totalHeight']),
    gammaGBinding: z.enum(['handFill1.3', 'fromBasics']),
    aluminumE: z.enum(['table(70e11)', '70e9']),
    verdictText: z.enum(['both', 'computedOnly']),
  })
  .strict();

export const caseMetaSchema = z
  .object({
    caseId: z.string().min(1),
    caseName: z.string().min(1),
    poleClass: poleClassSchema,
    heightM: positiveFinite,
    projectName: z.string(),
    site: z.string(),
    author: z.string(),
    checker: z.string(),
    date: z.string(),
  })
  .strict();

export const projectInputSchema = z
  .object({
    schemaVersion: z.literal('1.0'),
    meta: caseMetaSchema,
    basics: basicsSchema,
    devices: z.array(deviceSchema).min(1),
    members: z
      .object({
        subPole: memberSchema.optional(),
        mainPole: memberSchema.optional(),
        arm: memberSchema.optional(),
        base: memberSchema.optional(),
      })
      .strict(),
    armFlange: flangeSchema.optional(),
    boltArm: boltSchema.optional(),
    baseFlange: flangeSchema,
    boltBase: boltSchema,
    foundation: foundationSchema,
    policy: policySchema,
    /** §D-12.4 历史锁定：不可空 */
    codeTableSnapshotId: z.string().min(1),
  })
  .strict();

export type BasicsSchema = z.infer<typeof basicsSchema>;
export type DeviceSchema = z.infer<typeof deviceSchema>;
export type MemberSchema = z.infer<typeof memberSchema>;
export type FlangeSchema = z.infer<typeof flangeSchema>;
export type BoltSchema = z.infer<typeof boltSchema>;
export type FoundationSchema = z.infer<typeof foundationSchema>;
export type PolicySchema = z.infer<typeof policySchema>;
export type ProjectInputSchema = z.infer<typeof projectInputSchema>;
