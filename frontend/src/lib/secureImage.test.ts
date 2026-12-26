import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';

const get = vi.hoisted(() => vi.fn());
vi.mock('./api', () => ({ default: { get } }));
vi.stubGlobal('window', { location: { host: 'app.test' } });
vi.stubGlobal('FileReader', class {
  result = ''; onload: () => void = () => undefined; onerror: () => void = () => undefined;
  readAsDataURL(blob: Blob) { void blob.arrayBuffer().then((data) => { this.result = `data:${blob.type};base64,${btoa(String.fromCharCode(...new Uint8Array(data)))}`; this.onload(); }); }
});

import { cachedImageUrl, inlineContractImages, loadSecureImage, secureUploadPath } from './secureImage';

const png = () => ({ data: new Blob(['x'], { type: 'image/png' }) });
const httpError = (status: number) => new AxiosError('x', undefined, undefined, undefined, { status } as AxiosResponse);
beforeEach(() => { get.mockReset().mockImplementation(async () => png()); });

describe('himoyalangan rasmlar', () => {
  it("yo'l: nisbiy, shu saytning to'liq manzili, kirill va bo'shliq; tashqi manzilga tegilmaydi", () => {
    expect(secureUploadPath('/uploads/images/a.png')).toBe('/secure-uploads/images/a.png');
    expect(secureUploadPath('https://app.test/uploads/images/a.png')).toBe('/secure-uploads/images/a.png');
    expect(secureUploadPath('/uploads/images/Гарден Барака.png')).toBe(`/secure-uploads/images/${encodeURIComponent('Гарден Барака.png')}`);
    expect(secureUploadPath('/uploads/images/a%20b.png')).toBe('/secure-uploads/images/a%20b.png');
    for (const url of ['https://boshqa.uz/uploads/images/a.png', 'data:image/png;base64,eA==', '/favicon.png']) expect(secureUploadPath(url)).toBeNull();
  });

  it('bir rasm bir marta olinadi, xato keshda qolmaydi', async () => {
    get.mockRejectedValueOnce(httpError(500));
    await expect(loadSecureImage('/uploads/images/k.png')).rejects.toThrow();
    const [first, second] = await Promise.all([loadSecureImage('/uploads/images/k.png'), loadSecureImage('/uploads/images/k.png')]);
    expect(first).toBe(second);
    expect(cachedImageUrl('/uploads/images/k.png')).toBe(first);
    expect(get).toHaveBeenCalledTimes(2);
  });

  const contract = { id: 1, companyLogoUrl: '/uploads/images/l.png', sellerSealUrl: '/uploads/images/s.png', buyerSealUrl: null };

  it('PDF uchun rasmlar hujjatga joylanadi; muhrsiz nusxada faqat logotip olinadi', async () => {
    const sealed = await inlineContractImages(contract, true);
    expect(sealed.contract).toEqual({ ...contract, companyLogoUrl: 'data:image/png;base64,eA==', sellerSealUrl: 'data:image/png;base64,eA==' });
    get.mockClear();
    await inlineContractImages(contract, false);
    expect(get.mock.calls.map(([path]) => path)).toEqual(['/secure-uploads/images/l.png']);
  });

  it("server xatosida PDF to'xtaydi, fayl yo'q bo'lsa rasmsiz davom etadi va xabar qilinadi", async () => {
    get.mockImplementation(async (path: string) => { if (path.includes('s.png')) throw httpError(500); return png(); });
    await expect(inlineContractImages(contract, true)).rejects.toThrow();
    get.mockImplementation(async (path: string) => { if (path.includes('s.png')) throw httpError(404); return png(); });
    const result = await inlineContractImages(contract, true);
    expect(result.missing).toBe(1);
    expect(result.contract.sellerSealUrl).toBe('');
  });
});
