import * as ExcelJS from 'exceljs';
import { deflateRawSync } from 'node:zlib';
import {
  MAX_IMPORT_COLUMNS,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  MAX_XLSX_UNPACKED_BYTES,
  parseMemberSpreadsheet,
} from './spreadsheet-parser';

async function xlsx(rows: unknown[][]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Members');
  rows.forEach((r) => sheet.addRow(r));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** A one-entry zip whose directory declares `declaredSize` bytes, whatever `content` really inflates to. */
function zipWithOneEntry(content: Buffer, declaredSize: number): Buffer {
  const name = Buffer.from('xl/worksheets/sheet1.xml');
  const data = deflateRawSync(content);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(declaredSize, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(declaredSize, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = local.length + name.length + data.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + name.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, name, data, central, name, eocd]);
}

const csv = (lines: string[], eol = '\n') => Buffer.from(lines.join(eol));
const members = (n: number) => Array.from({ length: n }, (_, i) => [`Person ${i}`, `p${i}@example.com`, '2027-01-31']);

describe('parseMemberSpreadsheet', () => {
  describe('.xlsx', () => {
    it('reads the first sheet, matching headers by alias and keeping row numbers', async () => {
      const file = await xlsx([
        ['Member Name', 'E-mail', 'Valid Until', 'Notes'],
        ['Juan Cruz', 'JUAN@example.com', new Date(Date.UTC(2027, 0, 31)), 'x'],
        [],
        [{ richText: [{ text: 'Maria ' }, { text: 'Santos' }] }, { text: 'maria@example.com', hyperlink: 'mailto:maria@example.com' }, '2027-02-28'],
      ]);
      await expect(parseMemberSpreadsheet(file)).resolves.toEqual([
        { rowNumber: 2, fullName: 'Juan Cruz', email: 'juan@example.com', expiryDate: '2027-01-31' },
        { rowNumber: 4, fullName: 'Maria Santos', email: 'maria@example.com', expiryDate: '2027-02-28' },
      ]);
    });

    it(`accepts ${MAX_IMPORT_ROWS} members and refuses one more`, async () => {
      const header = ['Name', 'Email', 'Expiry'];
      await expect(parseMemberSpreadsheet(await xlsx([header, ...members(MAX_IMPORT_ROWS)]))).resolves.toHaveLength(MAX_IMPORT_ROWS);
      await expect(parseMemberSpreadsheet(await xlsx([header, ...members(MAX_IMPORT_ROWS + 1)]))).rejects.toMatchObject({
        statusCode: 400,
        code: 'SPREADSHEET_TOO_LARGE',
      });
    });

    it(`refuses a header with more than ${MAX_IMPORT_COLUMNS} columns`, async () => {
      const header = ['Name', 'Email', 'Expiry', ...Array.from({ length: MAX_IMPORT_COLUMNS }, (_, i) => `Extra ${i}`)];
      await expect(parseMemberSpreadsheet(await xlsx([header]))).rejects.toMatchObject({ code: 'SPREADSHEET_TOO_WIDE' });
    });

    it('refuses a file that declares it unpacks to more than the limit, before opening it', async () => {
      const file = await xlsx([['Name', 'Email', 'Expiry']]);
      // Rewrite the first central directory entry's uncompressed size.
      const central = file.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
      file.writeUInt32LE(MAX_XLSX_UNPACKED_BYTES + 1, central + 24);
      await expect(parseMemberSpreadsheet(file)).rejects.toMatchObject({ code: 'SPREADSHEET_TOO_LARGE' });
    });

    it('refuses a file that inflates past the limit even though it declares a small size', async () => {
      const bomb = zipWithOneEntry(Buffer.alloc(MAX_XLSX_UNPACKED_BYTES + 1024), 1000);
      expect(bomb.length).toBeLessThan(200 * 1024); // tiny on disk
      await expect(parseMemberSpreadsheet(bomb)).rejects.toMatchObject({ code: 'SPREADSHEET_TOO_LARGE' });
    });

    it('refuses a zip whose directory holds more entries than it declares (the reader would inflate them all)', async () => {
      const file = await xlsx([['Name', 'Email', 'Expiry']]);
      const eocd = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
      const count = file.readUInt16LE(eocd + 10);
      file.writeUInt16LE(count - 1, eocd + 8);
      file.writeUInt16LE(count - 1, eocd + 10);
      await expect(parseMemberSpreadsheet(file)).rejects.toMatchObject({ code: 'UNSUPPORTED_SPREADSHEET' });
    });

    it('refuses a zip with bytes before it (a shifted directory)', async () => {
      const file = Buffer.concat([Buffer.alloc(64), await xlsx([['Name', 'Email', 'Expiry']])]);
      file.writeUInt32LE(0x04034b50, 0); // still looks like a zip at the start
      await expect(parseMemberSpreadsheet(file)).rejects.toMatchObject({ code: 'UNSUPPORTED_SPREADSHEET' });
    });

    it('refuses a zip that is not a spreadsheet', async () => {
      const notXlsx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(200, 7)]);
      await expect(parseMemberSpreadsheet(notXlsx)).rejects.toMatchObject({ code: 'UNSUPPORTED_SPREADSHEET' });
    });
  });

  describe('.csv', () => {
    it('reads quoted fields, CRLF line ends and a byte order mark', async () => {
      const file = Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        csv(['Full Name,Email,Expiry Date', '"Cruz, Juan",juan@example.com,2027-01-31', '"Ana ""AJ"" Reyes",ana@example.com,01/15/2027', ''], '\r\n'),
      ]);
      await expect(parseMemberSpreadsheet(file)).resolves.toEqual([
        { rowNumber: 2, fullName: 'Cruz, Juan', email: 'juan@example.com', expiryDate: '2027-01-31' },
        { rowNumber: 3, fullName: 'Ana "AJ" Reyes', email: 'ana@example.com', expiryDate: '2027-01-15' },
      ]);
    });

    it('leaves an unreadable date empty', async () => {
      const [row] = await parseMemberSpreadsheet(csv(['Name,Email,Expiry', 'Juan,juan@example.com,someday']));
      expect(row.expiryDate).toBe('');
    });

    it(`refuses more than ${MAX_IMPORT_ROWS} members`, async () => {
      const lines = ['Name,Email,Expiry', ...members(MAX_IMPORT_ROWS + 1).map((r) => r.join(','))];
      await expect(parseMemberSpreadsheet(csv(lines))).rejects.toMatchObject({ code: 'SPREADSHEET_TOO_LARGE' });
    });

    it(`accepts a row with ${MAX_IMPORT_COLUMNS} columns and refuses a data row with more`, async () => {
      const wide = (n: number) => ['Ana', 'ana@example.com', '2027-01-31', ...Array(n - 3).fill('x')].join(',');
      const ok = await parseMemberSpreadsheet(csv(['Name,Email,Expiry', wide(MAX_IMPORT_COLUMNS)]));
      expect(ok).toHaveLength(1);
      await expect(parseMemberSpreadsheet(csv(['Name,Email,Expiry', wide(MAX_IMPORT_COLUMNS + 1)]))).rejects.toMatchObject({
        code: 'SPREADSHEET_TOO_WIDE',
      });
    });

    it('refuses a row of separators near the size limit quickly', async () => {
      const start = Date.now();
      await expect(parseMemberSpreadsheet(Buffer.from('Name,Email,Expiry\n' + ','.repeat(MAX_IMPORT_FILE_BYTES - 100)))).rejects.toMatchObject({
        code: 'SPREADSHEET_TOO_WIDE',
      });
      expect(Date.now() - start).toBeLessThan(1000);
    });

    it('refuses a file over the size limit before reading it', async () => {
      await expect(parseMemberSpreadsheet(Buffer.alloc(MAX_IMPORT_FILE_BYTES + 1, 0x61))).rejects.toMatchObject({
        code: 'SPREADSHEET_TOO_LARGE',
      });
    });

    it('reads a long quoted field without slowing down', async () => {
      const start = Date.now();
      const rows = await parseMemberSpreadsheet(csv(['Name,Email,Expiry', `"${'"" '.repeat(500_000)}",ana@example.com,2027-01-31`]));
      expect(rows).toHaveLength(1);
      expect(Date.now() - start).toBeLessThan(2000);
    });

    it('refuses old .xls files and binary content', async () => {
      const xls = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
      await expect(parseMemberSpreadsheet(xls)).rejects.toMatchObject({ code: 'UNSUPPORTED_SPREADSHEET' });
      await expect(parseMemberSpreadsheet(Buffer.from([0x41, 0x00, 0x42]))).rejects.toMatchObject({ code: 'UNSUPPORTED_SPREADSHEET' });
    });
  });
});
