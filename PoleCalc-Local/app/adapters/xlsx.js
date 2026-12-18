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
