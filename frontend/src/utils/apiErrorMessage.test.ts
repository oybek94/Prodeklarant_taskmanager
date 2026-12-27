import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from './apiErrorMessage';

describe('apiErrorMessage', () => {
  it("serverning o'z izohi ustun", () => {
    expect(apiErrorMessage({ response: { data: { error: 'Bunday raqam bor' } } }, 'Shartnoma saqlanmadi')).toBe('Bunday raqam bor');
  });
  it('validatsiya xatolari maydonma-maydon chiqadi', () => {
    expect(apiErrorMessage({ response: { data: { error: 'Validation', details: [{ path: ['inn'], message: "9 xonali bo'lsin" }, { message: 'Nom kerak' }] } } }, 'X'))
      .toBe("inn: 9 xonali bo'lsin\nNom kerak");
  });
  it("tarmoq uzilishi va izohsiz xatoda nima qilish kerakligi aytiladi, inglizcha texnik matn chiqmaydi", () => {
    expect(apiErrorMessage({ message: 'Network Error', request: {} }, 'Filial saqlanmadi')).toMatch(/^Filial saqlanmadi: serverga ulanib bo'lmadi/);
    expect(apiErrorMessage(Object.assign(new Error('Request failed with status code 500'), { response: { data: {} } }), 'Filial saqlanmadi'))
      .toBe("Filial saqlanmadi. Qayta urinib ko'ring.");
  });
  it("o'zimiz tashlagan Error izohi saqlanadi", () => {
    expect(apiErrorMessage(new Error('Shablon topilmadi'), 'X')).toBe('Shablon topilmadi');
  });
});
