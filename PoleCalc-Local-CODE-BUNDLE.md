# PoleCalc-Local 完整代码合订本（v2.0）

v2.0 立面高度实时联动+标高级联（改段顶/底相邻段自动衔接，三视图即时重绘）；v1.9 默认视图回立面+启动自动备份；v1.9.1 修复 results.js 注入损坏导致的白屏（根因：数组未 join 直接作替换串），门禁新增 web-syntax / web-import-graph 两项硬检查（12 项）。
包内文件 21 个（不含 data）。

---

## README.md
> 用途：# PoleCalc-Local · 综合杆结构计算软件（免安装绿色版）

```js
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
` ` `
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


```

---

## app/adapters/dxf.js
> 用途：L3 adapters/dxf.js — DXF R12 导出（B 项，零依赖：LINE/CIRCLE/TEXT+图层；中文标签走 \U+ 转义供 CAD 正确显示）

```js
// L3 adapters/dxf.js — DXF R12 导出（B 项，零依赖：LINE/CIRCLE/TEXT+图层；中文标签走 \U+ 转义供 CAD 正确显示）
const LAYERS = { AXIS: 7, POLE: 1, ARM: 3, BASE: 5, DEVICE: 6, ANNOT: 2 };
function t(s) {
  let out = '';
  for (const ch of String(s)) { const cp = ch.codePointAt(0); out += cp < 128 ? ch : '\\U+' + cp.toString(16).toUpperCase().padStart(4, '0'); }
  return out;
}
function line(x1, y1, x2, y2, layer) { return [0, 'LINE', 8, layer, 10, x1, 20, y1, 11, x2, 21, y2]; }
function text(x, y, str, hh, layer) { return [0, 'TEXT', 8, layer, 10, x, 20, y, 40, hh || 8, 1, t(str), 72, 0, 11, x, 21, y]; }
function circle(x, y, r, layer) { return [0, 'CIRCLE', 8, layer, 10, x, 20, y, 40, r]; }
export function exportDxf(input, result) {
  if (!input || !input.members) { const e = new Error('缺少输入'); e.code = 'E_VALIDATION'; throw e; }
  const out = [];
  const push = (pairs) => { for (let i = 0; i < pairs.length; i += 2) out.push(String(pairs[i]), String(pairs[i + 1])); };
  push([0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 0, 'ENDSEC']);
  push([0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, Object.keys(LAYERS).length]);
  for (const name of Object.keys(LAYERS)) push([0, 'LAYER', 2, name, 70, 0, 62, LAYERS[name], 6, 'CONTINUOUS']);
  push([0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES']);
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => (a.elevBottom ?? a.zb ?? 0) - (b.elevBottom ?? b.zb ?? 0));
  const arms = input.members.filter(m => m.kind === 'arm');
  let Htop = 1;
  for (const v of vs) Htop = Math.max(Htop, v.elevTop ?? v.zt ?? 0);
  const S = 60; const z2y = (z) => z * S; const X = 220;
  push(line(X - 160, z2y(0), X + 320, z2y(0), 'AXIS'));
  const step = Math.max(1, Math.round(Htop / 10));
  for (let z = step; z <= Htop; z += step) push(line(X - 10, z2y(z), X + 10, z2y(z), 'AXIS'), text(X + 16, z2y(z) - 3, z + 'm', 6, 'ANNOT'));
  for (const v of vs) {
    const zb = v.elevBottom ?? v.zb ?? 0, zt = v.elevTop ?? v.zt ?? 0;
    const wpx = Math.max(10, ((v.dBottomMm ?? (v.dBottom || 0) * 1000) / 1000) * 55);
    const wpt = Math.max(8, ((v.dTopMm ?? (v.dTop || 0) * 1000) / 1000) * 55);
    push(line(X - wpx / 2, z2y(zb), X - wpt / 2, z2y(zt), 'POLE'), line(X + wpx / 2, z2y(zb), X + wpt / 2, z2y(zt), 'POLE'),
      line(X - wpx / 2, z2y(zb), X + wpx / 2, z2y(zb), 'POLE'), line(X - wpt / 2, z2y(zt), X + wpt / 2, z2y(zt), 'POLE'),
      text(X - wpx / 2 - 150, z2y((zb + zt) / 2), (v.key || '') + ' ' + (v.shape || '') + ' ' + (v.material || '') + ' t' + (v.tMm ?? Math.round((v.t || 0) * 1000)), 7, 'ANNOT'));
  }
  for (const a of arms) {
    const za = a.attachElev ?? Htop;
    const lenM = (a.lengthMm ?? (a.len || 0) * 1000) / 1000;
    const dir = Math.cos(((a.azimuthDeg || 0) * Math.PI) / 180) >= 0 ? 1 : -1;
    push(line(X, z2y(za), X + dir * lenM * S * 0.6, z2y(za), 'ARM'), circle(X + dir * lenM * S * 0.6, z2y(za), 5, 'ARM'),
      text(X + dir * lenM * S * 0.3, z2y(za) + 8, (a.key || '') + ' ' + (a.armType || '横臂') + ' L=' + lenM.toFixed(1), 7, 'ANNOT'));
  }
  for (const d of (input.devices || [])) {
    const off = Math.abs((d.offsetM || 0)) * S * 0.6;
    push(circle(X + off, z2y(d.stationElev), 6, 'DEVICE'), text(X + off + 9, z2y(d.stationElev) - 3, (d.key || '') + ' A=' + (d.area || '-'), 6, 'ANNOT'));
  }
  const g = input.ground || {};
  const bx = 560, by = 0, bw = Math.max(30, (g.B || 2) * 45), bl = Math.max(30, (g.L || 2) * 45);
  push(text(bx, by + bl + 50, '基础平面 BASE PLAN  Fk=' + ((result && result.geo && result.geo.Nk) || '-') + ' kN  Mk=' + ((result && result.geo && result.geo.Mk) || '-') + ' kN·m', 9, 'ANNOT'));
  push(line(bx, by, bx + bw, by, 'BASE'), line(bx + bw, by, bx + bw, by + bl, 'BASE'), line(bx + bw, by + bl, bx, by + bl, 'BASE'), line(bx, by + bl, bx, by, 'BASE'),
    circle(bx + bw / 2, by + bl / 2, Math.min(bw, bl) * 0.34, 'BASE'),
    text(bx, by - 14, (g.B || '-') + ' x ' + (g.L || '-') + ' m  cover ' + (g.depth || '-') + ' m', 8, 'ANNOT'));
  push(text(X - 160, z2y(Htop) + 60, (input.meta && (input.meta.region ? input.meta.region + ' ' : '') + (input.meta && input.meta.name || '')) + '  立面示意 ELEVATION (1:' + Math.round(1000 / S) + ')', 12, 'ANNOT'));
  push([0, 'ENDSEC', 0, 'EOF']);
  return out.join('\r\n') + '\r\n';
}
```

---

## app/adapters/excelimport.js
> 用途：L3 adapters/excelimport.js — .xlsx 直接导入显式未实现（A-4/R-06 独立里程碑）；dump 文本解析骨架已就位可复用

```js
// L3 adapters/excelimport.js — .xlsx 直接导入显式未实现（A-4/R-06 独立里程碑）；dump 文本解析骨架已就位可复用
export async function importWorkbook(buffer, opts) {
  var e = new Error('xlsx 直接导入未在本便携版实现；导入锚点+拓扑重建为完整版里程碑（架构 §4.1 A-4）。请使用 .pole 包导入。');
  e.code = 'E_UNSUPPORTED';
  throw e;
}
export function importDumpText(text) {
  var cells = {};
  var lines = String(text).split('\n');
  for (var i = 0; i < lines.length; i++) {
    var m = /^R\d+ \| (.+)$/.exec(lines[i].trim());
    if (!m) continue;
    var parts = m[1].split(' ; ');
    for (var j = 0; j < parts.length; j++) {
      var c = /^([A-Z]+\d+)(?:\{=(.*?) => (.*?)\}|=(.*?))?$/.exec(parts[j].trim());
      if (c) cells[c[1]] = { formula: c[2] || null, cached: c[3] !== undefined ? c[3] : (c[4] || null) };
    }
  }
  return cells;
}
```

---

## app/adapters/polepack.js
> 用途：L3 adapters/polepack.js — .pole 包（JSON 单文件；六元组+可选内嵌快照；导入按 inputHash+policyHash+snapshotId 查重，绝不静默覆盖 R-18/§E.4）

```js
// L3 adapters/polepack.js — .pole 包（JSON 单文件；六元组+可选内嵌快照；导入按 inputHash+policyHash+snapshotId 查重，绝不静默覆盖 R-18/§E.4）
import { jcsHash } from '../app/jcs.js';
import { mergePolicy } from '../core/domain.js';
export const POLE_FORMAT = 'pole-json-1';
function coreInputHash(input) { return jcsHash({ environment: input.environment, members: input.members, devices: input.devices, connections: input.connections, ground: input.ground }); }
function slimResult(r, disclosure) {
  var out = { checks: r.checks, six: r.six, tier: r.tier, method: r.method, resultHash: r.resultHash, snapshotId: r.snapshotId, computedAt: r.computedAt, warnings: r.warnings, selfCheck: r.selfCheck, topology: r.topology, geo: r.geo };
  if (disclosure === 'full') out.trace = r.trace;
  return out;
}
export function packPole(store, caseId, revNo, opts) {
  opts = opts || {};
  var embedTables = opts.embedTables !== false;
  var disclosure = opts.disclosure || 'folded';
  var actor = opts.actor || 'local';
  var revs = store.listRevisions(caseId);
  var rev = revs.find(function (r) { return r.no === revNo; }) || revs[revs.length - 1];
  if (!rev) throw Object.assign(new Error('无 revision 可导出'), { code: 'E_NOT_FOUND' });
  var caseRow = store.getCase(caseId);
  var snapshot = embedTables && rev.result.snapshotId ? store.getSnapshot(rev.result.snapshotId) : null;
  var pack = {
    formatVersion: POLE_FORMAT, kind: 'case',
    manifest: { producer: store.engineVersion + '/' + (rev.result.six ? rev.result.six.runtimeFingerprint : 'unknown'), exportedAt: new Date().toISOString(), exportedBy: actor, disclosure: disclosure },
    meta: { id: caseRow.id, name: caseRow.name, created: caseRow.created },
    input: rev.input || JSON.parse(caseRow.input),
    result: slimResult(rev.result, disclosure),
    tables: snapshot ? { snapshotId: snapshot.snapshotId, contentHash: snapshot.contentHash, status: snapshot.status, data: snapshot.data } : null
  };
  pack.checksums = { input: coreInputHash(pack.input), result: rev.result.resultHash || null, tables: pack.tables ? pack.tables.contentHash : null };
  store.auditAppend({ actor: actor, action: 'pole.export', target: 'case:' + caseId + '#' + rev.no });
  return pack;
}
export function unpackPole(store, pack, opts) {
  opts = opts || {};
  var actor = opts.actor || 'local';
  if (!pack || pack.formatVersion !== POLE_FORMAT) throw Object.assign(new Error('非 .pole JSON 包'), { code: 'E_VALIDATION' });
  var inputHash = coreInputHash(pack.input);
  var policyHash = pack.result && pack.result.six ? pack.result.six.policyHash : jcsHash(pack.input.policy || {});
  var snapId = pack.tables ? pack.tables.snapshotId : (pack.result && pack.result.snapshotId) || null;
  if (!snapId) { var e = new Error('包缺 codeTableSnapshotId 且无内嵌快照——口径未知、结论不可复现，禁作签发正本（§D-06R）'); e.code = 'E_DOMAIN'; throw e; }
  var localSnapId = snapId;
  if (pack.tables) {
    var snaps = store.listSnapshots();
    var existing = snaps.find(function (s) { return s.content_hash === pack.tables.contentHash; });
    if (existing) localSnapId = existing.id;
    else {
      var s2 = store.insertSnapshot({ status: 'draft', base: null, author: actor, note: '导入自 .pole 包（原 ' + snapId + '，status=' + pack.tables.status + '，保留双快照并列 §E.4）', data: pack.tables.data });
      localSnapId = s2.snapshotId;
      if (pack.tables.status === 'published') store.markPublished(localSnapId, pack.tables.contentHash, { actor: actor, second: 'import-preserved', note: s2.note });
    }
  }
  var cases = store.listCases();
  for (var i = 0; i < cases.length; i++) {
    var rev = store.latestRevision(cases[i].id);
    if (!rev || !rev.result.six) {
      // 无计算历史的案例：按存量 input/policy 判重（仍不覆盖）
      try {
        var raw = store.getCase(cases[i].id);
        var cin = raw.input ? JSON.parse(raw.input) : null;
        if (cin && coreInputHash(cin) === inputHash) {
          var cp2 = jcsHash(mergePolicy(cin.policy || {}));
          if (cp2 === policyHash) { store.auditAppend({ actor: actor, action: 'pole.import-skip-dup', target: 'case:' + cases[i].id }); return { action: 'skipped', caseId: cases[i].id, note: '同口径案例已存在，跳过（R-18 不覆盖）' }; }
          var cid2 = store.createCase(cases[i].name + '（不同口径）', pack.input, actor);
          return { action: 'coexist', caseId: cid2, note: '同案例不同口径并存（R-18）' };
        }
      } catch (eDup) { }
      continue;
    }
    var six = rev.result.six;
    if (six.inputHash === inputHash && six.policyHash === policyHash && six.codeTableSnapshotId === localSnapId) {
      store.auditAppend({ actor: actor, action: 'pole.import-skip-dup', target: 'case:' + cases[i].id });
      return { action: 'skipped', caseId: cases[i].id, note: '同口径已存在，跳过（R-18 不覆盖）' };
    }
    if (six.inputHash === inputHash && (six.policyHash !== policyHash || six.codeTableSnapshotId !== localSnapId)) {
      var id = store.createCase(cases[i].name + '（不同口径）', pack.input, actor);
      store.auditAppend({ actor: actor, action: 'pole.import-coexist', target: 'case:' + id, ref: 'case:' + cases[i].id });
      return { action: 'coexist', caseId: id, note: '同案例不同口径：并存提示，未静默覆盖（R-18）' };
    }
  }
  var nid = store.createCase((pack.meta && pack.meta.name) || '导入案例', pack.input, actor);
  store.auditAppend({ actor: actor, action: 'pole.import', target: 'case:' + nid });
  return { action: 'created', caseId: nid, snapshotId: localSnapId };
}
```

---

## app/adapters/report.js
> 用途：L3 adapters/report.js — 计算书渲染（v1.4 版式对齐原《综合杆-计算报告》章节骨架：基本规定/风载荷原则/受力计算/基础载荷/基础验算/溯源/签字/页脚；单模板 legacy/generic 自适应）

```js
// L3 adapters/report.js — 计算书渲染（v1.4 版式对齐原《综合杆-计算报告》章节骨架：基本规定/风载荷原则/受力计算/基础载荷/基础验算/溯源/签字/页脚；单模板 legacy/generic 自适应）
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
function fmtN(v, sg) { sg = sg || 6; if (v == null) return '-'; if (Array.isArray(v)) return v.map((x) => fmtN(x, sg)).join(', '); if (typeof v === 'object') return JSON.stringify(v); if (!Number.isFinite(v)) return v === Infinity ? '∞' : '-'; var s = Number(v.toPrecision(sg)); return (Math.abs(s) < 1e-4 && s !== 0) ? s.toExponential(4) : String(s); }
export const FOOTER_STIFFNESS_WARNING = '风致挠度判定采用物理口径：风压标准值已乘等效直径 De 换算为线荷载（kN/m）。对照列按 kN/m2 直接代入，数值放大约 1/De 倍（本组 1.3~3.9 倍），仅作保守侧参考展示，不作为判定依据。容许挠度按全高口径 total；原表 main+base 口径为模板残留值（九份恒定，未随杆高更新）。本项按逐段叠加计算（含下段转角 θ·h 传递），与原表 u_x 的两项装配不等价。';
export const FOOTER_REF_NOTE = '原表刚度链合计与判定单元为 #REF!，本项无可对照的 Excel 合计基线；分段项级局部对照见溯源区。';
export const SIGN_ITEMS = ['刚度口径改判确认（v2.2：判定=乘De+逐段叠加+total；对照=不乘De）', 'D5 螺栓双重 1.3', 'D6 横臂 ×2/×3 放大系数', 'D1/D15 强度引用改正（7.2→263.1 翻案）', 'D7/D8 法兰容量法与 ΣXi² 位次', 'tier 标注（Tier1 单独签署）', '数表快照发布签署'];
export function renderReportHtml(caseMeta, result, opts) {
  opts = opts || {};
  var disclosure = opts.disclosure || 'full';
  var profile = opts.profile || 'generic';
  var input = opts.input || {};
  var env = input.environment || {};
  var six = result.six || {};
  var H = [];
  H.push('<!doctype html><html lang=zh><head><meta charset=utf-8><title>' + esc(caseMeta.name) + ' · 受力计算报告</title><style>' + REPORT_CSS + '</style>');
  H.push('<scr' + 'ipt>if(/[?&]print=1/.test(location.search)){window.addEventListener("load",function(){setTimeout(function(){window.print();},350);});}</scr' + 'ipt></head><body>');
  H.push('<div class=printbar><button onclick="window.print()">🖨 打印 / 另存 PDF</button></div>');
  H.push('<h1>' + esc(caseMeta.name) + ' 受力计算报告</h1>');
  H.push('<p class=sub>版式：' + esc(profile === 'legacy' ? 'legacy（四段单臂同构）' : 'generic（任意段数/多臂）') + ' · 生成 ' + esc(result.computedAt) + ' · 软件 PoleCalc-Local v1.4</p>');
  H.push('<h2>一、 基本规定</h2>');
    var meta = input.meta || {};
  var regionTxt = meta.region || 'XX地区';
  var reportTxt = meta.name || caseMeta.name || 'XX';
  H.push('<p>1.1 使用范围：本报告为' + esc(regionTxt) + esc(reportTxt) + '计算报告，适用于该地区杆身（含横臂/灯臂）结构设计与校核；杆件为树状传力（Tier' + esc(result.tier) + '，方法：' + esc(result.method) + '）。</p>');
  H.push('<table class=kv><tr><td>（1）基本风压 w0（重现期按项目取）</td><td class=num>' + fmtN(env.w0) + ' kN/m²</td><td>（2）地面粗糙度类别</td><td>' + esc(env.roughness) + '</td></tr>');
  H.push('<tr><td>（3）永久荷载分项系数 γG</td><td class=num>' + fmtN(env.gammaG || 1.3) + '</td><td>（4）可变荷载分项系数 γQ</td><td class=num>' + fmtN(env.gammaQ || 1.5) + '</td></tr></table>');
  H.push('<p>1.3 设计标准：设计使用年限 50 年；结构安全等级二级；结构重要性系数 1.0。（沿用原报告模板默认，如项目另有约定以项目为准）</p>');
  H.push('<p>1.4 设计规范：《建筑结构载荷规范》GB50009；《钢结构设计规范》GB50017；《高耸结构设计规范》GB50135；《架空送电线路钢管杆设计技术规范》DLT5130；《综合杆设施技术标准》DG/T 08-2362；《建筑地基基础设计规范》GB50007；《机械设计手册 第五版》。</p>');
  H.push('<h2>二、 风载荷计算原则</h2>');
  H.push('<p>2.1 搭载设施风载荷标准值：wk0 = w0·μz·βgz·μs（μz/βgz 按安装高度查表上取，h≤5m 取 5m 档）；设计值 wk = γQ·wk0；风力 F = wk·A。</p>');
  H.push('<p>2.2 杆件主体风载荷标准值：wk0 = w0·βz·μs·μz（μz 按构件段参考高度查表下取）。</p>');
  H.push('<p>2.3 风振系数：βz = 1 + 2·g·I10·Bz·√(1+R²)，Bz = k·H^a1·ρz·ρx·φ1/μz；T1=0.013H（本段口径），ρz=10√(H+60·e^(−H/60)−60)/H，ρx 按 B&gt;2H 截断。表内常数 3.1416/2.718 按原表取值（禁 Math.PI）。</p>');
  H.push('<h2>三、 受力计算</h2>');
  if ((input.devices || []).length) {
    H.push('<p>3.1 搭载设施信息</p><table><tr><th>设施</th><th>挂接</th><th class=num>标高m</th><th class=num>面积m²</th><th class=num>μs</th><th class=num>wk0</th><th class=num>F标准kN</th><th class=num>F设计kN</th><th class=num>自重kN</th></tr>');
    for (const d of input.devices) {
      const w = findDevTrace(result, d.key);
      H.push('<tr><td>' + esc(d.key) + '</td><td>' + esc(d.hostMemberKey) + '</td><td class=num>' + fmtN(d.stationElev, 4) + '</td><td class=num>' + fmtN(d.area, 4) + '</td><td class=num>' + fmtN(d.muS, 3) + '</td><td class=num>' + fmtN(w && w.wk0) + '</td><td class=num>' + fmtN(d.area * (w ? w.wk0 : 0)) + '</td><td class=num>' + fmtN(d.area * (w ? w.wk0 : 0) * (env.gammaQ || 1.5)) + '</td><td class=num>' + fmtN(d.weightKN, 4) + '</td></tr>');
    }
    H.push('</table>');
  }
  H.push('<p>3.2 结构件信息（截面特性）</p><table><tr><th>构件</th><th>形状</th><th>材质</th><th class=num>上/下口径mm</th><th class=num>壁厚mm</th><th class=num>H·L m</th><th class=num>De m</th><th class=num>Ag m²</th><th class=num>Ix m⁴</th><th class=num>自重kN</th></tr>');
  for (const m of (input.members || [])) {
    const t = findMemberProps(result, m.key);
    H.push('<tr><td>' + esc(m.key) + (m.armType ? '（' + esc(m.armType) + '）' : '') + '</td><td>' + esc(m.shape) + '</td><td>' + esc(m.material) + '</td><td class=num>' + fmtN(m.dTopMm != null ? m.dTopMm : m.dTop * 1000, 4) + '/' + fmtN(m.dBottomMm != null ? m.dBottomMm : m.dBottom * 1000, 4) + '</td><td class=num>' + fmtN(m.tMm != null ? m.tMm : m.t * 1000, 3) + '</td><td class=num>' + fmtN(m.kind === 'arm' ? (m.lengthMm != null ? m.lengthMm / 1000 : m.len) : (m.elevTop - m.elevBottom), 4) + '</td><td class=num>' + fmtN(t && t.De) + '</td><td class=num>' + fmtN(t && t.Ag) + '</td><td class=num>' + fmtN(t && t.Ix, 7) + '</td><td class=num>' + fmtN(t && t.weight) + '</td></tr>');
  }
  H.push('</table>');
  H.push('<p>3.3 风压计算（段/臂：双口径并列，判定=乘 De）</p><table><tr><th>构件</th><th class=num>μz</th><th class=num>βz或βgz</th><th class=num>μs</th><th class=num>wk0 kN/m²</th><th class=num>wk 设计</th><th class=num>q0=wk0·De(判定)</th><th class=num>q0=wk0(对照)</th></tr>');
  for (const m of (input.members || [])) {
    const w = findSegTrace(result, m.key);
    if (!w) continue;
    H.push('<tr><td>' + esc(m.key) + '</td><td class=num>' + fmtN(w.muZ, 4) + '</td><td class=num>' + fmtN(w.betaZ, 4) + '</td><td class=num>' + fmtN(w.muS, 3) + '</td><td class=num>' + fmtN(w.wk0) + '</td><td class=num>' + fmtN(w.wk) + '</td><td class=num>' + fmtN(w.q0std) + '</td><td class=num>' + fmtN(w.q0std_excel) + '</td></tr>');
  }
  H.push('</table>');
  H.push('<p>3.4 结构件受力分析（设计值；标准值见溯源。横臂 ×2/×3 放大 policy：' + esc(JSON.stringify((result.policy || {}).armAmplification || [2, 3, 3, 3])) + '）</p><table><tr><th>截面（底部/根部）</th><th class=num>压力N kN</th><th class=num>弯矩M kN·m</th><th class=num>扭矩T kN·m</th><th class=num>剪力V kN</th></tr>');
  const secs = result.sections || {};
  for (const key of Object.keys(secs)) {
    const f = secs[key];
    H.push('<tr><td>' + esc(f.memberKey) + (f.role === 'arm' ? ' 根部' : ' 底部') + '</td><td class=num>' + fmtN(f.Ndes) + '</td><td class=num>' + fmtN(f.Mdes) + '</td><td class=num>' + fmtN(f.Tdes) + '</td><td class=num>' + fmtN(f.Vdes) + '</td></tr>');
  }
  H.push('</table>');
  H.push('<p>3.5 校核结果汇总（' + result.checks.filter(c => c.hasVerdict).length + ' 项判定）</p><table class=checks><tr><th>组</th><th>校核</th><th class=num>值</th><th class=num>容许</th><th class=num>利用率</th><th>判定</th></tr>');
  var badList = [];
  for (const r0 of result.checks) {
    var cls = r0.verdict === 'pass' ? 'ok' : r0.verdict === 'fail' ? 'bad' : 'info';
    if (r0.verdict === 'fail') badList.push(r0.title || r0.id);
    H.push('<tr class=' + cls + '><td>' + esc(r0.group) + '</td><td>' + esc(r0.title || r0.id) + '</td><td class=num>' + fmtN(r0.value) + '</td><td class=num>' + (r0.allow == null ? '-' : fmtN(r0.allow)) + '</td><td class=num>' + (r0.utilization == null ? '-' : (r0.utilization * 100).toFixed(1) + '%') + '</td><td>' + (r0.verdict === 'pass' ? '满足' : r0.verdict === 'fail' ? '不满足' : '数值') + '</td></tr>');
  }
  H.push('</table><p>结论：' + (badList.length ? '以下 ' + badList.length + ' 项不满足，需调整后复核：' + esc(badList.join('、')) : '各项校核均满足要求。') + '（A-7：与 9 份 Excel 逐位回归不在本便携版范围，本表为架构等价实现输出）</p>');
  var st = null; for (const c2 of result.checks) if (c2.id === 'stiffness.pole') st = c2;
  if (st) {
    H.push('<p>风致挠度各段贡献表（判定 ' + esc(st.method) + ' / 容许口径 ' + esc(st.allowBasis) + '）</p><table><tr><th>段</th><th class=num>EI</th><th class=num>段顶弯矩</th><th class=num>本段转角θ</th><th class=num>θ·h 传递</th><th class=num>本段挠度</th><th class=num>累计</th></tr>');
    for (const s2 of (st.segments || [])) H.push('<tr><td>' + esc(s2.memberKey) + '</td><td class=num>' + fmtN(s2.EI, 7) + '</td><td class=num>' + fmtN(s2.mTop) + '</td><td class=num>' + fmtN(s2.thetaOwn, 5) + '</td><td class=num>' + fmtN(s2.thetaTransfer, 5) + '</td><td class=num>' + fmtN(s2.selfU, 5) + '</td><td class=num>' + fmtN(s2.cumulativeU, 5) + '</td></tr>');
    var cmp = st.compare || {};
    H.push('<tr class=sum><td>合计/判定</td><td></td><td></td><td></td><td class=num>' + fmtN(cmp.independentExcess, 5) + '</td><td class=num>' + fmtN(cmp.independent, 5) + '</td><td class=num><b>' + fmtN(st.value, 5) + '</b> &lt; ' + fmtN(st.allow, 5) + '</td></tr></table>');
    H.push('<p class=note>对照：excel 口径 u=' + fmtN(cmp.excelCaliber, 5) + '；mainPlusBase 容许=' + fmtN(cmp.mainPlusBase, 5) + '。</p>');
  }
  var geo = result.geo || {};
  H.push('<h2>四、 基础载荷情况</h2><table class=kv><tr><td>竖向力标准值 Fk（含基础自重与覆土）</td><td class=num>' + fmtN(geo.Nk) + ' kN</td><td>基底弯矩标准值 Mk</td><td class=num>' + fmtN(geo.Mk) + ' kN·m</td></tr>');
  H.push('<tr><td>水平力标准值 Ph</td><td class=num>' + fmtN(geo.Ph) + ' kN</td><td>基底面积 A / 抵抗矩 W</td><td class=num>' + fmtN(geo.A) + ' / ' + fmtN(geo.W) + '</td></tr>');
  H.push('<tr><td>地基承载力修正值 fa=1.2fa 容许</td><td class=num>' + fmtN(geo.fa) + ' / ' + fmtN((geo.fa || 0) * 1.2) + ' kPa</td><td>偏心距 e</td><td class=num>' + fmtN(geo.e) + ' m</td></tr></table>');
  H.push('<h2>五、 基础结构验算</h2>');
  pushNarrative(H, result, geo);
  H.push('<h2>告警与呈现纪律</h2><ul>');
  for (const w2 of (result.warnings || [])) { var msg = w2.msg === 'STIFFNESS_CALIBER_WARNING' ? 'D12 量纲口径告警见页脚固定文案' : w2.msg; H.push('<li>[' + esc(w2.id) + '] ' + esc(w2.field || '') + '：' + esc(msg) + '</li>'); }
  H.push('</ul>');
  H.push('<h2>溯源区（受控披露：' + esc(disclosure) + '）</h2>');
  H.push(disclosure === 'full' ? renderTrace(result.trace) : '<p class=note>该访问级别默认折叠公式原文与代入式，仅显示符号、数值、来源与判定；可由 reviewer 授权展开（落审计）。</p>' + renderTraceFolded(result.trace));
  H.push('<h2>版本戳六元组</h2><table class=six>');
  var sixKeys = ['schemaVersion', 'engineVersion', 'policyHash', 'inputHash', 'codeTableSnapshotId', 'runtimeFingerprint'];
  for (const kk of sixKeys) H.push('<tr><td>' + kk + '</td><td>' + esc(six[kk]) + '</td></tr>');
  H.push('</table><p class=note>数表快照：' + esc(opts.snapshotLabel || six.codeTableSnapshotId) + '；同实例复现=哈希相等，跨实例=相对容差 1e-9。</p>');
  H.push('<h2>口径确认（签字栏 · §G.3）</h2><table class=sign><tr><th>#</th><th>事项</th><th>签字</th><th>日期</th></tr>');
  for (let i = 0; i < SIGN_ITEMS.length; i++) H.push('<tr><td>' + (i + 1) + '</td><td>' + esc(SIGN_ITEMS[i]) + '</td><td style=width:110px></td><td style=width:110px></td></tr>');
  H.push('</table>');
  H.push('<footer class=warn><p><b>量纲与口径告警（固定文案）：</b>' + FOOTER_STIFFNESS_WARNING + '</p><p>' + FOOTER_REF_NOTE + '</p><p>本报告由 PoleCalc-Local 服务端渲染；runtimeFingerprint=' + esc(six.runtimeFingerprint) + '；已签发报告不追改，口径变更须出新版本并标注「口径已变更」。</p></footer></body></html>');
  return H.join('\n');
}
function findDevTrace(result, key) { const n = walkTrace(result.trace, key + '.设施风压'); if (!n) return null; const wk0 = n.value; const wk = childVal(n, 'wk'); return { wk0: wk0, wk: wk }; }
function findSegTrace(result, key) { const n = walkTrace(result.trace, key + '.构件风振链'); if (!n) return null; return { wk0: n.value, betaZ: childVal(n, 'βz'), muZ: childVal(n, 'μz'), muS: childVal(n, 'μs'), wk: childVal(n, 'wk'), q0std: childVal(n, 'q0线(withWidth)'), q0std_excel: childVal(n, 'q0线(excel)') }; }
function findMemberProps(result, key) { const n = walkTrace(result.trace, key + '.截面特性'); return n ? n.value : null; }
function walkTrace(nodes, symbol) { for (const n of (nodes || [])) { if (n.symbol === symbol) return n; const c = walkTrace(n.children, symbol); if (c) return c; } return null; }
function childVal(n, sym) { if (!n || !n.children) return null; for (const c of n.children) if (c.symbol === sym) return c.value; return null; }
function pushNarrative(H, result, geo) {
  const g = {}; for (const c of result.checks) if (c.group === 'foundation') g[c.id] = c;
  const okTxt = (c) => c ? (c.verdict === 'pass' ? '满足要求' : '不满足要求') : '未评';
  if (g['foundation.pCentric']) H.push('<p>5.1 轴心荷载作用：p=(Fk+Gk)/A=' + fmtN(g['foundation.pCentric'].value) + ' kPa ≤ 1.2fa=' + fmtN(g['foundation.pCentric'].allow) + ' kPa，' + okTxt(g['foundation.pCentric']) + '。（GB50007 式 5.2.2-1/5.2.1）</p>');
  if (g['foundation.pkEcc']) { const pk = (g['foundation.pkEcc'].compare || {}); H.push('<p>5.2 偏心荷载作用：pkmax=' + fmtN(g['foundation.pkEcc'].value) + ' kPa，pkmin=' + fmtN(pk.pkmin) + ' kPa（式 5.2.2-2）。' + ((pk.pkmin != null && pk.pkmin < 0) ? '基底出现负应力，零压力区宽度 a=' + fmtN(g['foundation.zeroZone'] && g['foundation.zeroZone'].value) + ' m ≤ B/6=' + fmtN(g['foundation.zeroZone'] && g['foundation.zeroZone'].allow) + ' m，' + okTxt(g['foundation.zeroZone']) + '；应力重组 pkmax=' + fmtN(g['foundation.recomb'] && g['foundation.recomb'].value) + ' kPa ≤ 1.2fa，' + okTxt(g['foundation.recomb']) + '。' : '基底全截面受压，无需零应力区验算。') + '</p>'); }
  if (g['foundation.overturn']) H.push('<p>5.3 抗倾覆：(B/2)/e=' + fmtN(g['foundation.overturn'].value) + ' ≥ 1.6，' + okTxt(g['foundation.overturn']) + '。</p>');
  if (g['foundation.slide']) H.push('<p>5.4 抗滑动：设基底摩擦系数 0.25，Nk·μ/Ph=' + fmtN(g['foundation.slide'].value) + ' ≥ 1.2，' + okTxt(g['foundation.slide']) + '。</p>');
}
function renderTrace(nodes) {
  var one = function (n) {
    return '<li><b>' + esc(n.symbol) + '</b> = ' + esc(fmtN(n.value, 10)) + (n.unit ? ' <i>' + esc(n.unit) + '</i>' : '') + (n.sourceCell ? ' <span class=cell>' + esc(n.sourceCell) + '</span>' : '') + (n.formula ? '<div class=fx>' + esc(n.formula) + '</div>' : '') + (n.substitution ? '<div class=sub>' + esc(n.substitution) + '</div>' : '') + (n.warn ? '<div class=w>' + esc(n.warn) + '</div>' : '') + (n.children ? '<ul>' + n.children.map(one).join('') + '</ul>' : '') + '</li>';
  };
  return '<details open><summary>全链溯源（' + (nodes || []).length + ' 根节点）</summary><ul class=trace>' + (nodes || []).map(one).join('') + '</ul></details>';
}
function renderTraceFolded(nodes) {
  var one = function (n) { return '<li>' + esc(n.symbol) + ' = ' + esc(fmtN(n.value, 8)) + (n.sourceCell ? ' [' + esc(n.sourceCell) + ']' : '') + (n.children ? '<ul>' + n.children.map(one).join('') + '</ul>' : '') + '</li>'; };
  return '<ul class=trace>' + (nodes || []).map(one).join('') + '</ul>';
}
const REPORT_CSS = 'body{font-family:SimSun,"Microsoft YaHei",serif;color:#111;background:#fff;margin:0;padding:28px 34px;font-size:12.5px;line-height:1.55}h1{font-size:19px;text-align:center;margin:4px 0 2px}p.sub{text-align:center;color:#555;font-size:11px;margin:0 0 14px}h2{font-size:14.5px;margin:18px 0 6px}p{margin:5px 0}table{border-collapse:collapse;width:100%;margin:6px 0;font-size:12px}td,th{border:1px solid #444;padding:3px 7px;text-align:left}th{background:#f1f5f9}.num{text-align:right;font-variant-numeric:tabular-nums}tr.ok td{background:#f3faf4}tr.bad td{background:#fdf1f1}tr.info td{background:#f5f8ff}tr.sum td{font-weight:700;background:#eef4ff}table.kv td:nth-child(odd){width:24%;background:#f8fafc}table.six td:first-child{width:38%;background:#f8fafc}.note{color:#555;font-size:11.5px}.cell{color:#1d4ed8;font-size:10.5px}.fx{color:#334155;font-family:Consolas,monospace;font-size:10.5px}.sub{color:#0f766e;font-family:Consolas,monospace;font-size:10.5px}.w{color:#b45309;font-size:11px}details{margin:4px 0}summary{cursor:pointer;color:#1d4ed8}ul.trace{padding-left:18px}li{margin:2px 0}footer.warn{margin-top:22px;border-top:2px solid #b91c1c;padding-top:8px;color:#7f1d1d;font-size:11px}.printbar{position:fixed;right:16px;top:12px}.printbar button{padding:6px 12px;border:1px solid #1d4ed8;background:#eff6ff;color:#1d4ed8;border-radius:6px;cursor:pointer;font-size:12px}@media print{.printbar{display:none}body{padding:0 6mm;font-size:11.5px}h2{page-break-after:avoid}table{page-break-inside:auto}tr{page-break-inside:avoid}footer.warn{page-break-inside:avoid}details{open}}';

```

---

## app/adapters/xlsx.js
> 用途：L3 adapters/xlsx.js — C 项 v1.8：零依赖 .xlsx，报告级排版（styles.xml：标题合并/表头深蓝白字/细边框/判定红绿底纹/键值灰底/列宽/冻结表头）

```js
// L3 adapters/xlsx.js — C 项 v1.8：零依赖 .xlsx，报告级排版（styles.xml：标题合并/表头深蓝白字/细边框/判定红绿底纹/键值灰底/列宽/冻结表头）
const CRC = (() => { const T = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c; } return T; })();
function crc32b(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = (CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8)) | 0; return (c ^ -1) >>> 0; }
function dosTime(d) { return [((d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)) & 0xFFFF, (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF]; }
function zipStore(entries) {
  const chunks = []; const central = []; let offset = 0; const now = new Date(); const dt = dosTime(now);
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'); const data = Buffer.from(e.data, 'utf8'); const crc = crc32b(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8); lh.writeUInt16LE(dt[0], 10); lh.writeUInt16LE(dt[1], 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    chunks.push(lh, name, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(dt[0], 12); ch.writeUInt16LE(dt[1], 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([ch, name]));
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(0, 4); eo.writeUInt16LE(0, 6); eo.writeUInt16LE(entries.length, 8); eo.writeUInt16LE(entries.length, 10);
  eo.writeUInt32LE(cd.length, 12); eo.writeUInt32LE(offset, 16); eo.writeUInt16LE(0, 20);
  return Buffer.concat([Buffer.concat(chunks), cd, eo]);
}
const escX = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function colRef(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
// 样式索引（cellXfs）：0 默认 | 1 大标题 | 2 表头(深蓝白字) | 3 文本(细边框) | 4 数值(细边框) | 5 满足(绿) | 6 不满足(红) | 7 键值标签(灰底) | 8 居中 | 9 小节粗体
function sheetXml(sheet) {
  const rows = sheet.rows;
  let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  x += '<sheetViews><sheetView workbookViewId="0"' + (sheet.freeze ? '><pane ySplit="' + sheet.freeze + '" topLeftCell="A' + (sheet.freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' : '/>') + '</sheetView></sheetViews>';
  if (sheet.widths && sheet.widths.length) {
    x += '<cols>';
    sheet.widths.forEach((w, i) => { x += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; });
    x += '</cols>';
  }
  x += '<sheetData>';
  rows.forEach((r, ri) => {
    x += '<row r="' + (ri + 1) + '">';
    r.forEach((val, ci) => {
      const ref = colRef(ci) + (ri + 1);
      let v = val, s = null;
      if (val && typeof val === 'object' && !Array.isArray(val)) { v = val.v; s = val.s; }
      if (v == null || v === '') { if (s != null) x += '<c r="' + ref + '" s="' + s + '"/>'; return; }
      if (typeof v === 'number' && Number.isFinite(v)) x += '<c r="' + ref + '"' + (s != null ? ' s="' + s + '"' : '') + '><v>' + v + '</v></c>';
      else x += '<c r="' + ref + '"' + (s != null ? ' s="' + s + '"' : '') + ' t="inlineStr"><is><t xml:space="preserve">' + escX(v) + '</t></is></c>';
    });
    x += '</row>';
  });
  x += '</sheetData>';
  if (sheet.merges && sheet.merges.length) {
    x += '<mergeCells count="' + sheet.merges.length + '">';
    sheet.merges.forEach((mm) => { x += '<mergeCell ref="' + mm + '"/>'; });
    x += '</mergeCells>';
  }
  return x + '</worksheet>';
}
const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
'<numFmts count="1"><numFmt numFmtId="165" formatCode="#,##0.0000"/></numFmts>' +
'<fonts count="5">' +
'<font><sz val="10"/><name val="宋体"/></font>' +
'<font><b/><sz val="10"/><name val="宋体"/></font>' +
'<font><b/><sz val="16"/><color rgb="FF1F3864"/><name val="宋体"/></font>' +
'<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="宋体"/></font>' +
'<font><b/><sz val="10"/><color rgb="FF9C0006"/><name val="宋体"/></font>' +
'</fonts>' +
'<fills count="6">' +
'<fill><patternFill patternType="none"/></fill>' +
'<fill><patternFill patternType="gray125"/></fill>' +
'<fill><patternFill patternType="solid"><fgColor rgb="FF2F5597"/><bgColor indexed="64"/></patternFill></fill>' +
'<fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/><bgColor indexed="64"/></patternFill></fill>' +
'<fill><patternFill patternType="solid"><fgColor rgb="FFFCE4E4"/><bgColor indexed="64"/></patternFill></fill>' +
'<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>' +
'</fills>' +
'<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
'<border><left style="thin"><color indexed="64"/></left><right style="thin"><color indexed="64"/></right><top style="thin"><color indexed="64"/></top><bottom style="thin"><color indexed="64"/></bottom><diagonal/></border></borders>' +
'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
'<cellXfs count="10">' +
'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
'<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
'<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
'<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
'<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
'<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
'<xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
'<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
'</cellXfs>' +
'<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>' +
'</styleSheet>';
function num(v) { return (typeof v === 'number' && Number.isFinite(v)) ? Number(v.toPrecision(10)) : (v == null ? '' : String(v)); }
const T = (v) => ({ v: v, s: 3 });
const N = (v) => ({ v: v, s: 4 });
const HD = (v) => ({ v: v, s: 2 });
const KV = (v) => ({ v: v, s: 7 });
const CT = (v) => ({ v: v, s: 8 });
function VD(v) { return { v: v === 'pass' ? '满足' : v === 'fail' ? '不满足' : '数值', s: v === 'pass' ? 5 : v === 'fail' ? 6 : 8 }; }
export function buildXlsx(caseMeta, result, input) {
  const title = (txt, span) => [{ v: txt, s: 1 }].concat(new Array(Math.max(0, span - 1)).fill(null));
  const sheets = [];
  const s0rows = [title('综合杆结构计算报告 — ' + caseMeta.name, 2), []];
  s0rows.push([{ v: '版本戳六元组', s: 9 }, null]);
  for (const kk of ['schemaVersion', 'engineVersion', 'policyHash', 'inputHash', 'codeTableSnapshotId', 'runtimeFingerprint']) s0rows.push([KV(kk), T((result.six || {})[kk] || '')]);
  s0rows.push([], [{ v: '计算信息', s: 9 }, null], [KV('tier'), CT('Tier' + result.tier)], [KV('method'), T(result.method || '')], [KV('computedAt'), T(result.computedAt || '')], [KV('resultHash'), T(result.resultHash || '')], [KV('数表快照'), T(result.snapshotId || '')]);
  const env = (input && input.environment) || {};
  s0rows.push([], [{ v: '环境参数', s: 9 }, null], [KV('基本风压 w0 kN/m²'), N(env.w0)], [KV('地面粗糙度'), CT(env.roughness)], [KV('γG / γQ'), T((env.gammaG || 1.3) + ' / ' + (env.gammaQ || 1.5))]);
  sheets.push({ name: '报告信息', rows: s0rows, widths: [26, 66], merges: ['A1:B1'] });
  const s1 = [[HD('组'), HD('校核'), HD('值'), HD('容许'), HD('利用率%'), HD('判定')]];
  for (const c of result.checks) s1.push([T(c.group || ''), T(c.title || c.id), N(num(c.value)), N(num(c.allow)), c.utilization == null ? CT('') : N(Math.round(c.utilization * 1000) / 10), VD(c.hasVerdict ? c.verdict : 'info')]);
  sheets.push({ name: '校核汇总', rows: [title('校核结果汇总（' + result.checks.length + ' 项）', 6), [], ...s1], widths: [10, 26, 14, 14, 11, 10], merges: ['A1:F1'], freeze: 3 });
  const st = result.checks.find(c => c.id === 'stiffness.pole') || {};
  const s2 = [[HD('段'), HD('EI'), HD('段顶弯矩'), HD('本段转角θ'), HD('θh传递'), HD('本段挠度'), HD('累计')]];
  for (const sg of (st.segments || [])) s2.push([T(sg.memberKey), N(num(sg.EI)), N(num(sg.mTop)), N(num(sg.thetaOwn)), N(num(sg.thetaTransfer)), N(num(sg.selfU)), N(num(sg.cumulativeU))]);
  s2.push([KV('合计(判定)'), CT(''), CT(''), CT(''), CT(''), CT(''), N(num(st.value))]);
  s2.push([KV('容许'), CT(st.allowBasis || ''), CT(''), CT(''), CT(''), CT(''), N(num(st.allow))]);
  sheets.push({ name: '刚度各段贡献', rows: [title('风致挠度各段贡献（逐段叠加，含 θ·h 传递）', 7), [], ...s2], widths: [14, 15, 12, 12, 12, 12, 12], merges: ['A1:G1'], freeze: 3 });
  const secs = result.sections || {};
  const s3 = [[HD('截面'), HD('标高m'), HD('N设计 kN'), HD('M设计 kN·m'), HD('T设计 kN·m'), HD('V设计 kN')]];
  for (const kk of Object.keys(secs)) { const f = secs[kk]; s3.push([T(f.sectionKey), N(num(f.z)), N(num(f.Ndes)), N(num(f.Mdes)), N(num(f.Tdes)), N(num(f.Vdes))]); }
  sheets.push({ name: '截面内力', rows: [title('控制截面内力（设计值）', 6), [], ...s3], widths: [18, 10, 12, 12, 12, 12], merges: ['A1:F1'], freeze: 3 });
  const g = result.geo || {};
  const s4 = [[HD('量'), HD('值')], [KV('Nk 竖向力标准值 kN'), N(num(g.Nk))], [KV('Mk 基底弯矩标准值 kN·m'), N(num(g.Mk))], [KV('Ph 水平力标准值 kN'), N(num(g.Ph))], [KV('A 基底面积 m²'), N(num(g.A))], [KV('W 抵抗矩 m³'), N(num(g.W))], [KV('fa 修正后承载力 kPa'), N(num(g.fa))], [KV('e 偏心距 m'), N(num(g.e))]];
  sheets.push({ name: '基础', rows: [title('基础载荷与几何量', 2), [], ...s4], widths: [30, 18], merges: ['A1:B1'] });
  let ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
  for (let i = 1; i <= sheets.length; i++) ct += '<Override PartName="/xl/worksheets/sheet' + i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
  ct += '</Types>';
  let wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
  sheets.forEach((s, i) => { wb += '<sheet name="' + escX(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; });
  wb += '</sheets></workbook>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  let wbr = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  sheets.forEach((s, i) => { wbr += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; });
  wbr += '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const entries = [
    { name: '[Content_Types].xml', data: ct },
    { name: '_rels/.rels', data: rels },
    { name: 'xl/workbook.xml', data: wb },
    { name: 'xl/_rels/workbook.xml.rels', data: wbr },
    { name: 'xl/styles.xml', data: STYLES }
  ];
  sheets.forEach((s, i) => entries.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) }));
  return zipStore(entries);
}

```

---

## app/app/jcs.js
> 用途：L1 app/jcs.js — JCS(RFC 8785) 规范化 + SHA-256（Node 内建 crypto；红线只约束 core，app 可用内建）

```js
// L1 app/jcs.js — JCS(RFC 8785) 规范化 + SHA-256（Node 内建 crypto；红线只约束 core，app 可用内建）
import { createHash } from 'node:crypto';
export function canonical(v) {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (typeof v === 'object') {
    const ks = Object.keys(v).filter(k => v[k] !== undefined).sort();
    return '{' + ks.map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  return 'null';
}
export function jcsHash(v) { return createHash('sha256').update(canonical(v), 'utf8').digest('hex'); }
export function sha256(buf) { return createHash('sha256').update(buf).digest('hex'); }
export function relativeDelta(a, b) { // 跨实例容差比对（裁决 6）：max |a−b|/|b|
  const walk = (x, y, acc) => {
    if (typeof x === 'number' && typeof y === 'number') { if (x === y) return; acc.push(Math.abs(x - y) / Math.max(Math.abs(y), 1e-30)); return; }
    if (Array.isArray(x) && Array.isArray(y)) { for (let i = 0; i < Math.min(x.length, y.length); i++) walk(x[i], y[i], acc); return; }
    if (x && y && typeof x === 'object') { for (const k of Object.keys(x)) if (k in y) walk(x[k], y[k], acc); }
  };
  const acc = []; walk(a, b, acc);
  return acc.length ? Math.max(...acc) : 0;
}
```

---

## app/app/topology.js
> 用途：L1 app/topology.js — 拓扑可解性分级（§D-11.2：传力路径唯一(树)→Tier0 标量链；成环→Tier1 位移法）

```js
// L1 app/topology.js — 拓扑可解性分级（§D-11.2：传力路径唯一(树)→Tier0 标量链；成环→Tier1 位移法）
export function detectTopology(input) {
  const members = input.members || [];
  const keys = new Set(members.map(m => m.key));
  const parent = {}; for (const m of members) parent[m.key] = m.parentKey || '__ground__';
  const find = (x) => { while (parentOf[x] !== x) x = parentOf[x]; return x; };
  const parentOf = {}; for (const k of keys) parentOf[k] = k; parentOf.__ground__ = '__ground__';
  const cycles = [];
  let isTree = true;
  const union = (a, b, tag) => {
    const ra = find(a), rb = find(b);
    if (ra === rb) { isTree = false; cycles.push(tag); return false; }
    parentOf[ra] = rb; return true;
  };
  for (const m of members) {
    const p = m.parentKey || '__ground__';
    if (m.parentKey && !keys.has(m.parentKey)) { const e = new Error('构件 ' + m.key + ' 的 parentKey 不存在'); e.code = 'E_VALIDATION'; throw e; }
    if (m.kind !== 'brace') union(m.key, p, m.key + '->' + p);
    else { // 撑杆连接两点：若两点已连通 → 形成闭合传力回路
      const to = m.toKey; if (!keys.has(to)) { const e = new Error('撑杆 ' + m.key + ' 的 toKey 不存在'); e.code = 'E_VALIDATION'; throw e; }
      union(m.key, p, m.key + '->' + p); union(m.key, to, m.key + '->' + to);
    }
  }
  // 立杆段必须互不重复且共轴：按标高简单校验
  const vs = members.filter(m => m.kind === 'vsegment').sort((a, b) => a.zb - b.zb);
  for (let i = 1; i < vs.length; i++) if (Math.abs(vs[i].zb - vs[i - 1].zt) > 1e-9) { const e = new Error('立杆段标高不连续: ' + vs[i].key); e.code = 'E_VALIDATION'; throw e; }
  let maxDepth = 0;
  for (const m of members) { let d = 0, cur = m.key; const seen = new Set(); while (parent[cur] && parent[cur] !== '__ground__' && !seen.has(cur)) { seen.add(cur); cur = parent[cur]; d++; } maxDepth = Math.max(maxDepth, d); }
  return { tier: isTree ? 0 : 1, isTree, cycles, maxDepth };
}
```

---

## app/app/usecases.js
> 用途：L1 app/usecases.js — 用例编排：计算/追加式 revision/六元组/重算/对比/影响预览/fingerprint（公式不写在本层，红线2 之延伸）

```js
// L1 app/usecases.js — 用例编排：计算/追加式 revision/六元组/重算/对比/影响预览/fingerprint（公式不写在本层，红线2 之延伸）
import { runCalculation, SCHEMA_VERSION, mergePolicy } from '../core/index.js';
import { detectTopology } from './topology.js';
import { jcsHash, relativeDelta } from './jcs.js';
import { hostname, release } from 'node:os';
let FP = null;
export function runtimeFingerprint() {
  if (!FP) FP = { node: process.version, v8: process.versions.v8, arch: process.arch, platform: process.platform, host: hostname(), installId: null };
  return FP;
}
export function computeSixTuple({ inputHash, policyHash, codeTableSnapshotId, engineVersion }) {
  return { schemaVersion: SCHEMA_VERSION, engineVersion, policyHash, inputHash, codeTableSnapshotId, runtimeFingerprint: jcsHash(runtimeFingerprint()).slice(0, 16) };
}
function coreInputHash(input) { return jcsHash({ environment: input.environment, members: input.members, devices: input.devices, connections: input.connections, ground: input.ground }); }
export function computeCase(store, rawInput, opts = {}) {
  const engineVersion = store.engineVersion;
  const snapshotId = opts.snapshotId || rawInput.codeTableSnapshotId || store.currentPublishedSnapshotId();
  const snapshot = store.getSnapshot(snapshotId);
  if (!snapshot) { const e = new Error('快照不存在: ' + snapshotId); e.code = 'E_SNAPSHOT_NOT_FOUND'; throw e; }
  const policy = mergePolicy(Object.assign({}, rawInput.policy, opts.policy || {}));
  const top = detectTopology(rawInput);
  if (!top.isTree) {
    const e = new Error('拓扑存在闭合传力回路(' + top.cycles.join(',') + ')，需位移法/Tier1 sidecar——本便携版未启用 sidecar（Q-H 仅检测阻断）');
    e.code = 'E_TOPOLOGY_INDETERMINATE'; e.topology = top; throw e;
  }
  const r = runCalculation(rawInput, { snapshot, policy });
  const inputHash = coreInputHash(r.policy ? rawInput : rawInput);
  const policyHash = jcsHash(policy);
  const six = computeSixTuple({ inputHash, policyHash, codeTableSnapshotId: snapshotId, engineVersion });
  const resultHash = jcsHash({ checks: r.checks.map(c => ({ id: c.id, value: c.value, allow: c.allow, verdict: c.verdict, segments: c.segments ? c.segments.map(s => [s.selfU, s.thetaTransfer]) : null })) });
  return { ok: true, checks: r.checks, trace: r.trace, warnings: r.warnings, selfCheck: r.selfCheck, geo: r.geo, sections: r.sections, inputHashNote: undefined, stiffness: r.stiffness,
    topology: top, tier: top.tier, method: top.tier === 0 ? 'static-scalar-chain/Tier0' : 'displacement/Tier1', six, inputHash, policyHash, resultHash, snapshotId, computedAt: new Date().toISOString() };
}
export function saveCaseAndCompute(store, caseId, rawInput, opts) {
  const res = computeCase(store, rawInput, opts);
  if (caseId) store.appendRevision(caseId, res, opts.actor || 'local');
  return res;
}
export function recompute(store, caseId, { at, actor }) {
  const rev = store.latestRevision(caseId);
  if (!rev) { const e = new Error('案例无历史计算'); e.code = 'E_NOT_FOUND'; throw e; }
  const snapId = at === 'current' ? store.currentPublishedSnapshotId() : (at && at !== 'historical' ? at : rev.result.six.codeTableSnapshotId);
  const res = computeCase(store, rev.input, { snapshotId: snapId, actor });
  res.recomputeMode = at === 'current' && snapId !== rev.result.six.codeTableSnapshotId ? 'caliber-changed' : 'reproduce';
  store.appendRevision(caseId, res, actor || 'local');
  return res;
}
export function compareRevisions(store, caseId, revA, revB) {
  const rs = store.listRevisions(caseId);
  const a = rs.find(x => x.no === revA), b = rs.find(x => x.no === revB);
  if (!a || !b) { const e = new Error('revision 不存在'); e.code = 'E_NOT_FOUND'; throw e; }
  const sameInstance = a.result.six.runtimeFingerprint === b.result.six.runtimeFingerprint;
  const rows = [];
  const mapOf = (r) => { const m = {}; for (const c of r.checks) m[c.id + (c.sectionKey || '')] = c; return m; };
  const ma = mapOf(a.result), mb = mapOf(b.result);
  for (const k of new Set([...Object.keys(ma), ...Object.keys(mb)])) {
    const x = ma[k], y = mb[k];
    rows.push({ id: k, a: x ? x.value : null, b: y ? y.value : null, verdictA: x && x.verdict, verdictB: y && y.verdict, flip: x && y && x.verdict !== y.verdict });
  }
  return { sameInstance, rule: sameInstance ? 'hash-equality' : 'relative-tolerance-1e-9', resultHashEqual: a.result.resultHash === b.result.resultHash, maxRelativeDelta: relativeDelta(a.result.checks, b.result.checks), rows };
}
export function impactPreview(store, draftSnapshotId) {
  const cur = store.currentPublishedSnapshotId();
  const flips = [];
  for (const c of store.listCases()) {
    try {
      const base = store.latestRevision(c.id); if (!base) continue;
      const a = base.result.checks.filter(x => x.hasVerdict).map(x => x.verdict).join(',');
      const b = computeCase(store, base.input, { snapshotId: draftSnapshotId }).checks.filter(x => x.hasVerdict).map(x => x.verdict).join(',');
      if (a !== b) flips.push({ caseId: c.id, name: c.name, from: a.split(',').filter(x => x === 'fail').length, to: b.split(',').filter(x => x === 'fail').length });
    } catch (e) { flips.push({ caseId: c.id, error: e.code || e.message }); }
  }
  return { base: cur, draft: draftSnapshotId, flips, note: 'dry-run：仅列判定翻转，不落库、不改历史（§D-12.3）' };
}
```

---

## app/cli/pole.js
> 用途：cli/pole.js — 免 CI 红线自证 + 运维（§7.3）。用法: node app/cli/pole.js verify:all | verify:parity | backup | restore | snapshot:publish <id> 

```js
// cli/pole.js — 免 CI 红线自证 + 运维（§7.3）。用法: node app/cli/pole.js verify:all | verify:parity | backup | restore | snapshot:publish <id> | serve
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { jcsHash } from '../app/jcs.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.join(HERE, '..', '..');
const BANNED_WEB = ['@pole/core', 'packages/core', 'G_PEAK', 'ZETA1', 'T1_COEF', 'betaZ', 'Bz=', 'rhoX', 'rhoZ', 'wk0=w0', 'XLOOKUP', 'VLOOKUP'];
const RE_CELL = /\b(?!Q\d{3}\b)(?!GR65\b)[A-Z]{1,2}\d{2,}\b/; // 钢号 Q3xx/ASTM GR65 属材质枚举，非单元格引用
const RE_URL = /https?:\/\/|cdn\.|fonts\.googleapis|@import url\(/;
const BANNED_CORE_LITERALS = ['0.0933', '3.1416', '2.718', '206e9', '206000000000', '1.276', '0.218'];
function walk(dir, out) { out = out || []; if (!fs.existsSync(dir)) return out; for (const name of fs.readdirSync(dir)) { const p = path.join(dir, name); const st = fs.statSync(p); if (st.isDirectory()) walk(p, out); else if (/\.(js|mjs|css|html|json)$/.test(name)) out.push(p); } return out; }
function scan(files, re, label) { const hits = []; for (const f of files) { const src = fs.readFileSync(f, 'utf8'); if (re.test(src)) hits.push(path.relative(PKG, f) + ' <- ' + label); } return hits; }
export async function verify(store, opts) {
  opts = opts || {};
  try { const { ensureSeed } = await import('../tables/manager.js'); ensureSeed(store, PKG); } catch (e) { }
  const results = [];
  const push = (name, ok, detail, hard) => { results.push({ name: name, ok: ok, detail: detail || '', hard: hard !== false }); };
  // 红线1 purity
  const manifest = JSON.parse(fs.readFileSync(path.join(PKG, 'app', 'manifest.json'), 'utf8'));
  push('purity-deps', (manifest.modules.core.deps || []).length === 0, 'core deps=' + JSON.stringify(manifest.modules.core.deps));
  const coreFiles = walk(path.join(PKG, 'app', 'core'));
  const badImports = [];
  for (const f of coreFiles) { const src = fs.readFileSync(f, 'utf8'); const re = /(?:from|import)\s+['\"]([^'\"]+)['\"]/g; let m; while ((m = re.exec(src))) { if (!m[1].startsWith('.')) badImports.push(path.relative(PKG, f) + ' -> ' + m[1]); } }
  push('purity-no-external-imports', badImports.length === 0, badImports.join('; '));
  // 红线4 canary(静态部分)：core 不得含数表字面量
  const litHits = [];
  for (const f of coreFiles) { const src = fs.readFileSync(f, 'utf8'); for (const lit of BANNED_CORE_LITERALS) if (src.includes(lit)) litHits.push(path.relative(PKG, f) + ' <- ' + lit); }
  push('inject-literals', litHits.length === 0, litHits.join('; '));
  // 红线4 canary(动态)：复制当前已发布快照，改一个数表值，确认结果变化且 trace 定位
  if (store) {
    try {
      const cases = JSON.parse(fs.readFileSync(path.join(PKG, 'fixtures', 'cases.json'), 'utf8'));
      const snapId = store.currentPublishedSnapshotId();
      const base = await computeCaseCli(store, cases[0]);
      // 复跑清理：上次 canary 留下的草稿直接改造复用
      const stale = store.listSnapshots().filter(function (x) { return x.note === 'canary'; });
      for (const x of stale) store.setStatus(x.id, 'retired', 'verify');
      const s = store.getSnapshot(snapId);
      let draft = null;
      try { draft = store.insertSnapshot({ status: 'draft', base: snapId, author: 'verify', note: 'canary', data: JSON.parse(JSON.stringify(s.data)) }); } catch (e0) { const d2 = store.listSnapshots().find(function (x) { return x.status === 'draft'; }); if (d2) { const cur = store.getSnapshot(d2.id); cur.data = JSON.parse(JSON.stringify(s.data)); store.updateDraftData(d2.id, cur.data, 'verify'); draft = cur; } else throw e0; }
      const rows = draft.data.tables.MUZ.rows;
      rows[0][2] = rows[0][2] + 0.01; // B 类 5m 档 +0.01
      store.updateDraftData(draft.snapshotId, draft.data, 'verify');
      store.markPublished(draft.snapshotId, jcsHash({ tables: draft.data.tables, constants: draft.data.constants }), { actor: 'verify', second: 'verify', note: 'canary' });
      const alt = await computeCaseCli(store, cases[0], draft.snapshotId);
      const changed = JSON.stringify(base.checks) !== JSON.stringify(alt.checks);
      push('canary-table-injection', changed, '改 MUZ 后结果' + (changed ? '变化(注入生效)' : '未变(内核可能偷读常量!)'));
      // 回退当前发布指针
      store.kvSet('currentPublished', snapId);
    } catch (e) { push('canary-table-injection', false, String(e.message), false); }
  }
  // 红线2 dist：web 产物扫描（只扫静态产物；HTTP 响应不判违规 §C.3 v2.1）
  const webFiles = walk(path.join(PKG, 'app', 'web'));
  const bannedHits = [];
  for (const f of webFiles) { const src = fs.readFileSync(f, 'utf8'); for (const b of BANNED_WEB) if (src.includes(b)) bannedHits.push(path.relative(PKG, f) + ' <- ' + b); }
  const cellHits = webFiles.length ? scan(webFiles, RE_CELL, 'cell-literal') : [];
  const urlHits = webFiles.length ? scan(webFiles, RE_URL, 'external-url') : [];
  push('dist-web-isolation', bannedHits.length === 0, bannedHits.join('; '));
  push('dist-no-cell-literals', cellHits.length === 0, cellHits.join('; '));
  push('offline-no-external-refs', urlHits.length === 0, urlHits.join('; '));
  // v1.9 门禁补强：web 语法 + import 图（浏览器白屏类故障必须能在无 CI 下被拦下）
  try {
    const webJs = walk(path.join(PKG, 'app', 'web')).filter(f => /\.js$/.test(f));
    const { spawnSync } = await import('node:child_process');
    const synBad = [];
    for (const wf2 of webJs) { const rr = spawnSync(process.execPath, ['--check', wf2], { stdio: 'ignore' }); if (rr.status !== 0) synBad.push(path.basename(wf2)); }
    push('web-syntax', synBad.length === 0, synBad.join(','));
    const importBad = [];
    for (const wf3 of webJs) {
      const src2 = fs.readFileSync(wf3, 'utf8');
      const re = /import\s[^'"]*from\s+'([^']+)'/g; let mm2;
      while ((mm2 = re.exec(src2))) {
        if (mm2[1].startsWith('./') || mm2[1].startsWith('../')) {
          const abs = path.resolve(path.dirname(wf3), mm2[1]);
          if (!fs.existsSync(abs)) importBad.push(path.basename(wf3) + ' -> ' + mm2[1]);
        }
      }
    }
    push('web-import-graph', importBad.length === 0, importBad.join(','));
  } catch (eSyn) { push('web-syntax', false, 'spawn blocked: ' + eSyn.message, false); }
  // 不变量 + parity 逻辑放 fixtures/selftest.js（可独立跑），verify:all 内嵌调用
  try { const st = await import(pathToFileURL(path.join(PKG, 'fixtures', 'selftest.js')).href); const r2 = await st.run(store); push('invariants', r2.invariants.ok, r2.invariants.detail); push('selftest', r2.selftest.ok, r2.selftest.detail); if (r2.parity) push('parity-cli-vs-server', r2.parity.ok, r2.parity.detail); } catch (e) { push('selftest', false, String(e.stack || e.message).slice(0, 400)); }
  const hardFail = results.some(function (r) { return !r.ok && r.hard; });
  return { results: results, hardFail: hardFail, ts: new Date().toISOString() };
}
async function computeCaseCli(store, caseSpec, snapshotId) {
  const { computeCase } = await import('../app/usecases.js');
  const res = computeCase(store, caseSpec.input, { snapshotId: snapshotId, actor: 'cli' });
  return res;
}
export async function main(argv) {
  const cmd = argv[2] || 'verify:all';
  const { openStore } = await import('../data/store.js');
  const store = await openStore(path.join(PKG, 'data'));
  if (cmd === 'verify:all' || cmd === 'verify') { const v = await verify(store); console.log(JSON.stringify(v, null, 1)); try { store.close(); } catch (e) { } await new Promise((res) => setTimeout(res, 400)); process.exit(v.hardFail ? 2 : 0); }
  if (cmd === 'verify:soft') { const v = await verify(store, { soft: true }); for (const r of v.results) console.log((r.ok ? 'PASS ' : (r.hard ? 'FAIL ' : 'WARN ')) + r.name + ' ' + r.detail); process.exit(0); }
  if (cmd === 'backup') { console.log(JSON.stringify(store.backupNow())); try { store.close(); } catch (e) { } await new Promise((res) => setTimeout(res, 300)); process.exit(0); }
  if (cmd === 'openbrowser') {
    const lock = path.join(PKG, 'data', 'locks', 'server.lock');
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
    for (let i = 0; i < 70; i++) {
      if (fs.existsSync(lock)) {
        let info = null; try { info = JSON.parse(fs.readFileSync(lock, 'utf8')); } catch (e) { }
        if (info && info.port && (info.pid === process.pid || alive(info.pid))) {
          const url = 'http://127.0.0.1:' + info.port;
          const cp = await import('node:child_process');
          let opened = false;
          try { const ch = cp.spawn('cmd.exe', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }); ch.unref(); opened = true; } catch (e) { }
          if (!opened) { try { cp.exec('rundll32 url.dll,FileProtocolHandler ' + url, () => { }); opened = true; } catch (e2) { } }
          console.log((opened ? 'opened ' : 'server ready, open manually: ') + url); process.exit(0);
        }
      }
      await new Promise((res) => setTimeout(res, 300));
    }
    console.log('server not ready in 21s'); process.exit(1);
  }
  if (cmd === 'shutdown') {
    const lock = path.join(PKG, 'data', 'locks', 'server.lock');
    if (!fs.existsSync(lock)) { console.log('未在运行（无锁文件）'); process.exit(0); }
    const info = JSON.parse(fs.readFileSync(lock, 'utf8'));
    try { await fetch('http://127.0.0.1:' + info.port + '/api/v1/local/shutdown', { method: 'POST', headers: { 'x-shutdown-token': info.shutdownToken } }); console.log('已请求停止 pid ' + info.pid); } catch (e) { console.log('停止失败：' + e.message); }
    process.exit(0);
  }
  if (cmd === 'snapshot:publish') { const { transition } = await import('../tables/manager.js'); const s = transition(store, argv[3], 'review', 'cli'); const p = transition(store, argv[3], 'published', 'cli', { selfPublish: true, note: s.note }); console.log(JSON.stringify(p)); process.exit(0); }
  if (cmd === 'serve') { const { start } = await import('../server/main.js'); const h = await start({ verify: 'soft', port: Number(argv[3]) || undefined }); console.log('ready ' + h.url); return; }
  console.log('用法: verify:all | verify:soft | backup | snapshot:publish <id> | serve [port]');
  process.exit(1);
}
const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) main(process.argv).catch(function (e) { console.error(e); process.exit(1); });
```

---

## app/core/checks.js
> 用途：L0 core/checks.js — 校核登记表（19 条：强度4/法兰2/螺栓6/刚度1/基础6，§1.2；fa/geo 为计算量不出判定=G-1）

```js
// L0 core/checks.js — 校核登记表（19 条：强度4/法兰2/螺栓6/刚度1/基础6，§1.2；fa/geo 为计算量不出判定=G-1）
// 每条输出 CheckResult：value/allow/utilization/verdict/formula/sourceCells/trace。公式仅存在于服务端（红线）。
import { node } from './trace.js';
export const CHECK_SPEC = {
  'strength.base': { group: 'strength', title: '基座强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M66/M90' },
  'strength.mainPole': { group: 'strength', title: '主杆强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M66/M102（D1 原引用 7.2 行误→corrected 告警）' },
  'strength.subPole': { group: 'strength', title: '副杆强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M66/M179' },
  'strength.arm': { group: 'strength', title: '横臂强度', symbol: 'σeq≤[σ]', unit: 'MPa', sourceCell: 'M69' },
  'flange.arm': { group: 'flange', title: '横臂法兰', symbol: 't需<t实', unit: 'mm', sourceCell: 'M286' },
  'flange.base': { group: 'flange', title: '基座法兰', symbol: 't需<t实', unit: 'mm', sourceCell: 'M286 系' },
  'bolt.arm.Fd': { group: 'bolt', title: '横臂螺栓拉力', symbol: 'Fd', unit: 'kN', hasVerdict: false, sourceCell: 'M579 系' },
  'bolt.arm.sigmaD': { group: 'bolt', title: '横臂螺栓拉应力', symbol: 'σd≤[fd]', unit: 'MPa', sourceCell: 'M583 系' },
  'bolt.arm.sigmaAmp': { group: 'bolt', title: '横臂螺栓幅值应力', symbol: 'σe≤σap', unit: 'MPa', sourceCell: 'M586 系' },
  'bolt.base.Fd': { group: 'bolt', title: '基座螺栓拉力', symbol: 'Fd', unit: 'kN', hasVerdict: false, sourceCell: 'M579' },
  'bolt.base.sigmaD': { group: 'bolt', title: '基座螺栓拉应力', symbol: 'σd≤[fd]', unit: 'MPa', sourceCell: 'M586' },
  'bolt.base.sigmaAmp': { group: 'bolt', title: '基座螺栓幅值应力', symbol: 'σe≤σap', unit: 'MPa', sourceCell: 'M592' },
  'stiffness.pole': { group: 'stiffness', title: '风致刚度', symbol: 'u<u_allow', unit: 'm', sourceCell: 'M329:M357（合计行 #REF!，无 Excel 基线）' },
  'foundation.pCentric': { group: 'foundation', title: '轴心基底压力', symbol: 'p≤1.2fa', unit: 'kPa', sourceCell: 'E177' },
  'foundation.pkEcc': { group: 'foundation', title: '偏心基底压力', symbol: 'pkmax/min', unit: 'kPa', hasVerdict: false, sourceCell: 'E182/E184' },
  'foundation.zeroZone': { group: 'foundation', title: '零压力区宽度', symbol: 'a≤B/6', unit: 'm', sourceCell: 'E188' },
  'foundation.recomb': { group: 'foundation', title: '应力重组', symbol: 'pkmax≤1.2fa', unit: 'kPa', sourceCell: 'E195' },
  'foundation.overturn': { group: 'foundation', title: '抗倾覆', symbol: '(B/2)/e≥1.6', unit: '-', sourceCell: 'E199' },
  'foundation.slide': { group: 'foundation', title: '抗滑动', symbol: 'N·μ/Ph≥1.2', unit: '-', sourceCell: 'E204' },
};
export const CHECK_IDS = Object.keys(CHECK_SPEC); // 19
const v = (id, value, allow, extra = {}) => {
  const spec = CHECK_SPEC[id] || {};
  const hasV = spec.hasVerdict !== false && allow != null;
  const util = (hasV && allow) ? Math.abs(value / allow) : null;
  return Object.assign({ id, group: spec.group, title: spec.title, unit: spec.unit, value, allow,
    hasVerdict: !!hasV, verdict: hasV ? (value <= allow + 1e-12 ? 'pass' : (id.startsWith('foundation.overturn') ? 'fail' : 'fail')) : 'info', utilization: util }, extra);
};
export function strengthCheck(id, F, P, ctx, notes) {
  // dump M69 实证形式：σ=N/Ag + Mx·Cy/Ix + My·Cx/Iy；τ=V·(Q/It)+T·(C/J)；σeq=√(σ²+3τ²)/1000
  const sigma = F.Ndes / P.Ag + F.Mwdes * P.Cy / P.Ix + F.Mydes * P.Cx / P.Iy;
  const tau = F.Vdes * P.Q_It + F.Tdes * P.C_J;
  const seq = Math.sqrt(sigma * sigma + 3 * tau * tau) / 1000;
  const allow = ctx.allowStress(P.material);
  const r = v(id, seq, allow, { sectionKey: F.sectionKey, substitution: 'N=' + F.Ndes + ', M=' + F.Mdes, sourceCells: [CHECK_SPEC[id] ? CHECK_SPEC[id].sourceCell : ''] });
  r.trace = node(id + '.σeq', seq, { unit: 'MPa', formula: 'σ=N/Ag+Mx·Cy/Ix+My·Cx/Iy; τ=V·Q/It+T·C/J; σeq=√(σ²+3τ²)/1000', sourceCell: 'M69', substitution: 'σ=' + sigma + 'Pa, τ=' + tau + 'Pa', children: [node('σ', sigma / 1000, { unit: 'MPa' }), node('τ', tau / 1000, { unit: 'MPa' }), node('[σ]', allow, { unit: 'MPa', formula: 'IF 链(M66)' })] });
  r.notes = notes || [];
  return r;
}
export function stiffnessCheck(stJ, stC, allowJ, allowC, policy) {
  const r = v('stiffness.pole', stJ.perSegmentTotal, allowJ, {
    segments: stJ.segments, method: policy.deflectionMethod, allowBasis: policy.deflectionAllow,
    compare: { excelCaliber: stC.perSegmentTotal, independent: stJ.independent, mainPlusBase: allowC, independentExcess: stJ.transferTotal }
  });
  if (r.value > r.allow) r.utilization = r.value / r.allow;
  if (r.utilization == null && allowJ) r.utilization = r.value / allowJ;
  r.trace = node('stiffness.pole.挠度', r.value, { unit: 'm', formula: 'u=Σ[∫M(z)(z1−z)/EI dz + θ_i·(Htop−z1_i)]（Mohr 单位荷载积分，天然含 ①本段变形 ②θ·h 传递 ③上段荷载附加弯矩）', sourceCell: 'M329:M342（合计 #REF!，无基线→excelParity 只复刻公式形式）',
    warn: '对照口径：excel q0 不乘 De 放大 1/De 倍（1.3~3.9×，偏保守）；independent=ΣselfU，其差=Σθ·h；allow 两口径并列',
    children: stJ.segments.map(s => node(s.memberKey, { EI: s.EI, mTop: s.mTop, thetaOwn: s.thetaOwn, thetaTransfer: s.thetaTransfer, selfU: s.selfU, cumulativeU: s.cumulativeU }, { unit: '—', formula: '段内 Simpson（被积三次多项式→机器精度）' })) });
  return r;
}
export function flangeChecks(conn, boltTensionMax, ctx) {
  const f = conn.flange; const fb = ctx.flange.fb;
  const beta = (f.betaDeg != null ? f.betaDeg : ctx.flange.betaArmDeg) * Math.PI / 180;
  const eta = f.eta != null ? f.eta : ctx.flange.etaArm;
  const Lx = f.L / 1000 * Math.sin(beta / 2), Ly = (f.L - f.l) / 1000 / 2;
  const q = boltTensionMax / (Lx * Ly) / 1000; // N/mm 量纲
  const Mox = eta * q * Lx * Lx * 1000;
  const tNeed = Math.sqrt(5 * Mox / (fb * 1000)) * 1000; // mm
  return v(conn.idFlange, tNeed, f.tRealMm, { substitution: 'Lx=' + Lx + ', Ly=' + Ly + ', q=' + q, trace: node(conn.idFlange + '.t需', tNeed, { unit: 'mm', formula: 'Lx=L·sin(β/2); Ly=(L−l)/2; q=Nbtmax/(Lx·Ly)/1000; Mox=η·q·Lx²·1000; t需=√(5Mox/(fb·1000))', sourceCell: conn.sourceCell || 'M286', children: [node('η', eta), node('fb', fb, { unit: 'MPa' })] }) });
}
export function boltChecks(conn, F, ctx, policy, sectionTag) {
  const b = conn.bolts; const As = ctx.boltAs(b.diaMm);
  let denom, n = b.n || 6;
  if (conn.boltMode === 'arm') denom = 3 * Math.pow(b.X[0], 2) + 3 * Math.pow(b.X[4] != null ? b.X[4] : b.X[1], 2);
  else { const w = [1, 2, 2, 2, 2, 2, 2]; denom = b.X.reduce((a, x, i) => a + (w[i] || 2) * x * x, 0); }
  const signTerm = (conn.boltMode === 'arm') ? 0 : F.Ndes / n;
  const Fd = (F.Mdes * (b.X[0] / denom)) - (conn.subtractN === false ? 0 : signTerm);
  const FL = 1.3 * Fd;
  const fd = conn.boltMode === 'arm' ? ctx.bolts.fdArm : ctx.bolts.fdBase;
  const sigmaD = (policy.boltDouble13 === 'single' ? FL : 1.3 * FL) * 1000 / As;
  const sigmaD_single = FL * 1000 / As;
  const m = ctx.misc.sigmaAp; const sigmaAp = (m.epsilon * m.kt * m.ku * m.sigma1t) / m.divisor;
  const sigmaE = 0.5 * FL * 1000 / As * ctx.misc.flangeCLratio;
  const trF = node(conn.idBolt + '.Fd', Fd, { unit: 'kN', formula: conn.boltMode === 'arm' ? 'Fd=M·X1/(3X1²+3X5²)' : 'Fd=M·X1/Σ(Xi²)−N/n（A-13 权重 [1,2,2,2,2,2,2]）', sourceCell: 'M579' });
  return [
    Object.assign(v(conn.idBolt + '.Fd', Fd, null, { trace: trF }), { notes: [sectionTag] }),
    v(conn.idBolt + '.sigmaD', sigmaD, fd, { compare: { single13: sigmaD_single }, warn: 'D5 双重 1.3：主判定 ' + (policy.boltDouble13 === 'both' ? '取 1.3·FL（并列单重对照）' : '取 FL'), substitution: 'As=' + As + 'mm², FL=1.3·Fd', trace: node(conn.idBolt + '.σd', sigmaD, { unit: 'MPa', formula: 'σd=1.3·FL·1000/As ≤[fd]', sourceCell: 'M586/M589' }) }),
    v(conn.idBolt + '.sigmaAmp', sigmaE, sigmaAp, { substitution: '0.5·FL·1000/As·CL/(CL+CV)（CL/(CL+CV)=' + ctx.misc.flangeCLratio + '）', trace: node(conn.idBolt + '.σe', sigmaE, { unit: 'MPa', formula: 'σe=0.5·FL·1000/As·CL/(CL+CV) ≤ σap=ε·kt·ku·σ−1t/3·2', sourceCell: 'M592' }) })
  ];
}
export function foundationChecks(baseForce, ctx, ground, geom, policy) {
  const fd = ctx.foundation;
  const B = ground.B, L = ground.L, d = ground.depth;
  const A = B * L, W = B * B * L / 6;
  const fa = ground.fak + (ground.etaB || 0) * (ground.gammaBelow != null ? ground.gammaBelow : 8) * (B - 3) + (ground.etaD || 0) * (ground.gammaAbove != null ? ground.gammaAbove : 16) * (d - 0.5);
  const Gf = fd.gammaConcrete * B * L * (ground.baseHeightM != null ? ground.baseHeightM : d);
  const Gs = fd.gammaSoilOver * A * Math.max(0, d - (ground.baseHeightM != null ? ground.baseHeightM : d));
  const Nk = baseForce.Nstd + (ground.overburdenKN != null ? ground.overburdenKN : Gs) + Gf;
  const Mk = baseForce.Mstd + baseForce.Vstd * d;
  const Ph = baseForce.Vstd;
  const p = Nk / A;
  const pkmin = p - Mk / W, pkmax = p + Mk / W;
  const a = pkmin < 0 ? Math.abs(pkmin) / (Math.abs(pkmin) + pkmax) * B : 0;
  const e = Nk > 0 ? Mk / Nk : Infinity;
  const out = [];
  out.push(v('foundation.pCentric', p, fa * 1.2, { substitution: 'Nk=' + Nk + ', A=' + A + ', fa=' + fa, trace: node('p', p, { unit: 'kPa', formula: 'p=(Fk+Gk)/A ≤1.2fa；fa=fak+ηb·γ(b−3)+ηd·γm(d−0.5)', sourceCell: 'E177/E144' }) }));
  out.push(v('foundation.pkEcc', pkmax, fa * 1.2, { hasVerdict: false, compare: { pkmin }, trace: node('pkmax/min', [pkmax, pkmin], { unit: 'kPa', formula: 'pk=（Nk±Mk/W），W=B²L/6（G-10 口径照录）', sourceCell: 'E182/E184' }) }));
  out.push(v('foundation.zeroZone', a, B / 6, { trace: node('a', a, { unit: 'm', formula: 'a=|pkmin|/(|pkmin|+pkmax)·B ≤ B/6；pkmin≥0 时 a=0 自动满足', sourceCell: 'E188' }) }));
  let recomb = v('foundation.recomb', e < B / 2 ? 2 * Nk / (3 * L * (B / 2 - e)) : Infinity, fa * 1.2, { trace: node('pkmax重组', null, { unit: 'kPa', formula: 'pkmax=2Nk/(3L(B/2−e)) ≤1.2fa', sourceCell: 'E195' }) });
  if (!(e < B / 2)) { recomb.verdict = 'fail'; recomb.notes = ['偏心超出核心区（e≥B/2），基底局部脱空不受控']; }
  out.push(recomb);
  const ov = e > 0 ? (B / 2) / e : Infinity;
  out.push({ id: 'foundation.overturn', group: 'foundation', title: '抗倾覆', unit: '-', value: ov, allow: fd.overturnRatio, hasVerdict: true, verdict: ov >= fd.overturnRatio ? 'pass' : 'fail', utilization: fd.overturnRatio / ov, trace: node('(B/2)/e', ov, { formula: '(B/2)/e ≥ 1.6', sourceCell: 'E199' }) });
  const sl = Ph > 0 ? Nk * fd.muFriction / Ph : Infinity;
  out.push({ id: 'foundation.slide', group: 'foundation', title: '抗滑动', unit: '-', value: sl, allow: fd.slideRatio, hasVerdict: true, verdict: sl >= fd.slideRatio ? 'pass' : 'fail', utilization: fd.slideRatio / sl, trace: node('Nk·μ/Ph', sl, { unit: '-', formula: 'Nk·μ/Ph ≥ 1.2（μ=0.25）', sourceCell: 'E204' }) });
  out.push({ id: 'foundation.geo', group: 'foundation', title: '基底几何量', value: { A, W, fa, Nk, Mk, Ph, e }, hasVerdict: false, isCalc: true });
  return out;
}
```

---

## app/core/domain.js
> 用途：L0 core/domain.js — 输入模型/归一化/域检查（不含公式语义）+ CalcPolicy（ADR-003 三态、§Z 冻结默认三件套）

```js
// L0 core/domain.js — 输入模型/归一化/域检查（不含公式语义）+ CalcPolicy（ADR-003 三态、§Z 冻结默认三件套）
export const SCHEMA_VERSION = 'polecalc-1.0';
// v2.2 冻结默认（§Z）：withWidth × perSegment × total；对照开关常驻可切
export const DEFAULT_POLICY = {
  stiffnessLoadSource: 'withWidth',   // 'excel' = wk_as_lineLoad（不乘 De），仅并列对照
  deflectionMethod: 'perSegment',     // 'independent' 复刻原表 u_x 两项（暴露 θ·h 漏项）
  deflectionAllow: 'total',           // 'mainPlusBase' 模板残留口径，仅对照
  armAmplification: [2, 3, 3, 3],     // D6 [臂弯,臂扭,杆弯,杆扭]；可编辑、计入 policyHash
  boltDouble13: 'both',               // D5 双重 1.3：主判定+单重对照并列（'single' 可切）
  mainPoleStrengthRef: 'corrected',   // D1/D15 引用改正（原 7.2 行误引 → 263.1 翻案）
  foundationLoadSource: 'baseBottom', // 基础作用力取基底截面（原 P1-14 轴向/两重度问题按 dump 拆分 γc/γsoil）
  t1Basis: 'segment',                 // Q-C：T1=0.013H 的 H 取本段（dump 实证 R288 三段各自）；'total' 对照
  zHBasis: 'dump',                    // φ1 的 z/H：dump 口径（基座=(Hb/2)/(Hb+Hm)、主/副共用 (Hm/2+Hb)/(Hb+Hm)）；'generic'=(段中点)/总高
  angleCoeffMode: 'dump',             // G-4：多边形折角系数分段不一致，'dump'按构件输入 angleApply 显式控制
  stiffnessForceBasis: 'standard',    // A-8：挠度用标准值；'designDivGamma' 复现原表 设计值/γ 路径
  muS16: 'table',                     // D11 十六边形 0.8/0.9 冲突：'table'判定+trace 双显
  mohrStepsPerSegment: 12,            // Simpson 分段步数（被积函数分段三次，≥4 即精确）
  weightBasis: 'excelIFChain'         // G-5 KA_WEIGHT 分段分支原样保留（weightKAOverride）
};
export function mergePolicy(p) { return Object.assign({}, DEFAULT_POLICY, p || {}); }
export const POLICY_KEYS = Object.keys(DEFAULT_POLICY);
export const ARM_TYPES = ['照明灯臂', '横臂', '小挑臂'];
// ---------- 归一化：输入以工程单位声明（mm/m/kN/kPa），此处统一为 m/kN 计算域 ----------
export function normalize(input) {
  const inp = JSON.parse(JSON.stringify(input));
  inp.members = (inp.members || []).map((m, i) => {
    const o = Object.assign({ sourceRowOrder: i }, m);
    if (o.kind === 'vsegment') {
      o.dTop = (o.dTopMm != null ? o.dTopMm : o.dTop * 1000) / 1000;
      o.dBottom = (o.dBottomMm != null ? o.dBottomMm : o.dBottom * 1000) / 1000;
      o.t = (o.tMm != null ? o.tMm : o.t * 1000) / 1000;
      o.zb = o.elevBottom; o.zt = o.elevTop; o.h = o.elevTop - o.elevBottom;
    } else if (o.kind === 'arm') {
      if (!o.armType) { const hit = ARM_TYPES.filter(t => o.key === t || (o.key || '').startsWith(t)).sort((a, b) => b.length - a.length)[0]; o.armType = hit || '横臂'; }
      o.dTop = (o.dTopMm != null ? o.dTopMm : o.dTop * 1000) / 1000;
      o.dBottom = (o.dBottomMm != null ? o.dBottomMm : o.dBottom * 1000) / 1000;
      o.t = (o.tMm != null ? o.tMm : o.t * 1000) / 1000;
      o.len = o.lengthM != null ? o.lengthM : o.lengthMm / 1000;
    }
    return o;
  });
  inp.devices = (inp.devices || []).map((d, i) => Object.assign({ sourceRowOrder: i }, d));
  inp.policy = mergePolicy(inp.policy);
  return inp;
}
// ---------- 域检查（前端同款逻辑在服务端复跑；不含公式，合规 D-05R） ----------
export function validateInput(input) {
  const errors = [], warnings = [];
  const env = input.environment || {};
  if (!['A', 'B', 'C', 'D'].includes(env.roughness)) errors.push({ field: 'environment.roughness', msg: '必须为 A/B/C/D' });
  if (!(env.w0 > 0)) errors.push({ field: 'environment.w0', msg: '基本风压必须 > 0' });
  if (!(env.gammaQ > 0 || env.gammaQ === undefined)) errors.push({ field: 'environment.gammaQ', msg: '必须 > 0' });
  const ms = input.members || [];
  if (!ms.length) errors.push({ field: 'members', msg: '至少一个构件' });
  let top = 0;
  for (const m of ms) {
    if (m.kind === 'vsegment') {
      if (!(m.dBottom > 0 && m.dTop > 0)) errors.push({ field: m.key, msg: '口径必须 > 0' });
      if (!(m.t > 0)) errors.push({ field: m.key, msg: '壁厚必须 > 0' });
      if (m.t >= m.dBottom / 2) errors.push({ field: m.key, msg: '壁厚超过半径，薄壁假设失效' });
      if (!(m.zt > m.zb)) errors.push({ field: m.key, msg: '标高区间无效' });
      top = Math.max(top, m.zt);
    } else if (m.kind === 'arm') {
      if (!(m.len > 0)) errors.push({ field: m.key, msg: '臂长必须 > 0' });
      if (m.armType && ['照明灯臂', '横臂', '小挑臂'].indexOf(m.armType) < 0) warnings.push({ field: m.key, msg: '未知臂类型（应为 照明灯臂/横臂/小挑臂），按横臂呈现' });
      if (!(Number.isFinite(m.azimuthDeg))) warnings.push({ field: m.key, msg: '缺方位角，按 0° 计' });
    }
    if (!m.shape || !m.material) errors.push({ field: m.key, msg: '缺截面形状或材质' });
  }
  const keys = new Set(ms.map(m => m.key));
  if (keys.size !== ms.length) errors.push({ field: 'members', msg: '构件 key 必须唯一（语义主键 ADR-002）' });
  for (const m of ms) if (m.parentKey && !keys.has(m.parentKey)) errors.push({ field: m.key, msg: 'parentKey 指向不存在构件' });
  for (const d of (input.devices || [])) {
    if (!d.hostMemberKey || !keys.has(d.hostMemberKey)) errors.push({ field: d.key || 'device', msg: '设备必须挂到已有构件(hostMemberKey)' });
    if (!(d.area > 0)) errors.push({ field: d.key || 'device', msg: '迎风面积必须 > 0' });
    if (!(d.stationElev >= 0 && d.stationElev <= top + 1e-9)) errors.push({ field: d.key || 'device', msg: '设备标高超出杆顶' });
    if (!(Number.isFinite(d.offsetM))) warnings.push({ field: d.key || 'device', msg: '缺水平偏距，按 0 计' });
  }
  const g = input.ground || {};
  for (const k of ['B', 'L', 'depth', 'fak']) if (!(g[k] > 0) && k !== 'fak' && g[k] === undefined) errors.push({ field: 'ground.' + k, msg: '必须 > 0' });
  return { ok: errors.length === 0, errors, warnings };
}
```

---

## app/core/forces.js
> 用途：L0 core/forces.js — S5 控制截面内力（Tier0 树状静力叠加；力臂语义化=挂点标高−截面标高；求和按 sourceRowOrder 原行序，R-14）

```js
// L0 core/forces.js — S5 控制截面内力（Tier0 树状静力叠加；力臂语义化=挂点标高−截面标高；求和按 sourceRowOrder 原行序，R-14）
// 控制截面：每立杆段底端 + 每臂根部。荷载分解：风=水平+X（标准/设计双值，设计=标准×γQ），恒载（设备自重）走 γG。
import { node } from './trace.js';
export function buildTopology(input) {
  const vs = input.members.filter(m => m.kind === 'vsegment').sort((a, b) => a.zb - b.zb);
  const arms = input.members.filter(m => m.kind === 'arm');
  if (!vs.length) { const e = new Error('无立杆段'); e.code = 'E_VALIDATION'; throw e; }
  const legacy = vs.length === 3 && arms.length <= 1;
  const geom = { Htotal: vs[vs.length - 1].zt, Hb: vs[0].h, Hm: vs.length > 1 ? vs[1].h : 0, legacy, topKey: vs[vs.length - 1].key };
  return { vs, arms, geom };
}
export function sectionForces(input, topo, wSeg, wDev, env, policy) {
  const { vs, arms, geom } = topo;
  const amp = policy.armAmplification; // D6 [臂根弯, 臂→杆扭, 臂→杆弯, 备用]，可编辑并计入 policyHash
  const byKey = {}; for (const v of vs) byKey[v.key] = v;
  const attachOf = a => a.attachElev != null ? a.attachElev : (byKey[a.parentKey] || vs[vs.length - 1]).zt;
  const devRows = input.devices.map(d => {
    const w = wDev[d.key]; if (!w) return null;
    const arm = arms.find(a => a.key === d.hostMemberKey) || null;
    const az = ((arm ? arm.azimuthDeg : (d.azimuthDeg || 0)) || 0) * Math.PI / 180;
    const off = d.offsetM || 0;
    return { d, arm, z: d.stationElev, ox: off * Math.cos(az), oy: off * Math.sin(az), dist: off, Fstd: w.Fstd, Fdes: w.Fdes, G: d.weightKN || 0 };
  }).filter(Boolean).sort((a, b) => a.d.sourceRowOrder - b.d.sourceRowOrder);
  const sections = [];
  for (const v of vs.slice().sort((a, b) => a.sourceRowOrder - b.sourceRowOrder)) sections.push({ key: v.key + '@bottom', memberKey: v.key, z: v.zb, role: 'vsegment', seg: v });
  for (const a of arms.slice().sort((x, y) => (x.sourceRowOrder || 0) - (y.sourceRowOrder || 0))) sections.push({ key: a.key + '@root', memberKey: a.key, z: attachOf(a), role: 'arm', arm: a });
  const out = {}, tr = [];
  for (const s of sections) {
    let Mw = 0, V = 0, T = 0, My = 0, N = 0; // 标准值累加（风部分=水平力矩/剪力/扭矩；重力部分=My/N）
    // 1) 立杆段分布风（截断至截面高度以上），按 sourceRowOrder 序累加
    for (const v of vs.slice().sort((a, b) => a.sourceRowOrder - b.sourceRowOrder)) {
      const w = wSeg[v.key]; if (!w) continue;
      const z0 = Math.max(v.zb, s.z), z1 = v.zt;
      if (z1 <= z0) continue;
      const L = z1 - z0;
      Mw += w.q0std * L * ((z0 + z1) / 2 - s.z);
      V += w.q0std * L;
      if (s.role === 'vsegment') N += v.weight * (L / v.h);
    }
    // 2) 臂：自重轴压 + 臂风合力（作用于挂点标高、按方位角分解）
    for (const a of arms) {
      const za = attachOf(a);
      if (za <= s.z + 1e-12 && s.memberKey !== a.key) continue;
      const w = wSeg[a.key]; if (!w) continue;
      const F = w.q0std * a.len; // 臂分布风合力标准值
      if (s.role === 'vsegment') {
        Mw += F * Math.max(0, za - s.z) * amp[2];
        V += F * amp[2];
        const ec = (a.len / 2) * Math.sin((a.azimuthDeg || 0) * Math.PI / 180);
        T += Math.abs(F * ec) * amp[1];
        N += a.weight || 0;
      } else if (s.memberKey === a.key) {
        Mw += F * (a.len / 2) * amp[0]; // 臂根自身弯（顺风分量简化取全长/2 力臂，保守）
        V += F;
      }
    }
    // 3) 设备点力（最不利方位占位 A-9：oy 用 sin(az) 实际方位；Q-E 待裁）
    for (const dv of devRows) {
      if (dv.z <= s.z - 1e-12 && s.role === 'vsegment') continue;
      const onArm = !!dv.arm;
      const fa = onArm ? (s.memberKey === dv.d.hostMemberKey ? amp[0] : amp[2]) : 1;
      if (s.role === 'vsegment') {
        Mw += dv.Fstd * (dv.z - s.z) * fa;
        V += dv.Fstd * fa;
        T += Math.abs(dv.Fstd * dv.oy) * (onArm ? amp[1] : 1);
        My += dv.G * dv.ox;
        N += dv.G;
      } else if (s.memberKey === dv.d.hostMemberKey) {
        Mw += dv.Fstd * dv.dist * amp[0]; // 臂根弯=端部点力×沿臂距离（最不利垂向，A-9 占位）
        V += dv.Fstd * amp[0];
        N += dv.G;
        My += dv.G * dv.dist;
      }
    }
    const MwDes = Mw * env.gammaQ, VDes = V * env.gammaQ, TDes = T * env.gammaQ;
    const MyDes = My * env.gammaG, NDes = N * env.gammaG;
    out[s.key] = {
      sectionKey: s.key, memberKey: s.memberKey, z: s.z, role: s.role,
      Mwstd: Mw, Mwdes: MwDes, Mystd: My, Mydes: MyDes, Mdes: Math.hypot(MwDes, MyDes), Mstd: Math.hypot(Mw, My),
      Tstd: T, Tdes: TDes, Nstd: N, Ndes: NDes, Vstd: V, Vdes: VDes
    };
    tr.push(node(s.key + '.截面内力', { Mdes: Math.hypot(MwDes, MyDes), Tdes: TDes, Ndes: NDes, Vdes: VDes }, {
      unit: 'kN·m', formula: 'Mw=ΣF·(z−zs)+∫q(z)(z−zs)dz（横臂放大×amp[2]/臂根×amp[0]）; My=ΣG·ox; T=ΣF·|oy|×amp[1]; M=√(Mw²+My²)（A-9 方位最不利占位，Q-E 待裁）', sourceCell: '灯杆受力计算!M310,M317,M334,M346,M356',
      children: [node('Mwstd', Mw, { unit: 'kN·m' }), node('Tstd', T, { unit: 'kN·m' }), node('Nstd', N, { unit: 'kN' })]
    }));
  }
  return { bySection: out, trace: tr };
}
```

---

## app/core/index.js
> 用途：L0 core/index.js — @pole/core 入口。§C.3 硬规则1：exports 只暴露纯函数与常量；dependencies 恒为空。

```js
// L0 core/index.js — @pole/core 入口。§C.3 硬规则1：exports 只暴露纯函数与常量；dependencies 恒为空。
export { runCalculation } from './kernel.js';
export { normalize, validateInput, mergePolicy, DEFAULT_POLICY, SCHEMA_VERSION } from './domain.js';
export { resolveCodeTables } from './tables.js';
export { CHECK_IDS, CHECK_SPEC } from './checks.js';
export { solveStiffness, analyticUniform, analyticUniformTheta, mohrSingle, momentAt } from './stiffness.js';
export { sectionProps } from './section.js';
export { node, fmt } from './trace.js';
```

---

## app/core/kernel.js
> 用途：L0 core/kernel.js — S0~S11 编排（纯函数：数表由入参注入=红线4；无任何 IO/npm/环境访问=红线1）

```js
// L0 core/kernel.js — S0~S11 编排（纯函数：数表由入参注入=红线4；无任何 IO/npm/环境访问=红线1）
import { normalize, validateInput, mergePolicy } from './domain.js';
import { resolveCodeTables } from './tables.js';
import { sectionProps } from './section.js';
import { deviceWind, segmentWind } from './wind.js';
import { buildTopology, sectionForces } from './forces.js';
import { solveStiffness, profileCurves } from './stiffness.js';
import { CHECK_IDS, CHECK_SPEC, strengthCheck, stiffnessCheck, flangeChecks, boltChecks, foundationChecks } from './checks.js';
import { node } from './trace.js';
export function runCalculation(rawInput, { snapshot, policy }) {
  const input = normalize(rawInput);
  if (policy) input.policy = mergePolicy(policy);
  const pol = input.policy;
  const val = validateInput(input);
  if (!val.ok) { const e = new Error('输入域检查未通过'); e.code = 'E_VALIDATION'; e.details = val.errors; throw e; }
  const env = Object.assign({ gammaG: 1.3, gammaQ: 1.5 }, input.environment);
  const ctx = resolveCodeTables(snapshot, env.roughness);
  const warnings = val.warnings.slice();
  const trace = [];
  // S2 截面特性（每构件自身 E/Ix=R-22）
  const props = {};
  for (const m of input.members) {
    const p = sectionProps(m, ctx);
    p.E = ctx.youngs(m.material);
    p.EI = p.E * p.Ix;
    p.muS = m.muS != null ? m.muS : null;
    props[m.key] = p;
    m.weight = p.weight; m.De = p.De;
    trace.push(p.trace);
  }
  const { vs, arms, geom } = buildTopology(input);
  // S3 设备风压 + S4 构件风振链
  const wDev = {};
  for (const d of input.devices) { const w = deviceWind(d, env, ctx, pol); wDev[d.key] = w; trace.push(w.trace); }
  const wSeg = {};
  for (const m of input.members) {
    const p = props[m.key];
    const segLike = { key: m.key, shape: m.shape, h: m.kind === 'vsegment' ? p.H : p.H, zb: m.kind === 'vsegment' ? m.zb : 0, zt: m.kind === 'vsegment' ? m.zt : p.H, De: p.De, muS: m.muS, role: m.role };
    wSeg[m.key] = segmentWind(segLike, geom, env, ctx, pol); trace.push(wSeg[m.key].trace);
    if (ctx.muSConflict && m.shape === '十六边形') warnings.push({ id: 'D11', field: m.key, msg: '十六边形 μs 表值与 M303 IF 分支并存（0.8/0.9），判定按表值，原样不修正' });
  }
  // S5 控制截面内力
  const S = sectionForces(input, { vs, arms, geom }, wSeg, wDev, env, pol);
  trace.push(...S.trace);
  const checks = [];
  // S6 强度：立杆段 + 臂根（legacy 四 id 映射 role）
  const legacyMap = { base: 'strength.base', main: 'strength.mainPole', sub: 'strength.subPole', 基座: 'strength.base', 主杆: 'strength.mainPole', 副杆: 'strength.subPole' };
  for (const vseg of vs) {
    const id = legacyMap[vseg.role] || ('strength.' + vseg.key);
    if (!CHECK_SPEC[id] && !id.startsWith('strength.')) continue;
    const sec = S.bySection[vseg.key + '@bottom'];
    const notes = [];
    if (id === 'strength.mainPole' && pol.mainPoleStrengthRef === 'corrected') notes.push('D1/D15：原表引用行误（7.2→263.1 翻案）已按 corrected 计算，excelParity 仅报告层对照');
    const chk = strengthCheck(CHECK_SPEC[id] ? id : id, sec, props[vseg.key], ctx, notes);
    if (!CHECK_SPEC[id]) { chk.title = vseg.key + ' 强度'; chk.group = 'strength'; chk.unit = 'MPa'; }
    checks.push(chk);
  }
  for (const a of arms) {
    const sec = S.bySection[a.key + '@root'];
    const chk = strengthCheck('strength.arm', sec, props[a.key], ctx, ['A-12：臂强度按 dump M69 完整式（含轴/扭项），设计方案 §2.4 简化表述以 dump 为准']);
    if (arms.length > 1) chk.id = 'strength.' + a.key;
    chk.title = a.key + ((a.armType && a.armType !== a.key) ? '（' + a.armType + '）' : '') + ' 强度';
    chk.armType = a.armType || '横臂';
    checks.push(chk);
  }
  // S7 法兰 + S8 螺栓（连接副数组）
  for (const conn of (input.connections || [])) {
    // 输入允许平铺 n/diaMm/X，统一收拢进 bolts 结构
    if (!conn.bolts) conn.bolts = { n: conn.n, diaMm: conn.diaMm, X: conn.X };
    if (!conn.flange) conn.flange = { tRealMm: conn.tRealMm, L: conn.L, l: conn.l, betaDeg: conn.betaDeg, eta: conn.eta };
    const hostKey = conn.memberKey;
    const sec = S.bySection[conn.sectionKey || (hostKey + (conn.part === 'arm' ? '@root' : '@bottom'))];
    if (!sec) { warnings.push({ id: 'E1', field: conn.key, msg: '连接副截面定位失败，已跳过（自检报错）' }); continue; }
    conn.idBolt = conn.boltMode === 'arm' ? 'bolt.arm' : 'bolt.base';
    conn.idFlange = conn.boltMode === 'arm' ? 'flange.arm' : 'flange.base';
    if (arms.length > 1 || (input.connections || []).filter(c => c.boltMode === 'arm').length > 1) { conn.idBolt = 'bolt.' + conn.key; conn.idFlange = 'flange.' + conn.key; }
    // 法兰需要单栓最大拉力：先算 Fd 组
    const bl = boltChecks(conn, sec, ctx, pol, sec.sectionKey);
    const Fd = bl[0].value;
    checks.push(flangeChecks(conn, Fd, ctx));
    checks.push(...bl);
  }
  // S9 刚度（判定=withWidth；对照=excel；allow 双口径）
  const vlist = vs.slice().sort((a, b) => a.zb - b.zb).map(x => Object.assign({}, x, { EI: props[x.key].EI }));
  const devRows = input.devices.map(d => ({ z: d.stationElev, F: wDev[d.key].Fstd, tag: d.key }));
  const hostZ = (a) => a.attachElev != null ? a.attachElev : (vlist.find(x => x.key === a.parentKey) || vlist[vlist.length - 1]).zt;
  const armRows = arms.map(a => ({ z: hostZ(a), F: wSeg[a.key].q0std * a.len, tag: a.key }));
  const armRowsExcel = arms.map(a => ({ z: hostZ(a), F: wSeg[a.key].q0std_excel * a.len, tag: a.key }));
  const qJ = vlist.map(v => ({ z0: v.zb, z1: v.zt, q: wSeg[v.key].q0std, qExcel: wSeg[v.key].q0std_excel, memberKey: v.key }));
  const stJ = solveStiffness({ vs: vlist, qsegs: qJ.map(q => ({ z0: q.z0, z1: q.z1, q: q.q, memberKey: q.memberKey })), points: devRows.concat(armRows), Htop: geom.Htotal, steps: pol.mohrStepsPerSegment });
  const curveJ = profileCurves({ vs: vlist, qsegs: qJ.map(q => ({ z0: q.z0, z1: q.z1, q: q.q, memberKey: q.memberKey })), points: devRows.concat(armRows), Htop: geom.Htotal, steps: pol.mohrStepsPerSegment });
  const stC = solveStiffness({ vs: vlist, qsegs: vlist.map(v => ({ z0: v.zb, z1: v.zt, q: wSeg[v.key].q0std_excel, memberKey: v.key })), points: devRows.concat(armRowsExcel), Htop: geom.Htotal, steps: pol.mohrStepsPerSegment });
  const allowJ = (pol.deflectionAllow === 'total' ? geom.Htotal : (geom.Htotal - vlist[vlist.length - 1].h)) / ctx.allowDiv;
  const allowC = (pol.deflectionAllow === 'total' ? (geom.Htotal - vlist[vlist.length - 1].h) : geom.Htotal) / ctx.allowDiv;
  const st = stiffnessCheck(stJ, stC, allowJ, allowC, pol);
  st.curve = curveJ;
  if (pol.deflectionMethod === 'independent') { st.value = stJ.independent; st.utilization = st.value / allowJ; st.verdict = st.value <= allowJ ? 'pass' : 'fail'; st.notes = ['independent=去 θ·h 传递（复现原表 u_x 两项装配，R-21 高危项对照）']; }
  checks.push(st);
  warnings.push({ id: 'D12', field: 'stiffness', msg: 'STIFFNESS_CALIBER_WARNING' }); // 页脚文案在 adapters/report（core 不携数表字面量）
  // S10 基础（标准值→基底截面 A-13；γc=20/γsoil=25 分对象=G-10）
  const baseSec = S.bySection[vs[0].key + '@bottom'];
  const gChecks = foundationChecks(baseSec, ctx, input.ground || {}, geom, pol);
  checks.push(...gChecks.filter(c => !c.isCalc));
  const geoCalc = gChecks.find(c => c.isCalc);
  trace.push(node('S10.基础作用力', { Nk: geoCalc.value.Nk, Mk: geoCalc.value.Mk, Ph: geoCalc.value.Ph }, { formula: 'Nk=N_std+基础自重+覆土; Mk=M_std@基座底+V_std·埋深(A-13); Ph=V_std', sourceCell: '计算报告!E152:E171' }));
  // S11 自检
  const selfCheck = buildSelfCheck(input, checks, stJ, baseSec, warnings);
  return { ok: true, checks, trace, warnings, selfCheck, geo: geoCalc.value, sections: S.bySection, geom,
    stiffness: { judgment: stJ, compare: stC }, policy: pol };
}
function buildSelfCheck(input, checks, stJ, baseSec, warnings) {
  const issues = [];
  const groups = {};
  for (const c of checks) { if (!groups[c.group]) groups[c.group] = 0; groups[c.group]++; }
  const legacy = input.members.filter(m => m.kind === 'vsegment').length === 3;
  if (legacy && checks.filter(c => CHECK_IDS.includes(c.id)).length < 19) issues.push('legacy 模式校核少于 19 条');
  for (const c of checks) if (c.hasVerdict && !Number.isFinite(c.value)) issues.push(c.id + ' 数值非有限');
  const segSum = stJ.segments.reduce((a, s) => a + s.selfU + s.thetaTransfer, 0);
  if (Math.abs(segSum - stJ.perSegmentTotal) > 1e-9) issues.push('R-23：各段贡献合计与总挠度不自洽');
  if (baseSec && !(baseSec.Nstd >= 0)) issues.push('基底轴力异常');
  return { ok: issues.length === 0, issues, groupCounts: groups, note: '自检与 trace 同步（原文件自检项语义）' };
}
```

---

## app/core/section.js
> 用途：L0 core/section.js — S2 截面特性/迎风面积/自重（照抄设计方案 §2.3 S2 与 dump 部件表 M52/M55/M58:M63 的 IF 链形式）

```js
// L0 core/section.js — S2 截面特性/迎风面积/自重（照抄设计方案 §2.3 S2 与 dump 部件表 M52/M55/M58:M63 的 IF 链形式）
import { node } from './trace.js';
export function sectionProps(m, ctx) {
  const K = ctx.kTable(m.shape);
  const p = { shape: m.shape, material: m.material };
  if (m.kind === 'vsegment') { p.H = m.h; p.De = (m.dBottom + m.dTop) / 2; }
  else { p.H = m.len; p.De = (m.dBottom + m.dTop) / 2; }
  p.D = m.dBottom; p.t = m.t;
  p.Ag = K.kA * m.dBottom * m.t;
  p.Ix = K.kI * Math.pow(m.dBottom, 3) * m.t; p.Iy = p.Ix;
  let cx = K.kC * (m.dBottom + m.t), cy = cx;
  if (m.angleApply) {
    const a = (m.angleDeg != null ? m.angleDeg : K.angle) * Math.PI / 180;
    cx = cx * Math.cos(a);
    cy = cy * Math.sin(Math.PI / 2 - a);
  }
  p.Cx = cx; p.Cy = cy;
  p.Q_It = K.kQ / (m.dBottom * m.t);
  p.C_J = K.kJ * (m.dBottom + m.t) / (Math.pow(m.dBottom, 3) * m.t);
  p.area = p.H * p.De; // 迎风面积 A=H·De（构件段）
  const rho = ctx.density(m.material);
  const kAw = ctx.weightKA(m.shape, m);
  // 自重：((kAw·(De²−(De−2t)²)/4)·L·ρ)·10 + 手填附加（+法兰 A·t·ρ 计入附加，见 addWeightKN）
  p.weight = ((kAw * (Math.pow(p.De, 2) - Math.pow(p.De - 2 * m.t, 2) / 1) / 4) * p.H * rho) * ctx.consts.G_GRAVITY + (m.addWeightKN || 0);
  p.trace = node(m.key + '.截面特性', { De: p.De, Ag: p.Ag, Ix: p.Ix }, {
    unit: 'm,m2,m4',
    formula: 'De=(D+d)/2; Ag=kA·D·t; Ix=kI·D^3·t; Cx=kC·(D+t)'+(m.angleApply?'·cos(θ)':'')+'; A=H·De; w=(kAw(De²−(De−2t)²)/4)·H·ρ·g',
    sourceCell: '部件表!M52,M54,M55,M58:M63',
    children: [
      node('De', p.De, { unit: 'm', formula: 'De=(D+d)/2', substitution: 'D=' + p.D + ', d=' + m.dTop }),
      node('Ix', p.Ix, { unit: 'm4', formula: 'Ix=kI·D^3·t', substitution: 'kI=' + K.kI }),
      node('ρ', rho, { unit: 'g/cm3', formula: 'IF链(M48)', sourceCell: 'Q48' }),
      node('kAw', kAw, { unit: '-', formula: '自重专用第二套系数(G-5 分段分支)', sourceCell: 'M47/M83/M241' }),
      node('w自重', p.weight, { unit: 'kN', formula: '((kAw(De²-(De-2t)²)/4)·H·ρ)·g+附加', sourceCell: 'M55' })
    ]
  });
  return p;
}
```

---

## app/core/stiffness.js
> 用途：L0 core/stiffness.js — S9 刚度主算法（ADR-005 v2.2 + §X-F 算法契约；防 R-21 漏 θ·h / R-22 分段EI错配 / R-23 分段不可见）

```js
// L0 core/stiffness.js — S9 刚度主算法（ADR-005 v2.2 + §X-F 算法契约；防 R-21 漏 θ·h / R-22 分段EI错配 / R-23 分段不可见）
// Mohr 单位荷载积分：u_top = Σ_i ∫_{段i} M(z)·(Htop−z)/EI_i dz。m(z)=Htop−z 线性拆分使每段严格分解为：
//   selfU_i(本段自身变形=∫M·(z1−z)/EI) + theta_i·(Htop−z1_i)(θ·h 刚体传递)，③上段荷载在本段的附加弯矩已含于 M(z)。
// 段内被积函数为三次多项式（q 常量+点力线性 M，m 线性），Simpson 偶数步精确到机器精度 → 退化不变量 ≤1e-9 可满足。
export function momentAt(z, qsegs, points) {
  let M = 0;
  for (const p of points) if (p.z > z) M += p.F * (p.z - z);
  for (const s of qsegs) {
    const a = Math.max(s.z0, z), b = s.z1; if (b <= a) continue;
    M += s.q * (b - a) * ((a + b) / 2 - z);
  }
  return M;
}
function simpson(f, z0, z1, n) {
  if (n % 2) n += 1;
  const h = (z1 - z0) / n; let s = f(z0) + f(z1);
  for (let i = 1; i < n; i++) s += f(z0 + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}
export function solveStiffness({ vs, qsegs, points, Htop, steps = 24 }) {
  let cumSelf = 0, cumTransfer = 0;
  const segments = [];
  for (let i = 0; i < vs.length; i++) {
    const v = vs[i], seg = qsegs[i];
    const EI = v.EI;
    const Mz = (z) => momentAt(z, qsegs, points);
    const selfU = simpson((z) => Mz(z) * (v.zt - z) / EI, v.zb, v.zt, steps * 2);
    const thetaOwn = simpson((z) => Mz(z) / EI, v.zb, v.zt, steps * 2);
    const hAbove = Htop - v.zt;
    const thetaTransfer = thetaOwn * hAbove;
    cumSelf += selfU; cumTransfer += thetaTransfer;
    segments.push({
      memberKey: v.key, EI, z0: v.zb, z1: v.zt, mTop: Mz(v.zt), mBottom: Mz(v.zb),
      thetaOwn, thetaTransfer, selfU, cumulativeU: cumSelf + cumTransfer, hAbove
    });
  }
  const perSegmentTotal = cumSelf + cumTransfer;
  const independent = cumSelf; // 去传递=原表 u_x 两项装配的语义等价
  return { segments, perSegmentTotal, independent, transferTotal: cumTransfer, selfTotal: cumSelf };
}
// —— 属性测试用的独立小函数（闭式解析解，作退化不变量基准） ——
export function profileCurves({ vs, qsegs, points, Htop, steps = 24 }) {
  // 沿高度采样：u(z)=∫_0^z? 用顶位移定义 u_free(z)=∫M(ζ)·(z−ζ)⁺/EI dζ（ζ≤z），即 z 处相对固端的自由挠度
  const EIof = (z) => { for (const v of vs) { if (z >= v.zb - 1e-12 && z <= v.zt + 1e-12) return v.EI; } return vs[vs.length - 1].EI; };
  const qof = (z) => { for (const q of qsegs) { if (z >= q.z0 - 1e-12 && z <= q.z1 + 1e-12) return q.q; } return 0; };
  const uAt = (z) => { let acc = 0; for (let i = 0; i < vs.length; i++) { const v = vs[i]; const a = v.zb, b = Math.min(v.zt, z); if (b <= a) continue; const h = (b - a) / (steps * 2); let s = 0; for (let k = 0; k <= steps * 2; k++) { const zz = a + k * h; const wgt = (k === 0 || k === steps * 2) ? 1 : (k % 2 ? 4 : 2); s += wgt * momentAt(zz, qsegs, points) * Math.max(0, z - zz) / v.EI; } acc += s * h / 3; } return acc; }; // 积分用本段 EI，边界不串段
  const zts = new Set([0]); for (const v of vs) { zts.add(v.zb); zts.add(v.zt); zts.add((v.zb + v.zt) / 2); }
  const zs = Array.from(zts).sort((a, b) => a - b);
  return { zs: zs, u: zs.map(uAt), q: zs.map(qof), qExcel: zs.map((z) => { const seg = vs.find(v => z >= v.zb - 1e-12 && z <= v.zt + 1e-12); return seg ? (qsegs[vs.indexOf(seg)] || {}).qExcel != null ? qsegs[vs.indexOf(seg)].qExcel : null : null; }) };
}
export function analyticUniform({ w = 0, M0 = 0, H, E, I }) {
  return w * Math.pow(H, 4) / (8 * E * I) + M0 * Math.pow(H, 2) / (2 * E * I);
}
export function analyticUniformTheta({ w = 0, M0 = 0, H, E, I }) {
  return w * Math.pow(H, 3) / (6 * E * I) + M0 * H / (E * I);
}
export function mohrSingle({ w = 0, M0 = 0, H, EI, steps = 24 }) {
  const f = (z) => (w * Math.pow(H - z, 2) / 2 + M0 * (H - z)) * (H - z) / EI;
  return simpson(f, 0, H, steps);
}
```

---

## app/core/tables.js
> 用途：L0 core/tables.js — 数表解析（红线4：数表一律由入参 snapshot 注入，本文件不得出现任何数表字面量）

```js
// L0 core/tables.js — 数表解析（红线4：数表一律由入参 snapshot 注入，本文件不得出现任何数表字面量）
export function resolveCodeTables(snapshot, roughness) {
  const d = snapshot && snapshot.tables ? snapshot : (snapshot && snapshot.data) || {};
  const T = d.tables, C = d.constants;
  const need = (k) => { const t = T[k]; if (!t) throw tableErr(k); return t; };
  const colIdx = { A: 1, B: 2, C: 3, D: 4 };
  // 双口径并存（原表如此，不可合并）：设备行用 lookupUp（XLOOKUP 最近档），构件段用 lookupDown（VLOOKUP TRUE 下取）
  const lookupUp = (t, h) => {
    const rows = t.rows, i = colIdx[roughness];
    if (!rows) throw tableErr('rows');
    if (h <= rows[0][0]) return rows[0][i];
    for (const r of rows) { if (r[0] >= h) return r[i]; }
    return 0; // XLOOKUP if_not_found=0（超出数表上界）
  };
  const lookupDown = (t, h) => {
    const rows = t.rows, i = colIdx[roughness];
    let v = rows[0][i];
    for (const r of rows) { if (r[0] <= h) v = r[i]; else break; }
    return v;
  };
  const phi1 = (zh) => {
    const rows = need('PHI1').rows;
    if (zh <= rows[0][0]) return rows[0][1];
    for (const r of rows) { if (r[0] >= zh) return r[1]; }
    return 0;
  };
  return {
    consts: C, roughness,
    muZ: (h) => lookupUp(need('MUZ'), h), muZSegment: (h) => lookupDown(need('MUZ'), h),
    betaGz: (h) => lookupUp(need('BETAGZ'), h),
    muS: (shape) => { const m = need('MUS').map; if (!(shape in m)) throw tableErr('MUS:' + shape); return m[shape]; },
    muSConflict: need('MUS').conflict || null,
    ka1: (basis) => { const r = need('KA1').rows[basis]; if (!r) throw tableErr('KA1:' + basis); return { k: r.k[roughness], a1: r.a1[roughness] }; },
    phi1,
    I10: need('I10').map[roughness],
    kw: need('KW').map[roughness],
    boltAs: (d) => { const m = need('BOLT_AS').map; if (!(d in m)) throw tableErr('BOLT_AS:' + d); return m[d]; },
    allowStress: (mat) => { const m = need('ALLOW_STRESS').map; if (!(mat in m) || m[mat] === 0) throw tableErr('ALLOW_STRESS:' + mat + '（G-9 未覆盖材质拒绝静默得 0）'); return m[mat]; },
    density: (mat) => { const t = need('DENSITY'); return mat in t.map ? t.map[mat] : t.default; },
    youngs: (mat) => { const t = need('E_MODULUS').map; return /铝/.test(mat) ? t.aluminum : t.steel; },
    kTable: (shape) => { const r = need('K_TABLE').rows[shape]; if (!r) throw tableErr('K_TABLE:' + shape); return r; },
    weightKA: (shape, seg) => { const t = need('KA_WEIGHT'); if (seg && seg.weightKAOverride != null) return seg.weightKAOverride; return shape in t.map ? t.map[shape] : t.default; },
    allowDiv: need('ALLOW_DIV').value,
    foundation: need('FOUNDATION').defaults,
    bolts: need('BOLTS_STRESS').map,
    flange: need('FLANGE').map,
    misc: need('MISC').map
  };
}
function tableErr(k) { const e = new Error('数表缺项: ' + k); e.code = 'E_DOMAIN'; throw e; }
```

---

## app/core/trace.js
> 用途：L0 core/trace.js — TraceNode 树构建器（纯函数、零依赖；ADR-004：公式原文是数据，裁剪只发生在服务端序列化阶段）

```js
// L0 core/trace.js — TraceNode 树构建器（纯函数、零依赖；ADR-004：公式原文是数据，裁剪只发生在服务端序列化阶段）
export function node(symbol, value, opts = {}) {
  const n = { symbol, value: norm(value) };
  if (opts.unit) n.unit = opts.unit;
  if (opts.formula) n.formula = opts.formula;
  if (opts.sourceCell) n.sourceCell = opts.sourceCell;
  if (opts.substitution) n.substitution = opts.substitution;
  if (opts.children) n.children = opts.children.filter(Boolean);
  if (opts.warn) n.warn = opts.warn;
  return n;
}
export function nodes(list) { return list.flat().filter(Boolean); }
function norm(v) {
  if (typeof v === 'number' && !Number.isFinite(v)) return null; // NaN/Inf 不落 trace，转自检告警
  return v;
}
export const fmt = (v, sig = 6) => (v === null || v === undefined || !Number.isFinite(v)) ? '-' : Number(v.toPrecision(sig));
export const sub = (formula, pairs) => formula + '  [' + pairs.map(p => p[0] + '=' + fmt(p[1], 10)).join(', ') + ']'
```

---

## app/core/units.js
> 用途：L0 core/units.js — 量纲守卫（D 项，pint 轻量等价；服务 R-22 分段EI/量纲错配防护）

```js
// L0 core/units.js — 量纲守卫（D 项，pint 轻量等价；服务 R-22 分段EI/量纲错配防护）
// 注册表：字段路径 → 量纲符号；断言在 S0/S5 关键节点执行，违规抛 E_DOMAIN（禁止静默）
export const DIMS = {
  'environment.w0': 'kN/m2', 'segment.q0std': 'kN/m', 'segment.q0std_excel': 'kN/m2→当kN/m(对照)',
  'segment.wk0': 'kN/m2', 'device.Fstd': 'kN', 'section.N': 'kN', 'section.V': 'kN', 'section.M': 'kN·m', 'section.T': 'kN·m',
  'member.De': 'm', 'member.Ix': 'm4', 'member.Ag': 'm2', 'member.EI': 'kN·m2? =Pa·m4', 'device.area': 'm2', 'stiffness.u': 'm'
};
export const MM_TO_M = 1e-3;
export function assertDims(name, value, dim) {
  if (!Number.isFinite(value)) { const e = new Error('量纲断言失败 ' + name + ' (' + dim + ')：非有限值'); e.code = 'E_DOMAIN'; throw e; }
  if ((dim === 'm' || dim === 'm2' || dim === 'm4' || dim === 'kN' || dim === 'kN/m' || dim === 'kN/m2') && value <= 0 && name.indexOf('excel') < 0) {
    const e = new Error('量纲断言失败 ' + name + ' (' + dim + ')：应 > 0，实得 ' + value); e.code = 'E_DOMAIN'; throw e;
  }
  return value;
}
// 段线荷载必须完成 kN/m2→kN/m 换算检查：判定口径下 q0=wk0·De（<wk0 当 De<1），对照口径原值保留标记
export function checkLineLoadDim(qJudgment, qExcel, De) {
  if (!(De > 0)) { const e = new Error('De<=0，线荷载换算不可执行'); e.code = 'E_DOMAIN'; throw e; }
  return { converted: Math.abs(qJudgment) <= Math.abs(qExcel) * 1.000001 && De <= 1.0 || De > 1.0 };
}

```

---

## app/core/wind.js
> 用途：L0 core/wind.js — S3 设备风压（lookupUp 口径）与 S4 构件风振链（GB50009 式 8.1.1-2/8.4.3/8.4.4-1/8.4.4-2/8.4.5/8.4.6-1/8.4.6-2；dump R286-R305 实证）

```js
// L0 core/wind.js — S3 设备风压（lookupUp 口径）与 S4 构件风振链（GB50009 式 8.1.1-2/8.4.3/8.4.4-1/8.4.4-2/8.4.5/8.4.6-1/8.4.6-2；dump R286-R305 实证）
import { node } from './trace.js';
export function deviceWind(dev, env, ctx, policy) {
  const muZ = ctx.muZ(dev.stationElev), betaGz = ctx.betaGz(dev.stationElev);
  const muS = dev.muS != null ? dev.muS : ctx.muS(dev.shape || '不规则截面');
  const wk0 = env.w0 * muZ * betaGz * muS;
  const wk = wk0 * env.gammaQ;
  const tr = node(dev.key + '.设施风压', wk0, {
    unit: 'kN/m2', formula: 'wk0=w0·μz·βgz·μs（XLOOKUP 上取档，h≤5 取 5m 档）', sourceCell: '灯杆受力计算!K280',
    children: [
      node('μz', muZ, { formula: 'μz=查表(粗度档, 上取)', sourceCell: 'S280' }),
      node('βgz', betaGz, { formula: 'βgz=查表(粗度档, 上取)', sourceCell: 'T280' }),
      node('μs', muS, { formula: dev.muS != null ? '手填' : 'VLOOKUP(形状,J249:M255,3)', sourceCell: 'U280' }),
      node('wk', wk, { unit: 'kN/m2', formula: 'wk=wk0·γQ', sourceCell: 'L280' }),
      node('F标准', wk0 * dev.area, { unit: 'kN', formula: 'F=wk0·A', sourceCell: 'N280区' }),
      node('F设计', wk * dev.area, { unit: 'kN', formula: 'F=wk·A' })
    ]
  });
  return { Fstd: wk0 * dev.area, Fdes: wk * dev.area, wk0, wk, muZ, betaGz, muS, trace: tr };
}
export function segmentWind(seg, geom, env, ctx, policy) {
  // geom: {Hb:基座高, Hm:主杆高, Htotal, zRefHeight(seg)}；dump 实证（R288 三段 T1 各用本段 H；R293 φ1 的 z/H 见 zHBasis）
  const C = ctx.consts;
  const Hseg = seg.h;
  const H1 = policy.t1Basis === 'total' ? geom.Htotal : Hseg;
  const T1 = C.T1_COEF * H1;
  const x1 = Math.max(30 / T1 / Math.sqrt(ctx.kw * env.w0), 5);
  const R = Math.sqrt(C.PI * x1 * x1 / 6 / C.ZETA1 / Math.pow(1 + x1 * x1, 4 / 3));
  const rhoZ = 10 * Math.sqrt(Hseg + 60 * Math.pow(C.EULER, -Hseg / 60) - 60) / Hseg;
  const Bw = seg.De;
  const Bx = Bw > 2 * Hseg ? 2 * Hseg : Bw;
  const rhoX = 10 * Math.sqrt(Bx + 50 * Math.pow(C.EULER, -Bx / 50) - 50) / Bx;
  let zh;
  if (policy.zHBasis === 'dump' && geom.legacy) zh = seg.role === 'base' ? (geom.Hb / 2) / (geom.Hb + geom.Hm) : (geom.Hm / 2 + geom.Hb) / (geom.Hb + geom.Hm);
  else zh = ((seg.zb + seg.zt) / 2) / geom.Htotal;
  const phi1 = ctx.phi1(Math.min(1, Math.max(0, zh)));
  const zRef = policy.zHBasis === 'dump' && geom.legacy ? (seg.role === 'base' ? geom.Hb : geom.Hb + geom.Hm) : seg.zt;
  const muZ = ctx.muZSegment(zRef);
  const ka = ctx.ka1(env.kaBasis || '高耸结构');
  const Bz = ka.k * Math.pow(Hseg, ka.a1) * rhoZ * rhoX * phi1 / muZ;
  const betaZ = 1 + 2 * C.G_PEAK * ctx.I10 * Bz * Math.sqrt(1 + R * R);
  const muS = seg.muS != null ? seg.muS : ctx.muS(seg.shape);
  const wk0 = env.w0 * betaZ * muS * muZ;
  const wk = wk0 * env.gammaQ;
  // 线荷载两口径（v2.2 判定=withWidth；excel 口径降为对照）：wk0 为 kN/m2
  const q0std_withWidth = wk0 * seg.De, q0std_excel = wk0;
  const warn = wk0 && ctx.muSConflict && seg.shape === '十六边形' && policy.muS16 === 'table'
    ? 'D11 十六边形 μs 表值 0.8 与 M303 IF 分支 0.9 并存，判定按表值' : null;
  const tr = node(seg.key + '.构件风振链', wk0, {
    unit: 'kN/m2', formula: 'T1=0.013H; x1=max(30/(T1√(kw·w0)),5); R=√(πx1²/(6ζ1(1+x1²)^(4/3))); ρz=10√(H+60·e^(−H/60)−60)/H; ρx 按 B>2H 截断; Bz=k·H^a1·ρz·ρx·φ1/μz; βz=1+2gI10Bz√(1+R²); wk0=w0·βz·μs·μz（VLOOKUP 下取）',
    sourceCell: '灯杆受力计算!M288:M304', warn,
    children: [
      node('T1', T1, { unit: 's', formula: 'T1=0.013·H(' + (policy.t1Basis === 'total' ? '总高,对照口径' : '本段') + ')', sourceCell: 'M288', warn: policy.t1Basis === 'segment' ? 'Q-C：原表分段取本段 H，多段离散性待裁' : null }),
      node('x1', x1, { sourceCell: 'M297' }), node('R', R, { sourceCell: 'M298', formula: 'R=√(PI·x1²/(6ζ1(1+x1²)^(4/3)))  [PI/ζ1 由注入常量]' }),
      node('ρz', rhoZ, { sourceCell: 'M299' }), node('ρx', rhoX, { sourceCell: 'M300' }),
      node('z/H', zh, { sourceCell: 'T293/U293' }), node('φ1', phi1, { sourceCell: 'M293' }),
      node('μz', muZ, { sourceCell: 'M294', formula: 'μz=查表(下取档)' }),
      node('k/a1', [ka.k, ka.a1], { sourceCell: 'M291/M292' }), node('Bz', Bz, { sourceCell: 'M301' }),
      node('βz', betaZ, { sourceCell: 'M302', formula: 'βz=1+2·g·I10·Bz·√(1+R²)  [g 注入]' }),
      node('μs', muS, { sourceCell: 'M303' }), node('wk0', wk0, { sourceCell: 'M304' }), node('wk', wk, { sourceCell: 'M305' }),
      node('q0线(withWidth)', q0std_withWidth, { unit: 'kN/m', formula: 'q0=wk0·De（v2.2 判定口径）', warn: '对照口径 excel: q0=wk0 直接当线荷载，放大约 1/De 倍' }),
      node('q0线(excel)', q0std_excel, { unit: 'kN/m²→当kN/m', formula: 'wk_as_lineLoad（仅对照，不作判定）' })
    ]
  });
  return { wk0, wk, q0std: q0std_withWidth, q0std_excel, betaZ, muZ, muS, trace: tr };
}
```
