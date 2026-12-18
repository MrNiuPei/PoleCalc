/**
 * L0 内核 — 领域模型与类型（零依赖、无 IO、无副作用）
 * 依据：设计方案 §2.1 五组输入 / §4.1~§4.4 数据结构；架构 v2.2 §A.2 分层红线、§C.4 数据模型骨架、§D-06R 六元组。
 *
 * 本轮为骨架：不含任何公式实现、不含任何规范数表常量、不含任何判定阈值推导。
 * 数表按 §C.3 硬规则 4「注入而非 import」，类型见 CodeTableSnapshot。
 */

// ---------- §4.1 枚举与单位约定 ----------

/** 地面粗糙度类别（N44），驱动 μz / βgz / I10 / kw / k / a1 */
export type Roughness = 'A' | 'B' | 'C' | 'D';

/** 截面形状（M46/M82/M154/M240、Q156 等） */
export type Shape =
  | '圆形' | '十六边形' | '十二边形' | '八边形' | '六边形' | '四边形' | '不规则截面' | '异形';

/** 材质（M48/M84/M156/M242） */
export type Material =
  | 'Q235' | 'Q355' | 'Q420' | 'Q460' | 'ASTM GR65' | '201不锈钢' | '铝合金'
  | '硬质铝合金T5' | '硬质铝合金T6';

/** 设备安装位置（P155） */
export type Mount = '灯臂' | '横臂';

export type SectionKey = 'subPoleBottom' | 'armRoot' | 'mainPoleBottom' | 'baseBottom';

export type MemberKey = 'subPole' | 'mainPole' | 'arm' | 'base';

export type PoleClass = 'A' | 'B' | 'C' | 'E' | 'F';

// ---------- §2.1 五组输入 ----------

/** G1 基本规定（灯杆受力计算 §一） */
export interface BasicsInput {
  /** 基本风压 w0, kN/m², N43 */
  w0: number;
  /** 地面粗糙度类别, N44 */
  roughness: Roughness;
  /** 永久荷载分项系数 γG, N45 */
  gammaG: number;
  /** 可变荷载分项系数 γQ, N46 */
  gammaQ: number;
  /** 设计使用年限（J48，报告文案） */
  serviceLife: 50 | 100;
  /** 结构安全等级（J49，报告文案） */
  safetyClass: '一级' | '二级' | '三级';
  /** 结构重要性系数 γ0（J50），默认 1.0 */
  gamma0: number;
  /** 报告文案：依据规范清单 */
  codes: string[];
}

/** G2 搭载设施（3.1 设备清单，表头 J155，数据行自 156 起，行数可变） */
export interface DeviceInput {
  id: string;
  /** 设备名称 J */
  name: string;
  /** 轴距 m，可负 K */
  offsetXM: number;
  /** 重量 kg L */
  massKg: number;
  /** 安装高度（绝对标高，自地面）m M */
  heightM: number;
  /** 迎风面积 m² N */
  areaM2: number;
  /** 安装位置 P */
  mount: Mount;
  /** 截面形状 Q */
  shape: Shape;
  /** 体型系数手填覆盖（U281/U283 等原表即手填 → D11） */
  muSOverride?: number;
}

/** G3 构件几何与材料（灯杆部件计算说明书 §一~§四） */
export interface MemberInput {
  key: MemberKey;
  /** 上口径 mm（L44/L80/L152/L238） */
  topDiaMm: number;
  /** 下口径 mm */
  bottomDiaMm: number;
  /** 壁厚 mm */
  thicknessMm: number;
  /** 长度/高度 mm */
  lengthMm: number;
  shape: Shape;
  material: Material;
  /** 体型系数手填覆盖（受力表 M303/N303/O303 中的字面值） */
  muSOverride?: number;
  /** 自重附加 kN：原表写在重量公式尾部的字面加项（M55 +0.3 / M91 +0.1 / M167 +0.35 / M253 +1.05+0.19*4） */
  weightAddKn: number[];
  /** 仅主杆：高度附加 m（M91 内 (M85+0.2)） */
  heightAddM?: number;
}

/** G4 连接副 — 法兰（部件表 §三·4/5、§四·4/5） */
export interface FlangeInput {
  shape: '圆形' | '四边形';
  /** 法兰长边 L m（M165/M251） */
  LM: number;
  /** 法兰短边 B m（N165/N251 原表为公式 =L → 派生，fixture 不入库） */
  BM?: number;
  /** 法兰实际厚 t m（O165/O251） */
  tRealM: number;
  /** 螺栓分布圆 l m（M168/M254） */
  boltPitchM: number;
  /** 螺栓直径 d mm（M169/M255） */
  boltDiaMm: number;
  /** 螺栓数量 n（M171/M257） */
  boltCount: number;
  /** 螺栓设计应力 σ MPa（M189=400 / M277=200） */
  sigmaDesignMpa: number;
  /** 弯矩系数 η（M197=0.0355 / M285=0.0273） */
  eta: number;
  /** 法兰 [fb] MPa（M199/M287=290） */
  fbDesignMpa: number;
  /** β 角由 n 推（6→30，8→45）；Q-15 未决 */
  betaDeg?: number;
}

