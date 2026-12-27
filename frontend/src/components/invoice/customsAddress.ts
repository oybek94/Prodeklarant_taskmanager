interface ContractTerms {
  deliveryTerms?: string | null;
  customsAddress?: string | null;
}

const lines = (value: string | null | undefined): string[] => (value ?? '').split('\n').map((line) => line.trim());

/**
 * Yetkazish sharti o'zgarganda bojxona manzili. Shartnomada shart va manzil bir xil tartibdagi
 * qatorlarda turadi (1-shart — 1-manzil).
 *
 * Shartnomada yo'q (qo'lda yozilgan) manzilga va shart qo'lda yozilayotgandagi tanlovga tegilmaydi:
 * ilgari har bosilgan harfda manzil o'chib ketardi.
 */
export function customsAddressForTerm(contract: ContractTerms | null | undefined, nextTerm: string, current: string | undefined): string {
  const address = current ?? '';
  const addresses = lines(contract?.customsAddress);
  if (address.trim() && !addresses.includes(address.trim())) return address;
  const term = nextTerm.trim();
  const index = term ? lines(contract?.deliveryTerms).indexOf(term) : -1;
  return index === -1 ? address : addresses[index] ?? '';
}
