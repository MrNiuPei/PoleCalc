# P-Local（免安装绿色便携版）架构设计要点

> 基线：《架构选型-综合杆结构计算软件》v2.2 冻结版 §A/§B/§C/§D/§E/§Z；骨架 `pole-calc/` 实测。
> 标注：**【文档】**=v2.2 已写明 ｜ **【推断】**=本文新增判断 ｜ **【调研】**=外部资料或仓库实测。

## 1 便携目录树（包名与 §C.1 一致）

```
PoleCalc-Local/                  zip 解包即用；不装 Node、不写注册表、不要管理员
├─ PoleCalc.cmd / start.url      启动器：探测空闲端口、写 URL、拉起默认浏览器
├─ runtime/node-<锁小版本>-win-x64/   随包 Node 运行时（§E.2「运行时目录+应用目录+启动脚本」）
├─ app/                          esbuild 单文件产物（§E.3-2，不用 SEA/Bun）
│  ├─ server.mjs                 @pole/server + @pole/app（单进程：API/鉴权/静态托管/渲染）
│  ├─ core.mjs                   @pole/core，零依赖纯函数（红线1 的载体）
│  ├─ tables.mjs / adapters.mjs  @pole/tables、@pole/adapters
│  ├─ web/                       @pole/web 构建产物 = 红线2 的扫描对象
│  ├─ cli.mjs                    @pole/cli：verify/import/export/snapshot 子命令
│  └─ manifest.json              依赖闭包 + 每文件 SHA-256（离线自证的数据源）
├─ fixtures/                     @pole/fixtures：9 份 golden + 17 条断言（红线3 被测数据）
├─ tables/seed-v0.json           内置 v0 快照，主数据损坏时的只读回退（§D-12.2-4）
├─ fonts/  licenses/             字体全内嵌（禁 CDN）；第三方许可清单（R-05）
└─ data/                         唯一可写区：pole.db(+wal/shm)、files/、backups/、logs/、locks/
```