/** G4 连接副 — 螺栓群 */
export interface BoltFatigueInput {
  /** ε 尺寸因数（L226=0.74） */
  eps: number;
  /** kt 螺纹制造工艺因数（L227=1） */
  kt: number;
  /** ku 受力不均匀因数（L228=1.5） */
  ku: number;
  /** σ-1t 试件疲劳极限 MPa（L229=160） */
  sigmaMinus1T: number;
  /** kσ 缺口应力集中因数（L230=3） */
  kSigma: number;
  /** Sa 安全因数（L231=2） */
  sa: number;
}

export interface BoltInput {
  /** [fd] 螺栓抗拉强度设计值 MPa（L222=400 / L312=200） */
  fdDesignMpa: number;
  /** 螺栓材质（L221「8.8级螺栓」/ L311「Q355」） */
  grade: string;
  /** FL 放大系数：原表 L213{=1.3*M209} 公式内字面量 1.3 */
  kFl: number;
  /** σd 复合系数：原表 L219{=1.3*L213*1000/L220} 公式内字面量 1.3 → 与 kFl 构成双重 1.3（D5） */
  kCompound: number;
  /** 相对刚度系数 CL/(CL+CV)（L234/L324=0.2，金属垫片） */
  clRatio: number;
  fatigue: BoltFatigueInput;
  /** 有效截面积 As mm²，默认 VLOOKUP(d,S2:T22,2,TRUE) → 派生，fixture 不入库 */
  asMm2?: number;
}

/** G5 独立基础（独立基础核算报告，隐藏表） */
export interface FoundationInput {
  /** 立柱高度 Hs m（D92） */
  HsM: number;
  /** 立柱长度 hc m（D93） */
  hcM: number;
  /** 立柱宽度 bc m（D94） */
  bcM: number;
  /** 基础底面长度 B m（D95，标签与 W=B²L/6 轴向需确认 Q-20） */
  BM: number;
  /** 基础底面宽度 L m（D96） */
  LM: number;
  /** 基础根部高度 H m（D97） */
  HM: number;
  /** 基础端部高度 h1 m（D98） */
  h1M: number;
  /** 地基承载力特征值 fak kPa（E137） */
  fakKpa: number;
  /** 宽度修正系数 ηb（E138） */
  etaB: number;
  /** 深度修正系数 ηd（E139） */
  etaD: number;
  /** 基底以下土重度 γ kN/m³（E140） */
  gammaKnM3: number;
  /** 基底以上加权平均重度 γm kN/m³（E141） */
  gammaMKnM3: number;
  /** 基础混凝土重度 γc kN/m³（E172=20，E155 另用 25 → Q-18） */
  gammaCKnM3: number;
  /** 摩擦系数 μ（E204 内嵌 0.25 / B210 文字） */
  mu: number;
  /** 综合分项系数（E147/E148=1.35，悬空未引用 → D20） */
  comboFactor?: number;
  concrete: { grade: string; fcMpa: number; ftMpa: number; coverMm: number };
  rebar: { grade: string; fyMpa: number };
  /** 荷载接口来源（D4：原表 E152/E154 断链时必须显式选择） */
  loadSource: 'excelRef' | 'baseBottom' | 'manual';
  manualLoads?: { PhKn: number; NKn: number; MkNm: number };
}

export interface CaseMeta {
  caseId: string;
  caseName: string;
  poleClass: PoleClass;
  /** 标注高度（10/11/15），仅用于归档与排序 */
  heightM: number;
  projectName: string;
  site: string;
  author: string;
  checker: string;
  date: string;
}

// ---------- §4.3 口径策略 ----------

export type PolicyMode = 'excelParity' | 'corrected' | 'manual';

