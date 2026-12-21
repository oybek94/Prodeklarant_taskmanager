import { describe, it, expect } from 'vitest';
import { buildEmailSubject } from './emailSubject';

describe('buildEmailSubject', () => {
  it('Номер заказа to\'ldirilgan: заказ_инвойс_авто', () => {
    expect(
      buildEmailSubject({
        taskTitle: 'DZA-123 АВТО 40232BAA',
        invoiceNumber: 'DZA-123',
        additionalInfo: { orderNumber: ' 4500123 ', vehicleNumber: '40232BAA' },
      }),
    ).toBe('4500123_DZA-123_40232BAA');
  });

  it('Номер заказа bo\'sh: Инвойс № АВТО raqam', () => {
    expect(
      buildEmailSubject({
        taskTitle: 'x',
        invoiceNumber: 'DZA-123',
        additionalInfo: { orderNumber: '  ', vehicleNumber: '40232BAA' },
      }),
    ).toBe('Инвойс DZA-123 | АВТО 40232BAA');
  });

  it('Номер заказа umuman yo\'q', () => {
    expect(
      buildEmailSubject({ invoiceNumber: '55', additionalInfo: { vehicleNumber: '01A123BC' } }),
    ).toBe('Инвойс 55 | АВТО 01A123BC');
  });

  it('pritsep vehicleNumber ichida: to\'liq yoziladi', () => {
    expect(
      buildEmailSubject({
        invoiceNumber: '55',
        additionalInfo: { orderNumber: '9', vehicleNumber: '50328MBA/509685AA' },
      }),
    ).toBe('9_55_50328MBA/509685AA');
  });

  it('pritsep alohida maydonda: avto/pritsep', () => {
    expect(
      buildEmailSubject({
        invoiceNumber: '55',
        additionalInfo: { vehicleNumber: '50328MBA', trailerNumber: ' 509685AA ' },
      }),
    ).toBe('Инвойс 55 | АВТО 50328MBA/509685AA');
  });

  it('pritsep ikki marta qo\'shilmaydi', () => {
    expect(
      buildEmailSubject({
        invoiceNumber: '55',
        additionalInfo: { vehicleNumber: '50328MBA/509685AA', trailerNumber: '509685AA' },
      }),
    ).toBe('Инвойс 55 | АВТО 50328MBA/509685AA');
  });

  it('mijoz sozlamasi: faqat invoys raqami', () => {
    const additionalInfo = { orderNumber: '9', vehicleNumber: '50328MBA/509685AA' };
    expect(buildEmailSubject({ invoiceNumber: ' DZA-123 ', additionalInfo, invoiceNumberOnly: true })).toBe('DZA-123');
    expect(buildEmailSubject({ taskTitle: 'T', additionalInfo, invoiceNumberOnly: true })).toBe('T');
  });

  it('invoys yoki avto raqami yo\'q bo\'lsa task sarlavhasi', () => {
    expect(buildEmailSubject({ taskTitle: ' Sarlavha ', invoiceNumber: '55', additionalInfo: {} })).toBe('Sarlavha');
    expect(buildEmailSubject({ taskTitle: 'Sarlavha', additionalInfo: { vehicleNumber: '1' } })).toBe('Sarlavha');
    expect(buildEmailSubject({ additionalInfo: null })).toBe('');
  });
});
