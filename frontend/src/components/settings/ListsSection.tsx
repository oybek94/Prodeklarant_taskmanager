import type { PackagingTypeItem } from '../../types/settings';
import type { TnvedProduct } from '../../utils/tnvedProducts';
import { RecordsCard, type RecordsConfig } from './RecordsCard';
import { useResource } from '../common/useResource';

const PRODUCTS: RecordsConfig<TnvedProduct> = {
  url: '/tnved-products',
  title: 'Mahsulotlar',
  hint: "Invoysga mahsulot shu ro'yxatdan tanlanadi, TNVED kodi ham shundan tushadi",
  icon: 'solar:box-minimalistic-bold-duotone',
  noun: 'Mahsulot',
  fields: [
    { key: 'name', label: 'Nomi', required: 'Mahsulot nomini yozing' },
    { key: 'code', label: 'TNVED kodi', required: 'TNVED kodini yozing', inputMode: 'numeric' },
    { key: 'botanicalName', label: 'Botanika nomi' },
  ],
  toForm: ({ name, code, botanicalName }) => ({ name, code, botanicalName: botanicalName ?? '' }),
  toPayload: (form) => form,
  meta: ({ code, botanicalName }) => [code ? `TNVED ${code}` : 'TNVED kodi yozilmagan', botanicalName].filter(Boolean).join(' · '),
  deleteMessage: () => "Yangi invoyslarda tanlab bo'lmaydi. Oldingi invoyslar o'zgarmaydi.",
};

/** Bo'sh — chegara yo'q; son bo'lmasa NaN */
const kg = (text: string): number | null => {
  const clean = text.trim().replace(',', '.');
  return clean === '' ? null : /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
};
const kgText = (value: number) => String(value).replace('.', ',');

const tareText = ({ tareMin, tareMax }: Pick<PackagingTypeItem, 'tareMin' | 'tareMax'>): string => {
  if (tareMin == null && tareMax == null) return 'tara tekshirilmaydi';
  // Server faqat ikkala chegarasi bor turni tekshiradi
  if (tareMin == null || tareMax == null) return `tara tekshirilmaydi: faqat ${tareMin == null ? "eng ko'pi" : 'eng kami'} yozilgan`;
  return `tara ${tareMin === tareMax ? kgText(tareMin) : `${kgText(tareMin)}–${kgText(tareMax)}`} kg`;
};

const PACKAGING: RecordsConfig<PackagingTypeItem> = {
  url: '/packaging-types',
  title: 'Qadoq turlari',
  hint: "Tara: bitta bo'sh qadoqning og'irligi. Invoysda (brutto − netto) / qadoq soni shu oraliqdan chiqsa, dastur qadoq turi noto'g'ri tanlangan bo'lishi mumkinligini aytadi",
  icon: 'solar:box-bold-duotone',
  noun: 'Qadoq turi',
  fields: [
    { key: 'name', label: 'Nomi', required: 'Qadoq nomini yozing' },
    { key: 'code', label: 'Kodi', required: 'Qadoq kodini yozing' },
    { key: 'tareMin', label: 'Tara eng kami, kg', inputMode: 'decimal', half: true },
    { key: 'tareMax', label: "Tara eng ko'pi, kg", inputMode: 'decimal', half: true, hint: "Ikkalasi bo'sh bo'lsa, tekshirilmaydi" },
  ],
  toForm: ({ name, code, tareMin, tareMax }) => ({ name, code: code ?? '', tareMin: tareMin == null ? '' : kgText(tareMin), tareMax: tareMax == null ? '' : kgText(tareMax) }),
  toPayload: ({ name, code, tareMin, tareMax }) => ({ name, code, tareMin: kg(tareMin), tareMax: kg(tareMax) }),
  validate: ({ tareMin, tareMax }) => {
    const [min, max] = [kg(tareMin), kg(tareMax)];
    if (Number.isNaN(min)) return { tareMin: 'Kilogrammni son bilan yozing' };
    if (Number.isNaN(max)) return { tareMax: 'Kilogrammni son bilan yozing' };
    if (min === null && max !== null) return { tareMin: 'Eng kamini ham yozing' };
    if (min !== null && max === null) return { tareMax: "Eng ko'pini ham yozing" };
    return min !== null && max !== null && min > max ? { tareMax: "Eng kamidan kichik bo'lmaydi" } : {};
  },
  meta: ({ code, ...tare }) => `${code ? `Kodi ${code}` : 'Kodi yozilmagan'} · ${tareText(tare)}`,
  deleteMessage: () => "Yangi invoys va arizalarda tanlab bo'lmaydi. Oldingi invoyslarda nomi qoladi, lekin ularning FSS faylida kodi chiqmasligi mumkin.",
};

export default function ListsSection({ isAdmin }: { isAdmin: boolean }) {
  const products = useResource<TnvedProduct[]>(PRODUCTS.url);
  const packaging = useResource<PackagingTypeItem[]>(PACKAGING.url);
  return (
    <>
      <RecordsCard config={PRODUCTS} resource={products} isAdmin={isAdmin} />
      <RecordsCard config={PACKAGING} resource={packaging} isAdmin={isAdmin} />
    </>
  );
}
