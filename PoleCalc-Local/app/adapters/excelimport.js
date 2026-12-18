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