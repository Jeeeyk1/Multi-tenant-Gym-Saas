import { BACKUP_CODE_COUNT, generateBackupCodes, normaliseBackupCode } from './backup-codes';

describe('backup codes', () => {
  it('generates ten distinct codes in xxxx-xxxx-xxxx form without look-alike characters', () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(BACKUP_CODE_COUNT);
    expect(new Set(codes).size).toBe(BACKUP_CODE_COUNT);
    codes.forEach((c) => expect(c).toMatch(/^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/));
  });

  it('normalises case, spaces and dashes so a typed code matches', () => {
    expect(normaliseBackupCode(' K7MQ-2xzr p9tf ')).toBe('k7mq2xzrp9tf');
  });
});