export interface CalcPolicy {
  /** D1 主杆强度引用 */
  mainPoleStrengthRef: PolicyMode;
  /** D2 副杆 My 笔误 */
  subPoleMyTypo: PolicyMode;
  /** D3/D12 刚度评价模式：枚举沿用 §4.3，本轮默认 notEvaluated */
  stiffnessMode: 'notEvaluated' | 'formula' | 'off';
  /** D4/D15 基础荷载接口来源 */
  foundationLoadSource: 'excelRef' | 'baseBottom' | 'manual';
  /** D5 螺栓双重 1.3 两套并列（§6 取值 both；§4.3 声明为 PolicyMode 未含 both → 见待决清单） */
  boltDouble13: PolicyMode | 'both';
  /** D6 横臂放大系数 */
  armAmplification: { windMoment: number; gravityMoment: number; torque: number; selfWind: number };
  /** D7 法兰系数 */
  flangeCoeff: 4 | 5 | 6;
  /** D7 法兰荷载基准 */
  flangeLoadBasis: 'boltDesignStrength' | 'externalForce';
  /** D8 ΣXi² 位次 */
  boltSumXi: 'asWritten' | 'byCount';
  /** D9 主杆剪力含基座风载 */
  mainShearIncludeBaseWind: boolean;
  /** D10 数表查档方向 */
  codeLookup: { device: 'nextHigher'; member: 'prevLower' } | 'unified';
  /** D11 μs 口径 */
  muSMode: 'handFill' | 'byShape';
  /** D14 T1=0.013H 的 H 基准（Q-C 未决） */
  t1Basis: 'perSegment' | 'totalHeight';
  /** D16 γG 绑定来源 */
  gammaGBinding: 'handFill1.3' | 'fromBasics';
  /** D18 铝合金 E 取值（文本值，不参与计算） */
  aluminumE: 'table(70e11)' | '70e9';
  /** D17 判定文字呈现 */
  verdictText: 'both' | 'computedOnly';
}

/**
 * 默认策略。取值逐条来自设计方案 §6「可直接落码」代码块（MrNiu 2026-12-14 已确认）。
 * 唯一覆盖：stiffnessMode 由 §6 的 formula 改为 notEvaluated —— MrNiu 2026-12-14 新指令
 * 「暂时去除挠度计算部分」，并要求未评价项显示「未评价」（附录 B 验收硬标准④）。
 * §6 中的 deflectionAllow 与 §Z 冻结的 stiffnessLoadSource / v2.1 的 deflectionMethod
 * 同属挠度口径，本轮一并移除（未实现任何挠度计算，避免半成品占位）；
 * 其原始取值记录在 BUILD-NOTES.md §待决清单，恢复挠度时必须按 §Z 回填。
 */
export const DEFAULT_POLICY: CalcPolicy = {
  mainPoleStrengthRef: 'corrected',
  subPoleMyTypo: 'excelParity',
  stiffnessMode: 'notEvaluated',
  foundationLoadSource: 'baseBottom',
  boltDouble13: 'both',
  armAmplification: { windMoment: 2, gravityMoment: 3, torque: 3, selfWind: 3 },
  flangeCoeff: 5,
  flangeLoadBasis: 'boltDesignStrength',
  boltSumXi: 'asWritten',
  mainShearIncludeBaseWind: true,
  codeLookup: { device: 'nextHigher', member: 'prevLower' },
  muSMode: 'handFill',
  t1Basis: 'perSegment',
  gammaGBinding: 'handFill1.3',
  aluminumE: 'table(70e11)',
  verdictText: 'both',
};

// ---------- §4.2 输入对象 ----------

export interface ProjectInput {
  schemaVersion: '1.0';
  meta: CaseMeta;
  /** G1 */
  basics: BasicsInput;
  /** G2 */
  devices: DeviceInput[];
  /** G3，arm 可缺省（F类15m 无横臂） */
  members: Partial<Record<MemberKey, MemberInput>>;
  /** G4 */
  armFlange?: FlangeInput;
  boltArm?: BoltInput;
  baseFlange: FlangeInput;
  boltBase: BoltInput;
  /** G5 */
  foundation: FoundationInput;
  policy: CalcPolicy;
  /** v2.2 §C.4 / §D-12：数表快照 id，历史案例不可空 */
  codeTableSnapshotId: string;
}

// ---------- §C.3 硬规则 4：数表注入（类型，不含任何数表数据） ----------

export interface CodeTableSnapshot {
  snapshotId: string;
  contentHash: string;
  status: 'draft' | 'review' | 'published' | 'retired';
  baseSnapshotId?: string;
  author?: string;
  reviewer?: string;
  publishedAt?: string;
  note?: string;
}

// ---------- §D-06R 六元组 ----------

export interface SixTuple {
  schemaVersion: string;
  engineVersion: string;
  policyHash: string;
  inputHash: string;
  codeTableSnapshotId: string;
  runtimeFingerprint: string;
  /** §D-11 拓扑分级 */
  tier: 0 | 1 | 2;
}

