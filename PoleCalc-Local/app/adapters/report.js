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
