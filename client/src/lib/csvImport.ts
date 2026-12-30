/** 宽松 CSV / Excel 解析：自动识别分隔符、引号字段、中英列表头、Excel 与 GBK 编码 */

import * as XLSX from 'xlsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

const SPREADSHEET_EXT = /\.(xlsx|xls|xlsm|xlsb)$/i;
const TEXT_TABLE_EXT = /\.(csv|tsv|txt)$/i;

export type CsvParseResult = {
  delimiter: string;
  headers: string[];
  rows: Record<string, string>[];
  normalized: Record<string, string>[];
  mapping: Record<string, string>;
  emailColumn: string | null;
  warnings: string[];
};

const FIELD_ALIASES: Record<string, string[]> = {
  name: ['name', '姓名', '名字', '员工姓名', 'user', 'username', '显示名', 'displayname'],
  email: ['email', '邮箱', '邮件', '电子邮箱', 'mail', 'e-mail', '电子邮件', '工作邮箱', 'emailaddress'],
  department: ['department', '部门', 'dept', '所属部门', '组织', 'org'],
  position: ['position', '岗位', '职位', 'title', '职务', 'job'],
  rank_level: ['rank_level', 'rank', '职级', '级别', 'level', '职务级别'],
  company: ['company', '公司', '企业', '组织名称', '单位'],
  office: ['office', '办公地点', '地点', 'location', '办公室', '办公地址'],
  employee_id: ['employee_id', '工号', '员工号', 'emp_id', '员工编号', '编号'],
  tags: ['tags', '标签', 'tag'],
};

function detectDelimiter(headerLine: string): string {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = -1;
  for (const d of candidates) {
    const count = splitCsvLine(headerLine, d).length;
    if (count > bestCount) {
      bestCount = count;
      best = d;
    }
  }
  return best;
}

/** 按分隔符拆分一行，支持双引号包裹与 "" 转义 */
export function splitCsvLine(line: string, delimiter = ','): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out.map((c) => c.replace(/^"|"$/g, '').trim());
}

function normHeader(h: string) {
  return String(h || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-]+/g, '');
}

function mapHeaderToField(header: string): string | null {
  const n = normHeader(header);
  if (!n) return null;
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    for (const a of aliases) {
      if (normHeader(a) === n || n.includes(normHeader(a)) || normHeader(a).includes(n)) {
        return field;
      }
    }
  }
  return null;
}

function findEmailColumn(headers: string[], sampleRows: string[][]): string | null {
  for (const h of headers) {
    if (mapHeaderToField(h) === 'email') return h;
  }
  let best: string | null = null;
  let bestScore = 0;
  headers.forEach((h, col) => {
    let hit = 0;
    let total = 0;
    for (const row of sampleRows.slice(0, 30)) {
      const v = String(row[col] || '').trim();
      if (!v) continue;
      total++;
      if (EMAIL_RE.test(v)) hit++;
    }
    const score = total ? hit / total : 0;
    if (score > bestScore && score >= 0.5) {
      bestScore = score;
      best = h;
    }
  });
  return best;
}

export function parseFlexibleCsv(text: string): CsvParseResult {
  const warnings: string[] = [];
  let raw = String(text || '').replace(/^\uFEFF/, '');
  raw = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = raw.split('\n').filter((l) => l.trim());
  if (!lines.length) {
    return {
      delimiter: ',',
      headers: [],
      rows: [],
      normalized: [],
      mapping: {},
      emailColumn: null,
      warnings: ['文件内容为空'],
    };
  }

  const delimiter = detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.replace(/^\uFEFF/, '').trim());
  const dataLines = lines.slice(1);
  const matrix = dataLines.map((l) => splitCsvLine(l, delimiter));

  const mapping: Record<string, string> = {};
  for (const h of headers) {
    const field = mapHeaderToField(h);
    if (field) mapping[h] = field;
  }
  const emailColumn = findEmailColumn(headers, matrix);
  if (!emailColumn) warnings.push('未识别到邮箱列，请确认表头含「邮箱」或 email');

  const rows = matrix.map((cells) => {
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = String(cells[i] ?? '').trim();
    });
    return row;
  });

  const normalized = rows.map((row) => {
    const out: Record<string, string> = {};
    for (const [h, field] of Object.entries(mapping)) {
      out[field] = row[h] || '';
    }
    Object.assign(out, row);
    if (!out.email && emailColumn) out.email = row[emailColumn] || '';
    if (!out.name && out.email) out.name = out.email.split('@')[0];
    if (!out.department) out.department = out.部门 || '未分组';
    return out;
  });

  return { delimiter, headers, rows, normalized, mapping, emailColumn, warnings };
}

export function summarizeCsvParse(result: CsvParseResult) {
  const emails = result.normalized
    .map((r) => String(r.email || '').trim().toLowerCase())
    .filter((e) => EMAIL_RE.test(e));
  const mapLabel = Object.entries(result.mapping)
    .map(([h, f]) => `${h}→${f}`)
    .join('，');
  return {
    emailCount: new Set(emails).size,
    delimiterLabel: result.delimiter === '\t' ? 'Tab' : result.delimiter,
    mapLabel: mapLabel || '（仅探测到邮箱列）',
    warnings: result.warnings,
  };
}

