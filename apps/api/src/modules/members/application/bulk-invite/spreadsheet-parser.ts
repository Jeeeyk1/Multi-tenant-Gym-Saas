import * as ExcelJS from 'exceljs';
import { inflateRawSync } from 'node:zlib';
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
/** Most columns a row may have. The import reads three. */
export const MAX_IMPORT_COLUMNS = 50;
/** Largest file the import accepts, in bytes. The upload route enforces it too. */
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
/**
 * Most bytes the .xlsx may unpack to. Checked twice before it is opened: the sizes its zip directory
 * declares, then the bytes its entries actually inflate to (declared sizes can lie).
 */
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
  if (buffer.length > MAX_IMPORT_FILE_BYTES) throw tooLarge();
  const sheet = isZip(buffer) ? await readXlsx(buffer) : readCsv(buffer);
  const [header, ...rows] = sheet;
  if (!header) return [];
  if (header.cells.length > MAX_IMPORT_COLUMNS) throw tooWide();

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

function tooWide(): SpreadsheetError {
  return new SpreadsheetError(`The sheet has more than ${MAX_IMPORT_COLUMNS} columns`, 'SPREADSHEET_TOO_WIDE');
}

function tooManyRows(): SpreadsheetError {
  return new SpreadsheetError(`The sheet has more than ${MAX_IMPORT_ROWS} members; split it into smaller files`, 'SPREADSHEET_TOO_LARGE');
}

async function readXlsx(buffer: Buffer): Promise<Sheet> {
  const unpacked = declaredUnpackedSize(buffer);
  if (unpacked === null) {
    throw new SpreadsheetError('The file could not be read as an .xlsx spreadsheet', 'UNSUPPORTED_SPREADSHEET');
  }
  if (unpacked > MAX_XLSX_UNPACKED_BYTES) throw tooLarge();
  const inflated = inflatedSize(buffer, MAX_XLSX_UNPACKED_BYTES);
  if (inflated === 'too-large') throw tooLarge();
  if (inflated === null) {
    throw new SpreadsheetError('The file could not be read as an .xlsx spreadsheet', 'UNSUPPORTED_SPREADSHEET');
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
    if (cells.length > MAX_IMPORT_COLUMNS) throw tooWide();
    if (cells.every((c) => cellText(c) === '')) return;
    if (sheet.length > MAX_IMPORT_ROWS) throw tooManyRows();
    sheet.push({ rowNumber, cells });
  });
  return sheet;
}

function tooLarge(): SpreadsheetError {
  return new SpreadsheetError('The spreadsheet is too large; split it into smaller files', 'SPREADSHEET_TOO_LARGE');
}

/**
 * Bytes the zip's entries really inflate to, stopping as soon as the total passes `limit` ('too-large').
 * Null when an entry can't be read (bad header, or a compression method other than stored/deflate).
 */
function inflatedSize(buffer: Buffer, limit: number): number | 'too-large' | null {
  const entries = centralEntries(buffer);
  if (!entries) return null;
  let total = 0;
  for (const entry of entries) {
    const local = entry.localHeaderOffset;
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50) return null;
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const end = start + entry.compressedSize;
    if (end > buffer.length) return null;
    const data = buffer.subarray(start, end);
    if (entry.method === 0) {
      total += data.length;
    } else if (entry.method === 8) {
      try {
        // maxOutputLength makes zlib stop (ERR_BUFFER_TOO_LARGE) instead of filling memory.
        total += inflateRawSync(data, { maxOutputLength: limit - total + 1 }).length;
      } catch (err) {
        return (err as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE' ? 'too-large' : null;
      }
    } else {
      return null;
    }
    if (total > limit) return 'too-large';
  }
  return total;
}

interface CentralEntry {
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

/**
 * The zip's central directory entries, or null when it can't be read (or is zip64, never needed here).
 * Strict, so it sees exactly the entries the real reader (JSZip, inside exceljs) will inflate: the
 * directory must end right where the end-of-directory record starts, its size must match, and it must
 * hold exactly the number of entries the record declares. Anything looser (extra records after the
 * declared count, a shifted directory, bytes before the zip) is refused.
 */
function centralEntries(buffer: Buffer): CentralEntry[] | null {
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
  const count = buffer.readUInt16LE(eocd + 10);
  const directorySize = buffer.readUInt32LE(eocd + 12);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (count === 0xffff || offset === 0xffffffff || directorySize === 0xffffffff) return null;
  if (buffer.readUInt16LE(eocd + 8) !== count || offset + directorySize !== eocd) return null;

  const entries: CentralEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL) return null;
    const entry = {
      method: buffer.readUInt16LE(offset + 10),
      compressedSize: buffer.readUInt32LE(offset + 20),
      uncompressedSize: buffer.readUInt32LE(offset + 24),
      localHeaderOffset: buffer.readUInt32LE(offset + 42),
    };
    if (entry.compressedSize === 0xffffffff || entry.uncompressedSize === 0xffffffff || entry.localHeaderOffset === 0xffffffff) {
      return null;
    }
    entries.push(entry);
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  // The declared entries must fill the directory exactly: no extra records after them.
  return offset === eocd ? entries : null;
}

/**
 * Total uncompressed size the zip's central directory declares, or null when the file is not a zip we can read
 * (no end-of-directory record, or zip64, which a member import never needs).
 */
function declaredUnpackedSize(buffer: Buffer): number | null {
  const entries = centralEntries(buffer);
  return entries ? entries.reduce((sum, entry) => sum + entry.uncompressedSize, 0) : null;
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
  // UTF-8 never decodes to more characters than bytes, so this only fails for a buffer the caller didn't check.
  if (text.length > MAX_IMPORT_FILE_BYTES) throw tooLarge();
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
      // This comma starts field number cells.length + 1.
      if (cells.length >= MAX_IMPORT_COLUMNS) throw tooWide();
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