【文档】§C.1 九包全部落位、一一对应，不新增包；services/fem 不进默认包（Q-H：v1 只做 tier 检测+阻断）。【推断】app 与 server 合成一个 server.mjs，但 manifest 分两条目，使两形态依赖图同构、红线扫描口径一致。【调研】现仓库 web/cli 在 apps/、fixtures 在 tests/，与 §C.1 的 packages/ 措辞不符；包名 @pole/* 不变，物理目录按 §C.1。

## 2 模块职责与对外接口

| 模块 | 职责 | 对外接口 |
|---|---|---|
| core | 规范求值、policy、trace、excelMap；数表只作入参 | `runCalculation(input,{codeTableSnapshot,policy})→{checks,trace}`、`resolveCodeTables(snapshot,roughness)`、`checkSpec(id)`/`CHECK_IDS`(19)/`DEFAULT_POLICY`、类型 `ProjectInput/CaseResult/SixTuple/TraceNode`【文档 §C.1/C.3＋骨架实测】 |
| contract | web↔server 唯一通道与披露投影 | zod `projectInputSchema` 等域检查、`API_PREFIX`、`ApiErrorCode`、`disclosureForRole`、`projectCheck/projectTraceNode`、`utilizationTier`、`WIZARD_STEPS` |
| app | S0~S11 编排、拓扑判环、六元组、批量、ReportModel | `computeCase()`、`detectTopology()→{tier,isTree,cycles[]}`、`computeSixTuple()`、`recompute(atSnapshot|current)`、`impactPreview()` |
| tables | 快照读写与 diff | `resolveSnapshot(id)`、`diffSnapshots(a,b)`、`publishSnapshot()`、seed v0 导入 |
| server | 路由/角色/披露裁剪/静态托管/渲染调度 | 见下方路由清单 |
| web | 五步向导、本地域检查、结果卡、SVG 立面示意 | `api.cases.list/create/compute(id,{snapshotId})`、`api.fingerprint()`；不得 import core |
| adapters | 格式翻译 | `importWorkbook()`、`packPole()/unpackPole()`、`renderReport(fmt)` |
| cli | 免 CI 自证与运维 | `pole verify:all|parity|purity|dist|offline`、`fixtures:gen`、`snapshot publish`、`backup|restore` |

**HTTP 路由**（均 `/api/v1`；前 8 条【文档 §A.5】，其余为快照/分享/便携新增）：`POST /cases`、`GET /cases`、`GET /cases/:id`、`POST /cases/:id/calculate`、`POST /calculate`（无状态试算，入参含 `codeTableSnapshotId`）、`POST /compare`、`POST /import`、`GET /cases/:id/revisions`、`GET|POST /code-tables/snapshots`、`GET /code-tables/snapshots/:id/diff`、`POST …/publish`、`POST …/impact-preview`、`GET /engine/fingerprint`、`POST /share-links`、`GET /share/:token`、`POST /share-links/:token/expand`（reviewer 授权展开，落审计）、`POST /reports/:id/export`、`GET /health`、`POST /local/shutdown`。【调研】骨架契约测试用 `POST /cases/:id/compute`，与文档 `/calculate` 异名，开工前须二选一并记 ADR 附录。错误体九码：原四类 + `E_SNAPSHOT_NOT_FOUND`/`E_TOPOLOGY_INDETERMINATE`/`E_LOCK_CONFLICT`【文档】+ `E_KERNEL_NOT_IMPLEMENTED`/`E_CASE_NOT_FOUND`【调研】。【推断】P-Local 无登录面：本机即 owner，角色由启动器注入，仅用于披露分级与审计，不作访问控制——与 §D-13.2「对本机使用者无效」一致。

## 3 绿色版「落选 / 降级」决策清单

| 选型 | 处置 | 保留边界与理由 |
|---|---|---|
| Fastify ^5 | **保留** | 单进程给 API+静态托管，只占一个端口【文档 §B.2】；只用 router/hooks/inject，插件收在 static+cookie。**降级备选** `node:http` 薄路由，路由表与 DTO 不变，代价是手写校验。落选 NestJS、Express【文档】。 |
| React+Vite+antd 5 | **保留，只进产物不进工具链** | 包内无 node_modules/vite/tsc，构建在发布机完成【推断】。落选 Next/SSR、PWA/SW（F2 已取消）、Tauri/Electron（F3 不需要，浏览器即壳）【文档】。「零构建」裸方案仅在要求包内可改 UI 时启用。 |
| Playwright/puppeteer PDF | **降级为可选附加包** | 需随包浏览器内核，~150 MB 量级【文档 §B.0-6】，与绿色包体积冲突，受限终端下 spawn 易被拦。P-Local 主路径 = 服务端渲染同一 HTML 模板 → 浏览器打印存 PDF【文档 §B.2】；DOCX 走 docxtemplater（纯 JS 无原生依赖）**保留服务端主路径**。启动探测 plugins/chromium/，缺失即回退；Typst 为第二候选【文档】。 |
| 存储 node:sqlite/JSON | **保留 SQLite，ORM 降级** | 驱动首选 `node:sqlite`（内建零依赖、无 ABI 风险；免 flag 与否以随包 runtime 实测）【调研】；回退 better-sqlite3（按 Node 小版本带 prebuild）【推断】。**Prisma 落选**（额外引擎二进制/首启下载）；Drizzle 可留（仅编译期）。再降档 = JSON/JSONL+追加式 revision，只作只读演示，仍须保 contentHash 与 published 不可原地改【文档 C.3/L4】。 |
| TypeScript | **保留，不改语言** | 换 Python/Rust 会把 1e-9 逐位对照降为容差对照，摧毁验收资产【文档 §B.1/D-04R】；「免安装」≠「免构建」，包只带编译产物。【推断】不走「随包直跑 .ts」的类型擦除：抬高 Node 下限、语法受限、且让 core 纯净纪律失去编译期约束。Node 小版本升级 = 口径变更事件【文档 §D-08R】。 |
| Node SEA / Bun compile | **落选** | SEA 为 Stability 1.1 且仅支持 CJS 单脚本；Bun 单文件 50~100 MB 且有限制【文档 §X-B+调研】。 |

## 4 四条红线在免安装包内的自证（无 CI）

随包 cli 提供 `pole verify:all`，每条产出 `data/logs/verify-<n>.json`；启动横幅显示 PASS/FAIL，任一 FAIL 即只允许只读查看、拒绝计算。【推断】
1. **红线1 core 零依赖**：断言 manifest 中 core 条目 `dependencies=[]`；再用随包 runtime 以只读/无网权限模式跑 9 份 fixture，断言无 IO 访问（权限 flag 的实验状态须实测；不可用则退化为「临时目录解包+断网+断言无文件写入」）。注：`packages/core` 已声明 `verify:purity`，但 `scripts/` 下尚无该文件——便携版必须自带。【调研】
2. **红线2 web 产物无 core**：对 `app/web/**` 做字符串圈扫（`@pole/core`/`packages/core` 路径、内核常量名、单元格字面量 `![A-Z]{1,2}\d{2,}`、`=…` 公式串）+ manifest 依赖图断言。【文档】只扫静态产物，HTTP 响应体与动态 trace 不判违规（§C.3 v2.1 澄清）。
3. **红线3 跨宿主逐位相同**：`pole verify:parity` 同一 fixture 分别走「CLI 直调 core」与「本机 HTTP 经 server 路由」，断言 resultHash 相等且 19 条 check 逐字段相等，落 parity.json（替代 v1 五引擎位级 CI）【文档 §C.3-3/D-08R】。
4. **红线4 数表注入而非 import**：金丝雀测试——复制快照、改一个值后重算，断言结果变化且可定位到 trace 节点；再扫 core 产物中的已知数表字面量（0.0933/3.1416/2.718 等）出现即违规。这是免 CI 下唯一能证伪「内核偷读当前版本」的手段。【推断】
附两条便携专属：**0a 零外网**——断网起站+访问首页，断言 0 条外部请求【文档 §E.3-3】；**0b 自包含**——包目录外无写入（除 data/、logs/），且 data/ 拷到别机可原样运行。【推断】

## 5 数据存储与 `.pole` 包格式

- 库：`data/pole.db`（WAL），表 `case / case_revision(追加) / code_table_def / code_table_item / code_table_snapshot / audit / report_archive / share_link / user_role`。【推断】P-Local 单写者仍保留 revisionNo 乐观锁与软锁语义，使两形态 schema 同构、`.pole` 往返无方言。
- 大对象不入库：原件与导出的 PDF/DOCX 存 `data/files/<sha256>`，DB 只存哈希引用 ⇒ 备份=拷目录；迁移前自动写 `data/backups/`。【推断】
- `.pole` = zip（JSON 单文件为可读档替代）：`manifest.json`(formatVersion, kind=case|tableset|bundle, producer=engineVersion+runtimeFingerprint) + `input.json`(ProjectInput，codeTableSnapshotId 不可空) + `result.json`(CaseResult 含 six/tier/resultHash) + `tables/<snapshotId>.json`(可选内嵌快照副本，离机复现关键) + `trace.json`(按导出角色与 disclosure 决定是否含公式原文) + `report.html|pdf|docx` + `audit.jsonl` + `checksums.txt`(成员 SHA-256 + 整包 JCS 规范化哈希)【文档 §D-06R/E.4】。
- 导入语义：按 `inputHash+policyHash+codeTableSnapshotId` 查重，相同跳过、不同并存并提示「同案例不同口径」，绝不静默覆盖（R-18）；缺快照 id 又无内嵌副本 ⇒ 标「口径未知，结论不可复现」并禁作签发正本【文档 §D-06R】。数表包以新快照并列导入、不合并不覆盖（A/B 城市取值可共存）【文档 §E.4】。

## 6 运行环境要求

- Node：由随包 runtime 决定，用户机无需安装。发布基线沿用仓库 `engines: >=24.17.0 <25`【调研】；24.x 已于 2026-10-20 进维护期、EOL 2028-04-30【文档+调研】⇒ 交付合同须写「EOL 前不换运行时；换 = 口径变更 + 重跑全套 fixture + 影响预览」【文档 §D-08R】。用 `node:sqlite` 时下限需实测复核。
- 体积/资源：基础包 ~150 MB 量级（运行时 ~80 MB+产物+字体）【文档 §B.1/B.0】；PDF 附加包另加 ~150 MB【文档】；按单机单用户设计，不承诺高可用（R-17 以 P-Local 自身作应急档）。
- 浏览器：仅需系统已装的 Chromium 内核浏览器（Edge/Chrome 近 2 个大版本）；必须走 `http://127.0.0.1:<port>`（ESM 产物不能用 file://）；IE 与旧信创内核不在支持范围。【推断】
- Windows 行为：① 全程 UTF-8，案例名含中文空格是常态，路径用数组式 API、禁拼 shell 串；② 端口占用自动换端口并更新 start.url；③ 数据目录在网盘同步目录或只读的 Program Files ⇒ 启动检测并拒绝，防 WAL 损坏；④ 单实例锁（data/locks+pid）；⑤ 不写注册表、不落 AppData，杀软/EDR 首启需说明与签名建议；⑥ 断电靠 WAL 恢复+启动前备份；⑦ 报告时间按 UTC+8 页脚标注。【推断】
- 不进包：AGPL/OpenSeesPy 等授权受限项（Tier1 只用 MIT PyNite 且以 sidecar 单独交付）【文档 R-05】；任何 CDN/字体/统计请求【文档 §E.3】。

## 需父代理裁决的两点
1. 路由名 `/calculate`（文档）vs `/compute`（骨架测试）不一致，本文按文档写，建议记入 ADR 附录。【调研】
2. PDF 定位：若送审要求 PDF 为正本，则 P-Local 需在「打印降级为默认」与「必带 Chromium 附加包」间显式择一；属冻结态内可下调项，不改架构形态。【推断】