/** 将 Excel 工作表转为可走 parseFlexibleCsv 的文本 */
export function workbookFirstSheetToCsv(data: ArrayBuffer | Uint8Array): string {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  const wb = XLSX.read(u8, { type: 'array', cellDates: true, dense: false });
  const name = wb.SheetNames[0];
  if (!name) throw new Error('Excel 文件中没有工作表');
  const sheet = wb.Sheets[name];
  // 强制以字符串输出，避免数字邮箱/工号被科学计数
  const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, forceQuotes: false });
  if (!String(csv).trim()) throw new Error('Excel 工作表为空，请确认有表头与数据行');
  return csv;
}

export function isSpreadsheetFileName(name: string) {
  return SPREADSHEET_EXT.test(name || '');
}

export function isImportableFileName(name: string) {
  return SPREADSHEET_EXT.test(name || '') || TEXT_TABLE_EXT.test(name || '');
}

function looksLikeZipXlsx(buf: ArrayBuffer) {
  const u8 = new Uint8Array(buf);
  return u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04;
}

function looksLikeOleXls(buf: ArrayBuffer) {
  const u8 = new Uint8Array(buf);
  return u8.length >= 8 && u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0;
}

function isSpreadsheetByMime(type: string) {
  return /spreadsheet|excel|officedocument\.spreadsheetml|ms-excel/i.test(type || '');
}

/** Windows Excel「另存为 CSV」常用 ANSI/GBK，浏览器默认 UTF-8 会乱码导致表头无法识别 */
export async function readTableText(file: File): Promise<{ text: string; encoding: string }> {
  const buf = await file.arrayBuffer();
  const tryDecode = (label: string) => {
    try {
      return new TextDecoder(label as any, { fatal: false }).decode(buf);
    } catch {
      return '';
    }
  };

  const utf8 = tryDecode('utf-8');
  const gbk = tryDecode('gbk') || tryDecode('gb18030');

  const score = (t: string) => {
    if (!t) return -1;
    const head = t.slice(0, 800);
    const bad = (head.match(/\uFFFD/g) || []).length;
    return (
      (head.includes('邮箱') ? 5 : 0) +
      (head.includes('姓名') ? 3 : 0) +
      (head.includes('部门') ? 3 : 0) +
      (head.toLowerCase().includes('email') ? 4 : 0) +
      (head.toLowerCase().includes('name') ? 1 : 0) -
      bad * 2
    );
  };

  if (score(gbk) > score(utf8)) return { text: gbk, encoding: 'gbk' };
  return { text: utf8, encoding: 'utf-8' };
}

export function isImportableFile(file: File) {
  if (isImportableFileName(file.name)) return true;
  if (isSpreadsheetByMime(file.type)) return true;
  if (/text\/(csv|plain|tab-separated-values)/i.test(file.type || '')) return true;
  return false;
}

/** 统一解析上传文件：支持 .xlsx / .xls / .csv / .tsv / .txt，并按文件头嗅探 Excel */
export async function parseImportFile(file: File): Promise<CsvParseResult & { source: 'excel' | 'text' }> {
  const name = file.name || '未命名';
  const buf = await file.arrayBuffer();
  const asExcel =
    isSpreadsheetFileName(name) ||
    isSpreadsheetByMime(file.type) ||
    looksLikeZipXlsx(buf) ||
    looksLikeOleXls(buf);

  if (asExcel) {
    try {
      const csv = workbookFirstSheetToCsv(buf);
      const parsed = parseFlexibleCsv(csv);
      parsed.warnings.unshift(`已读取 Excel「${name}」首个工作表`);
      if (!parsed.emailColumn) {
        throw new Error('Excel 中未找到邮箱列，请确认首行表头含「邮箱」或 email（岗位/职级等为可选）');
      }
      const emails = parsed.normalized.filter((r) => EMAIL_RE.test(String(r.email || '').trim()));
      if (!emails.length) {
        throw new Error('Excel 已打开但没有有效邮箱行，请检查数据');
      }
      return { ...parsed, source: 'excel' };
    } catch (e: any) {
      if (TEXT_TABLE_EXT.test(name) && !isSpreadsheetFileName(name)) {
        /* fall through to text path */
      } else {
        throw new Error(e?.message || 'Excel 文件解析失败，请另存为 .xlsx 后重试');
      }
    }
  }

  if (!isImportableFile(file) && !TEXT_TABLE_EXT.test(name)) {
    throw new Error('请上传 Excel（.xlsx/.xls）或 CSV / TSV / TXT 文件');
  }

  // 文本路径需要重新读（上面已用过 arrayBuffer，File 可再次读取）
  const { text, encoding } = await readTableText(file);
  const parsed = parseFlexibleCsv(text);
  if (encoding !== 'utf-8') {
    parsed.warnings.unshift(`已按 ${encoding.toUpperCase()} 解码（Excel 中文 CSV 常见）`);
  }
  if (!parsed.emailColumn) {
    throw new Error(
      '未识别到邮箱列。若用 Excel 编辑：请直接上传 .xlsx，或另存为「CSV UTF-8（逗号分隔）」后再上传'
    );
  }
  return { ...parsed, source: 'text' };
}
