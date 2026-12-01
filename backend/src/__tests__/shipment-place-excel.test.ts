import { describe, expect, it } from 'vitest';
import { generateCmrExcel, type CmrInvoicePayload } from '../services/cmr-excel';
import { generateTirExcel } from '../services/tir-excel';

// Invoysdagi "Место отгрузки груза" filial viloyat matnidan farqli bo'lgan holat
const payload = (shipmentPlace: string | undefined) =>
  ({
    invoice: {
      invoiceNumber: '1',
      date: new Date('2026-01-15T00:00:00Z'),
      notes: null,
      additionalInfo: { shipmentPlace, deliveryTerms: 'FCA' },
      branch: { regionText: 'Filial viloyati' },
    },
    items: [],
    contract: null,
  }) as unknown as CmrInvoicePayload;

describe('Место отгрузки груза Excel shablonlarida', () => {
  it('SMR: E23 va H71 ga invoysdagi yozuv tushadi', async () => {
    const sheet = (await generateCmrExcel(payload('Олтиарикский район'))).worksheets[0]!;
    expect(sheet.getCell('E23').value).toBe('Олтиарикский район');
    expect(sheet.getCell('H71').value).toBe('Олтиарикский район');
  });

  it('TIR: B3 ga invoysdagi yozuv tushadi', async () => {
    const sheet = (await generateTirExcel(payload('Олтиарикский район'))).worksheets[0]!;
    expect(sheet.getCell('B3').value).toBe('Олтиарикский район');
  });

  it('invoysda maydon bo\'sh bo\'lsa filial yoki shablon matni yozilmaydi', async () => {
    const cmr = (await generateCmrExcel(payload(undefined))).worksheets[0]!;
    const tir = (await generateTirExcel(payload(undefined))).worksheets[0]!;
    expect(cmr.getCell('E23').value || '').toBe('');
    expect(cmr.getCell('H71').value || '').toBe('');
    expect(tir.getCell('B3').value || '').toBe('');
  });
});
