// @vitest-environment jsdom
import { act, createElement as h, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InvoiceParties } from './InvoiceParties';
import { InvoiceWeightSummary } from './InvoiceWeightSummary';
import type { Contract, InvoiceItem } from './types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
const render = (node: React.ReactNode) => act(async () => root.render(node));
/** Hujjat matni ruscha: xalqaro yozuvlardan boshqa lotincha so'z — tarjima qilinmay qolgan yorliq */
const latin = () => host.textContent!.replace(/SWIFT|E-mail/g, '').match(/[A-Za-z][A-Za-z'. ]*/g) ?? [];

const bank = (side: string) => ({
  [`${side}BankName`]: 'Банк', [`${side}BankSwift`]: '123', [`${side}BankAddress`]: 'ул. Сайёр', [`${side}BankAccount`]: '2020',
  [`${side}CorrespondentBank`]: 'Сбербанк', [`${side}CorrespondentBankSwift`]: '456', [`${side}CorrespondentBankAccount`]: '3011',
});
const party = (side: string) => ({ [`${side}Name`]: 'ООО «Агро»', [`${side}Address`]: 'г. Ташкент', [`${side}Inn`]: '301', [`${side}Ogrn`]: '115', ...bank(side) });
const contract = { id: 3, contractNumber: '12', sellerLegalAddress: 'г. Ташкент', ...party('seller'), ...party('buyer'), ...party('shipper'), ...party('consignee') } as unknown as Contract;
const parties = (props: Partial<ComponentProps<typeof InvoiceParties>>) => h(InvoiceParties, {
  selectedContractId: '3', contracts: [contract], selectedContract: contract, task: null, isSellerShipper: false, isBuyerConsignee: false, ...props,
});

describe('ruscha hujjatda yorliqlar ham ruscha', () => {
  it("rekvizitlar: PDF'dagi nomlar bilan", async () => {
    await render(parties({}));
    expect(latin()).toEqual([]);
    for (const label of ['Банковские реквизиты:', 'Банк: Банк', 'Адрес: ул. Сайёр', 'Расчётный счёт: 2020', 'Банк-корреспондент: Сбербанк', 'Корр. счёт: 3011', 'ОГРН: 115']) {
      // Sotuvchida ham, sotib oluvchida ham
      expect(host.textContent!.split(label).length - 1, label).toBeGreaterThanOrEqual(2);
    }
  });

  it('shartnoma tanlanmagan: mijoz rekvizitlari', async () => {
    const client = { name: 'ООО «Агро»', address: 'г. Ташкент', inn: '301', phone: '998', email: '1@2', bankName: 'Банк', bankSwift: '1', bankAddress: 'ул. Сайёр', bankAccount: '2020' };
    await render(parties({ selectedContractId: '', selectedContract: undefined, task: { client } }));
    expect(latin()).toEqual([]);
    expect(host.textContent).toContain('Расчётный счёт: 2020');
    await render(parties({ selectedContractId: '', selectedContract: undefined }));
    expect(latin()).toEqual([]);
  });

  it("og'irlik nazorati: suratda mijozga ham boradi", async () => {
    const item = { name: 'Слива', unit: 'кг', packagesCount: 100, grossWeight: 800, netWeight: 750, packageType: 'Ящик' } as InvoiceItem;
    await render(h(InvoiceWeightSummary, { items: [item], loaderWeight: '8200', trailerWeight: '7400', palletWeight: '' }));
    expect(latin()).toEqual([]);
    for (const label of ['Макс. вес груза (кг): 24', 'Разница (кг): +23', 'Общий вес (кг): 16', 'Вес авто (кг): 8']) expect(host.textContent).toContain(label);
  });
});
