import type { TnvedProduct } from '../../utils/tnvedProducts';
import type { ContractFormState, SpecRow } from './ContractWorkspaceModal';

/** Oddiy matn maydonlari: serverdan qanday kelsa, formada ham shu nomda */
const TEXT_FIELDS = [
  'contractNumber', 'emails', 'sellerName', 'sellerInn', 'sellerLegalAddress', 'sellerDetails', 'gln',
  'buyerName', 'buyerInn', 'buyerAddress', 'destinationCountry', 'buyerDetails', 'destinationPlaces',
  'shipperName', 'shipperInn', 'shipperAddress', 'shipperDetails',
  'consigneeName', 'consigneeInn', 'consigneeAddress', 'consigneeDetails',
  'supplierDirector', 'buyerDirector', 'consigneeDirector', 'goodsReleasedBy',
  'signatureUrl', 'sealUrl', 'sellerSignatureUrl', 'sellerSealUrl', 'buyerSignatureUrl', 'buyerSealUrl',
  'consigneeSignatureUrl', 'consigneeSealUrl', 'companyLogoUrl',
] as const;

type TextField = (typeof TEXT_FIELDS)[number];
/** GET /contracts/:id javobi */
export type ApiContract = Partial<Record<TextField | 'contractDate' | 'contractCurrency' | 'deliveryTerms' | 'customsAddress', string | null>> & {
  specification?: SpecRow[] | string | null;
  files?: ContractFormState['files'] | null;
};

const parseSpec = (raw: ApiContract['specification']): SpecRow[] => {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed: unknown = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Shartnoma formasi; `contract` berilmasa — bo'sh (yangi shartnoma) */
export const contractFormFrom = (contract: ApiContract = {}): ContractFormState => ({
  ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, contract[key] ?? ''])) as Record<TextField, string>,
  contractDate: contract.contractDate?.slice(0, 10) ?? '',
  contractCurrency: contract.contractCurrency || 'USD',
  deliveryTerms: (contract.deliveryTerms ?? '').split('\n'),
  customsAddress: (contract.customsAddress ?? '').split('\n'),
  specification: parseSpec(contract.specification),
  files: contract.files ?? [],
});

const pairLines = (lines: string[]) => (lines.some((line) => line.trim()) ? lines.join('\n') : undefined);
const numberOr = (value: unknown, fallback: number | undefined) => (value === null || value === undefined ? fallback : Number(value));

export const contractPayload = (form: ContractFormState, { clientId, hasShipper, hasConsignee }: { clientId: number; hasShipper: boolean; hasConsignee: boolean }) => {
  const only = (on: boolean, value: string) => (on ? value : '');
  return {
    ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, form[key]])) as Record<TextField, string>,
    clientId,
    contractDate: form.contractDate,
    contractCurrency: form.contractCurrency.trim() || 'USD',
    emails: form.emails.trim(),
    destinationCountry: form.destinationCountry.trim(),
    destinationPlaces: form.destinationPlaces.split('\n').map((line) => line.trim()).filter(Boolean).join('\n'),
    supplierDirector: form.supplierDirector.trim(),
    buyerDirector: form.buyerDirector.trim(),
    consigneeDirector: form.consigneeDirector.trim(),
    // Juftliklar qatori bir-biriga mos turadi, bo'sh qatorlar tashlanmaydi
    deliveryTerms: pairLines(form.deliveryTerms),
    customsAddress: pairLines(form.customsAddress),
    shipperName: only(hasShipper, form.shipperName),
    shipperInn: only(hasShipper, form.shipperInn),
    shipperAddress: only(hasShipper, form.shipperAddress),
    shipperDetails: only(hasShipper, form.shipperDetails),
    consigneeName: only(hasConsignee, form.consigneeName),
    consigneeInn: only(hasConsignee, form.consigneeInn),
    consigneeAddress: only(hasConsignee, form.consigneeAddress),
    consigneeDetails: only(hasConsignee, form.consigneeDetails),
    specification: form.specification.map((row) => {
      const quantity = Number(row.quantity) || 0;
      return {
        productName: row.productName || '',
        botanicalName: row.botanicalName || undefined,
        tnvedCode: row.tnvedCode || undefined,
        quantity,
        unit: row.unit || undefined,
        unitPrice: numberOr(row.unitPrice, undefined),
        totalPrice: numberOr(row.totalPrice, quantity * (Number(row.unitPrice) || 0)),
        specNumber: row.specNumber || undefined,
        productNumber: row.productNumber || undefined,
      };
    }),
    files: form.files ?? [],
  };
};

/** Spetsifikatsiyada Sozlamalardagi (TNVED) hamma mahsulot bo'ladi: borining kodi to'ldiriladi, yo'g'i qo'shiladi */
export const withTnvedProducts = (rows: SpecRow[], products: TnvedProduct[]): SpecRow[] => {
  const byName = new Map(products.map((product) => [product.name.trim(), product]));
  const filled = rows.map((row) => {
    const product = byName.get(row.productName?.trim() ?? '');
    return product ? { ...row, tnvedCode: row.tnvedCode || product.code || '', botanicalName: row.botanicalName || product.botanicalName || '' } : row;
  });
  const present = new Set(rows.map((row) => row.productName?.trim()));
  const added = products.filter((product) => !present.has(product.name.trim())).map((product) => ({
    productName: product.name, botanicalName: product.botanicalName || '', tnvedCode: product.code || '',
    quantity: 0, unit: 'кг', unitPrice: 0, totalPrice: 0, specNumber: '', productNumber: '',
  }));
  return [...filled, ...added];
};
