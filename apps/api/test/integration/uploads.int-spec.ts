import * as ExcelJS from 'exceljs';
import request from 'supertest';
import { createTestApp, TestApp } from './support/test-app';
import { buildWorld, World } from './support/world';
import { gymLogin, PREFIX, uniqueIp } from './support/http';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c30000000049454e44ae426082', 'hex');
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1), Buffer.from([0xff, 0xd9])]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

describe('Image uploads', () => {
  let t: TestApp;
  let world: World;
  const tokens: Record<string, string> = {};

  beforeAll(async () => {
    t = await createTestApp();
    world = await buildWorld(t.prisma);
    tokens.owner = (await gymLogin(t.app, world.a.gymCode, world.a.owner.email)).accessToken;
    tokens.staff = (await gymLogin(t.app, world.a.gymCode, world.a.staff.email)).accessToken;
    tokens.member = (await gymLogin(t.app, world.a.gymCode, world.a.member1.email)).accessToken;
  });
  afterAll(() => t.close());

  const upload = (path: string, field: string, token: string, content: Buffer, filename: string, contentType: string) =>
    request(t.app.getHttpServer())
      .post(`${PREFIX}${path}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Forwarded-For', uniqueIp())
      .attach(field, content, { filename, contentType });

  describe('leaderboard PR photo', () => {
    const path = () => `/gyms/${world.a.gymId}/leaderboard/photos`;

    it('is stored for someone who may submit PRs', async () => {
      const res = await upload(path(), 'photo', tokens.staff, JPEG, 'pr.jpg', 'image/jpeg');
      expect(res.status).toBe(201);
      expect(res.body.url).toContain(`gyms/${world.a.gymId}/leaderboard`);
    });

    it('is stored for a member proving their own PR', async () => {
      const res = await upload(path(), 'photo', tokens.member, JPEG, 'pr.jpg', 'image/jpeg');
      expect(res.status).toBe(201);
      expect(res.body.url).toContain(`gyms/${world.a.gymId}/leaderboard`);
    });

    it('is refused to a token from another gym, without storing anything', async () => {
      const otherMember = (await gymLogin(t.app, world.b.gymCode, world.b.member1.email)).accessToken;
      const before = t.storage.uploads.length;
      const res = await upload(path(), 'photo', otherMember, JPEG, 'pr.jpg', 'image/jpeg');
      expect(res.status).toBe(403);
      expect(t.storage.uploads.length).toBe(before);
    });

    it('refuses SVG, and content that is not an image whatever type it claims', async () => {
      expect((await upload(path(), 'photo', tokens.staff, SVG, 'x.svg', 'image/svg+xml')).body.code).toBe('UNSUPPORTED_IMAGE');
      const disguised = await upload(path(), 'photo', tokens.staff, SVG, 'x.jpg', 'image/jpeg');
      expect(disguised.status).toBe(400);
      expect(disguised.body.code).toBe('UNSUPPORTED_IMAGE');
    });
  });

  describe('gym logo', () => {
    const path = () => `/gyms/${world.a.gymId}/profile/logo`;

    it('accepts a PNG', async () => {
      expect((await upload(path(), 'file', tokens.owner, PNG, 'logo.png', 'image/png')).status).toBe(200);
    });

    it('refuses SVG and disguised content', async () => {
      expect((await upload(path(), 'file', tokens.owner, SVG, 'logo.svg', 'image/svg+xml')).status).toBe(400);
      expect((await upload(path(), 'file', tokens.owner, SVG, 'logo.png', 'image/png')).body.code).toBe('UNSUPPORTED_IMAGE');
    });
  });

  describe('food photo', () => {
    const path = () => `/gyms/${world.a.gymId}/members/${world.a.member1.memberId}/ai/food-photo`;

    it('accepts a JPEG from the member', async () => {
      expect((await upload(path(), 'photo', tokens.member, JPEG, 'meal.jpg', 'image/jpeg')).status).toBe(200);
    });

    it('refuses content that is not an image', async () => {
      const res = await upload(path(), 'photo', tokens.member, Buffer.from('not an image at all'), 'meal.jpg', 'image/jpeg');
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('UNSUPPORTED_IMAGE');
    });
  });

  describe('bulk member import', () => {
    const path = () => `/gyms/${world.a.gymId}/members/bulk-invite/validate`;

    it('previews an .xlsx file', async () => {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Members');
      sheet.addRow(['Name', 'Email', 'Expiry']);
      sheet.addRow(['New Person', 'new.person@example.com', new Date(Date.UTC(2027, 5, 30))]);
      sheet.addRow(['Already Here', world.a.member1.email, '2027-06-30']);
      const file = Buffer.from(await workbook.xlsx.writeBuffer());

      const res = await upload(path(), 'file', tokens.staff, file, 'members.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(res.status).toBe(200);
      expect(res.body.summary).toMatchObject({ total: 2, ready: 1, skipped: 1 });
      expect(res.body.rows[0]).toMatchObject({ email: 'new.person@example.com', expiryDate: '2027-06-30', status: 'ready' });
    });

    it('previews a .csv file and refuses one with too many rows', async () => {
      const ok = await upload(path(), 'file', tokens.staff, Buffer.from('Name,Email,Expiry\nAna,ana.x@example.com,2027-01-01\n'), 'm.csv', 'text/csv');
      expect(ok.status).toBe(200);
      expect(ok.body.summary.ready).toBe(1);

      const lines = ['Name,Email,Expiry', ...Array.from({ length: 2001 }, (_, i) => `P${i},p${i}@example.com,2027-01-01`)];
      const big = await upload(path(), 'file', tokens.staff, Buffer.from(lines.join('\n')), 'big.csv', 'text/csv');
      expect(big.status).toBe(400);
      expect(big.body.code).toBe('SPREADSHEET_TOO_LARGE');
    });

    it('refuses old .xls files', async () => {
      const res = await upload(path(), 'file', tokens.staff, Buffer.alloc(64), 'members.xls', 'application/vnd.ms-excel');
      expect(res.status).toBe(400);
    });

    it('is refused to a member', async () => {
      const res = await upload(path(), 'file', tokens.member, Buffer.from('Name,Email,Expiry\n'), 'm.csv', 'text/csv');
      expect(res.status).toBe(403);
    });
  });
});
