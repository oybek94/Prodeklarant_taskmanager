import { describe, expect, it } from 'vitest';
import { documentUploadError } from './uploadRules';

const file = (name: string, size = 10) => ({ name, size });

describe('documentUploadError', () => {
  it('oddiy hujjatlar o\'tadi, qolgani tushunarli xabar bilan rad etiladi', () => {
    expect(documentUploadError([file('Инвойс 12.PDF'), file('a.heic'), file('b.xlsx')])).toBeNull();
    expect(documentUploadError([file('dastur.exe')])).toContain('dastur.exe');
    expect(documentUploadError([file('nomsiz')])).toContain('nomsiz');
    expect(documentUploadError(Array.from({ length: 21 }, () => file('a.pdf')))).toContain('20 ta');
    expect(documentUploadError([file('a.pdf', 51 * 1024 * 1024)])).toContain('50 MB');
    expect(documentUploadError(Array.from({ length: 5 }, () => file('a.pdf', 45 * 1024 * 1024)))).toContain("Bo'lib");
  });
});
