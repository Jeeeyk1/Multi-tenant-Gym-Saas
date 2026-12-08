import * as ExcelJS from 'exceljs';
import { DomainError } from '../../../../common/errors/domain.error';

export interface ParsedMemberRow {
  /** 1-based row number in the sheet (header is row 1), for error messages. */
  rowNumber: number;
  fullName: string;
  email: string;
  /** Normalized YYYY-MM-DD, or '' when the cell couldn't be parsed as a date. */
  expiryDate: string;
}

/** Most members one import may hold; larger gyms split the file. */
export const MAX_IMPORT_ROWS = 2000;
/** Most columns the header row may have. The import reads three. */
export const MAX_IMPORT_COLUMNS = 50;
/** Most bytes the .xlsx may unpack to, by its own zip directory; refused before it is opened. */
export const MAX_XLSX_UNPACKED_BYTES = 50 * 1024 * 1024;

export class SpreadsheetError extends DomainError {
  readonly statusCode = 400;
}

// Header names are matched case-insensitively against these aliases, so a gym's
// existing sheet usually works without renaming columns.
const HEADER_ALIASES: Record<'fullName' | 'email' | 'expiry', string[]> = {
  fullName: ['name', 'full name', 'fullname', 'member name', 'member'],
  email: ['email', 'e-mail', 'email address'],
  expiry: ['expiry', 'expiry date', 'expirydate', 'expiration', 'expiration date', 'expires', 'expires on', 'valid until', 'end date'],
};

/** A sheet as rows of cell values, with each row's number in the file. */
type Sheet = { rowNumber: number; cells: unknown[] }[];

/**
 * Parses the first sheet of an .xlsx file, or a .csv file, into normalized member rows. The format comes from the
 * content (an .xlsx file is a zip), not the file name. An .xlsx that would unpack to more than
 * MAX_XLSX_UNPACKED_BYTES is refused before it is opened; rows and columns are limited for both formats.
 */
export async function parseMemberSpreadsheet(buffer: Buffer): Promise<ParsedMemberRow[]> {
  const sheet = isZip(buffer) ? await readXlsx(buffer) : readCsv(buffer);
  const [header, ...rows] = sheet;
  if (!header) return [];
  if (header.cells.length > MAX_IMPORT_COLUMNS) {
    throw new SpreadsheetError(`The sheet has more than ${MAX_IMPORT_COLUMNS} columns`, 'SPREADSHEET_TOO_WIDE');
  }

  const names = header.cells.map((c) => cellText(c).toLowerCase());
  const column = (aliases: string[]) => names.findIndex((n) => aliases.includes(n));
  const nameCol = column(HEADER_ALIASES.fullName);
  const emailCol = column(HEADER_ALIASES.email);
  const expiryCol = column(HEADER_ALIASES.expiry);
  const at = (cells: unknown[], col: number) => (col >= 0 ? cells[col] : undefined);

  return rows.map(({ rowNumber, cells }) => ({
    rowNumber,
    fullName: cellText(at(cells, nameCol)),
    email: cellText(at(cells, emailCol)).toLowerCase(),
    expiryDate: normalizeDate(at(cells, expiryCol)),
  }));
}

function isZip(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer.readUInt32LE(0) === 0x04034b50; // "PK\x03\x04"
}

/** Old binary Excel (.xls) and other OLE files start with this signature. */
function isOleFile(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
}

function tooManyRows(): SpreadsheetError {
  return new SpreadsheetError(`The sheet has more than ${MAX_IMPORT_ROWS} members; split it into smaller files`, 'SPREADSHEET_TOO_LARGE');
}

async function readXlsx(buffer: Buffer): Promise<Sheet> {
  const unpacked = declaredUnpackedSize(buffer);
  if (unpacked === null) {
    throw new SpreadsheetError('The file could not be read as an .xlsx spreadsheet', 'UNSUPPORTED_SPREADSHEET');
  }
  if (unpacked > MAX_XLSX_UNPACKED_BYTES) {
    throw new SpreadsheetError('The spreadsheet is too large; split it into smaller files', 'SPREADSHEET_TOO_LARGE');
  }

  const workbook = new ExcelJS.Workbook();
  try {
    // exceljs declares its own Buffer type, older than the Node typings.
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new SpreadsheetError('The file could not be read as an .xlsx spreadsheet', 'UNSUPPORTED_SPREADSHEET');
  }
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const sheet: Sheet = [];
  worksheet.eachRow((row, rowNumber) => {
    // row.values is 1-based (index 0 is empty).
    const cells = (row.values as unknown[]).slice(1);
    if (cells.every((c) => cellText(c) === '')) return;
    if (sheet.length > MAX_IMPORT_ROWS) throw tooManyRows();
    sheet.push({ rowNumber, cells });
  });
  return sheet;
}

/**
 * Total uncompressed size the zip's central directory declares, or null when the file is not a zip we can read
 * (no end-of-directory record, or zip64, which a member import never needs).
 */
function declaredUnpackedSize(buffer: Buffer): number | null {
  const EOCD = 0x06054b50;
  const CENTRAL = 0x02014b50;
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 0xffff); i--) {
    if (buffer.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (entries === 0xffff || offset === 0xffffffff) return null;

  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL) return null;
    const size = buffer.readUInt32LE(offset + 24);
    if (size === 0xffffffff) return null;
    total += size;
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  return total;
}

/** RFC 4180 CSV: comma separated, double-quoted fields may hold commas, quotes ("") and line breaks. */
function readCsv(buffer: Buffer): Sheet {
  if (isOleFile(buffer)) {
    throw new SpreadsheetError('Old .xls files are not supported; save the sheet as .xlsx or .csv', 'UNSUPPORTED_SPREADSHEET');
  }
  if (buffer.includes(0)) {
    throw new SpreadsheetError('Upload an .xlsx or .csv file', 'UNSUPPORTED_SPREADSHEET');
  }
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const sheet: Sheet = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowStart = 1;

  const endRow = () => {
    cells.push(field);
    field = '';
    if (cells.some((c) => c.trim() !== '')) {
      if (sheet.length > MAX_IMPORT_ROWS) throw tooManyRows();
      sheet.push({ rowNumber: rowStart, cells });
    }
    cells = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        if (ch === '\n') line++;
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === ',') {
      cells.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
      line++;
      rowStart = line;
    } else {
      field += ch;
    }
  }
  if (field !== '' || cells.length > 0) endRow();
  return sheet;
}

/** Text of a cell: plain values, rich text, hyperlinks and formula results. */
function cellText(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const v = value as { richText?: { text: string }[]; text?: unknown; result?: unknown };
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('').trim();
    if (v.text !== undefined) return cellText(v.text);
    if (v.result !== undefined) return cellText(v.result);
    return '';
  }
  return String(value).trim();
}

function normalizeDate(value: unknown): string {
  const raw = typeof value === 'object' && value !== null && 'result' in value ? (value as { result: unknown }).result : value;
  // Excel dates are stored as calendar dates at midnight UTC.
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString().slice(0, 10);
  const text = cellText(raw);
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? '' : toYMD(parsed);
}

function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
