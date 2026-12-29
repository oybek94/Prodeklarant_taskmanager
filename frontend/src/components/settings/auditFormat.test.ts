import { describe, expect, it } from 'vitest';
import { ENTITY_OPTIONS, actionLabel, detailLines, deviceName, entityLabel, type AuditRow } from './auditFormat';

const row = (overrides: Partial<AuditRow>): AuditRow => ({ id: 1, action: 'CREATE', entity: 'TASK', entityId: 5, createdAt: '', user: null, payload: null, ...overrides });

describe('jurnal matni', () => {
  it("invoys tahriri: nima nimaga o'zgargani", () => {
    const saved = row({ entity: 'INVOICE', payload: { detail: { invoiceNumber: '12', isNew: false, changes: [{ fieldLabel: 'Narx', oldValue: '1', newValue: '2' }] } } });
    expect(actionLabel(saved)).toBe("O'zgartirdi");
    expect(detailLines(saved)).toEqual(['Invoys № 12', 'Narx: 1 → 2']);
  });

  it('xat: qabul qiluvchilar va fayllar', () => {
    expect(detailLines(row({ action: 'EMAIL_SENT', payload: { detail: { subject: 'S', to: ['a@b.c'], files: ['CMR.pdf'] } } }))).toEqual(['Mavzu: S', 'Kimga: a@b.c', 'Fayllar: CMR.pdf']);
  });

  it("buzuq yoki eski yozuvda yiqilmaydi", () => {
    expect(detailLines(row({}))).toEqual([]);
    expect(actionLabel(row({ action: 'ACCESS', payload: { method: 'DELETE' } }))).toBe("O'chirdi");
    expect(detailLines(row({ payload: { body: { title: 'Yangi', items: [1] } } }))).toEqual(['title: Yangi', 'items: [1]']);
  });

  it('yuklangan fayl nomlari forma maydonlari bilan birga', () => {
    expect(detailLines(row({ payload: { files: [{ name: 'ST-1.pdf', size: 5 }], body: { izoh: 'x' } } }))).toEqual(['Yuklangan fayllar: ST-1.pdf', 'izoh: x']);
  });

  it("sozlamalar o'zgarishi odamcha nomlar bilan chiqadi va bo'lim bo'yicha saralanadi", () => {
    const saved = row({ entity: 'BXM', payload: { body: { amountUzs: 450000, effectiveFrom: '2026-12-31T19:00:00.000Z', note: '' } } });
    expect(detailLines(saved)[0]).toBe("So'mda: 450000");
    expect(detailLines(saved)[1]).toMatch(/^Qachondan: (?!2026-12-31T)/);
    expect(detailLines(row({ payload: { body: { isActive: false } } }))).toEqual(["Ishlayapti: yo'q"]);
    expect(['KPI', 'STATE_PAYMENTS', 'BRANCHES', 'PROCESS'].map(entityLabel)).toEqual(['Ish haqi narxlari', "Davlat to'lovlari", 'Filial', 'Jarayon']);
    expect(new Set(ENTITY_OPTIONS.map(([, label]) => label)).size).toBe(ENTITY_OPTIONS.length);
  });

  it('qurilma nomi', () => {
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36')).toBe('Chrome · Windows');
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iPhone/iPad');
    expect(deviceName(null)).toBe("Noma'lum qurilma");
  });
});
