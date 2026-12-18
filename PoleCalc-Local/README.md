# PoleCalc-Local · 综合杆结构计算软件（免安装绿色版）

按《架构设计-综合杆结构计算软件-免安装便携版.md》实现的 P-Local 形态：
后端权威计算 + 数表快照主数据 + 瘦前端 + 单进程单端口，全绿（目录拷贝即用，零 npm 依赖、零外网调用）。

## 启动（无任何安装步骤）

1. 双击 `启动.bat` → 服务自启（后台一个最小化窗口，关掉它=停止服务），就绪后**自动打开浏览器**，全程零点击零确认（v1.5）；信任模式无登录页，本机访问即 owner。
2. 停止：关闭最小化服务窗口，或运行 `停止服务.bat`；数据全部在本目录 `data/` 内，整目录可拷贝/删除。
3. 口令/角色接口（/auth/*）保留用于 P-Team 共享实例形态，本地形态不启用。

运行环境：Node >= 22.5 且 < 25（优先用 `runtime/` 内随包 node.exe；无则用 PATH 中的 node，见 runtime/README.txt）。
浏览器：Edge/Chrome 近两个大版本。

## 目录
```
启动.bat / 停止服务.bat / 打开计算软件.url(自动生成)
runtime/    随包 Node 运行时位（可空，走系统 Node）
app/core    L0 内核：零依赖纯函数，数表注入（红线1/4）
app/app     L1 用例：S0~S11 编排、拓扑判环定 tier、六元组、重算/对比/影响预览
app/tables  数表快照：seed-v0.json + draft→review→publish 状态机
app/data    L4 主数据：node:sqlite(WAL) 主方言，JSON 追加式回退；audit 只追加
app/server  服务端：node:http 薄路由、角色/披露裁剪（序列化层）、静态托管、自检
app/adapters L3：.pole 导入导出、计算书 HTML 渲染、Excel 导入接口（本版 E_UNSUPPORTED）
app/cli     红线自证 verify:all / backup / shutdown / snapshot:publish
app/web     L2 瘦前端（零构建 ESM SPA；静态产物不含公式——红线2）
fixtures/   3 个合成用例 + selftest（退化不变量/parity/披露/审计/查重）
data/       唯一可写区（pole.db、backups、logs、locks、files）
```

## 自检命令（无 CI 环境的红线证明，§7.3）
```
node app/cli/pole.js verify:all     # 红线1/2/3/4 + 不变量 + 零外网引用 + 安全项，硬 FAIL 退出码 2
node fixtures/selftest.js           # 属性测试/parity/披露/审计/导入查重明细
node app/cli/pole.js backup         # VACUUM 备份 + sha256
```

## v1.9 修正
- 向导默认视图恢复为**立面**（平面/等轴测按钮切换保留）
- 启动时对 data/pole.db 自动做当日快照到 data/backups/auto-日期.db（保留 14 份），误删/损坏可还原
- 数据目录原则：任何升级替换整目录覆盖前，先备份 data/

## RITS 移植项（v1.7，对应调研后 MrNiu 圈选 A+B+C+D+F+G+H）
- A 模板库：侧栏「模板库」；案例结果区「存为模板」保存完整输入；「用模板新建案例」一键实例化（可继续计算/出报告）
- B DXF：结果区「导出 DXF 图」= R12 ASCII（图层 轴/杆/臂/基础/设备/标注，中文 \U+ 转义），AutoCAD/CASS 可开
- C XLSX（v1.8 报告级排版）：结果区「导出 XLSX」= 零依赖 OOXML + styles.xml——大标题合并、表头深蓝白字、全表细边框、判定满足绿底/不满足红底、键值灰底标签列、列宽定制、表头行冻结、数值 4 位小数格式（实测解包含 styles.xml 与 5 工作表，Excel/WPS 可开）
- D 量纲守卫：core/units.js 字段量纲注册表 + 运行时断言（非有限/非正即 E_DOMAIN，禁静默），强化 R-22 防线
- F 多视图：向导区「立面 / 平面 / 等轴测」切换，等轴测与平面按方位角投影，校核结果着色
- G 曲线：结果区「沿高度分布曲线」= 风压线荷载 q0(z) 与挠度 u(z) 双线 SVG（u 顶值与逐段合计恒等）
- H 单文件 exe（可选）：打包单文件exe.bat（Windows 自带 IExpress，含 runtime 后即为完全自包含；常规分发仍推荐 zip+启动.bat）

## 计算口径（v2.2 冻结，ADR-005 修订）
- 刚度判定：withWidth（乘 De）× perSegment（逐段叠加，含 θ·h 转角传递，Mohr 单位荷载积分主实现）× total；
  excel 线荷载口径、independent、mainPlusBase 全部作为并列对照输出。
- 案例管理（v1.3/v1.4）：「新建案例」+ 行内 × 软删除（回收站可恢复）；回收站「彻底删除」= 受控物理删除（需输入案例号确认，删前自动导出归档 JSON 到 data/backups 并记审计 sha256）
- 报告首句（v1.6）：1.1 使用范围固定为「本报告为{项目地区}{案例名}计算报告」，地区在「环境与总体」步填写（meta.region），未填显示 XX地区
- 打印（v1.4）：结果区「🖨 打印计算书」= 服务端按原《综合杆计算报告》章节版式（基本规定/风载荷原则/受力计算/基础验算叙述式）渲染并自动调起浏览器打印/另存 PDF；报告页内亦带打印按钮
- 构件全中文语义键（v1.1/1.2）：立杆段=基座/主杆/副杆；臂键三类=照明灯臂/横臂/小挑臂（armType 字段，臂表可选）；连接/设备键同为中文。旧英文键继续兼容，计算 id 不变
- 19 条校核（强度4/法兰2/螺栓6/刚度1/基础6）+ 拓扑分级 + D 系告警呈现 + 页脚固定量纲文案（§D-13.1）。
- 数表 v0 全部照抄基线文档与 9 份 dump（含 D11/G 系冲突原样标注），内核只吃注入快照。

## 范围声明（重要，勿误读）
- 本包是**架构等价的可运行实现**：9 份 Excel 的逐位 1e-9 回归、xlsx 直接导入、Playwright PDF、
  PyNite Tier1 sidecar 按架构 §9 假设 A-3/A-4/A-7 预留接口未启用；
- Tier1（闭合传力回路）自动检出并阻断提示；
- 输出结论用于设计参考前，请以计算书签字栏（§G.3 七项）完成口径确认。

## 数据与共享
每个案例 = 一次计算多份追加式 revision（六元组+resultHash）；导出 `.pole` JSON 包（含六元组、
可选内嵌数表快照）可在另一台机器/共享实例导入，同口径自动跳过、不同口径并存不覆盖（R-18）。
分享链接默认折叠公式（ADR-004），reviewer 可授权展开并落审计。

