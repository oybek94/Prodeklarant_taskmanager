/** Sozlamalar bo'limlari: har birining o'z manzili bor (/settings/tariflar) */
export interface SettingsSection {
  slug: string;
  label: string;
  icon: string;
  /** Oddiy xodimda ham ishlaydigan qismi bor; qolganlariga server faqat ADMIN'ni kiritadi */
  staff?: true;
}

const SECTIONS = [
  { slug: 'kompaniya', label: 'Kompaniya', icon: 'solar:buildings-3-bold-duotone' },
  { slug: 'tariflar', label: 'Tariflar', icon: 'solar:tag-price-bold-duotone', staff: true },
  { slug: 'ish-haqi', label: 'Ish haqi', icon: 'solar:wallet-money-bold-duotone', staff: true },
  { slug: 'filiallar', label: 'Filial va hududlar', icon: 'solar:map-point-bold-duotone', staff: true },
  { slug: 'royxatlar', label: 'Mahsulot va qadoqlar', icon: 'solar:box-bold-duotone', staff: true },
  { slug: 'eslatmalar', label: 'Eslatmalar', icon: 'solar:bell-bold-duotone' },
  { slug: 'zaxira', label: 'Zaxira', icon: 'solar:database-bold-duotone' },
  { slug: 'jurnal', label: 'Jurnal', icon: 'solar:shield-check-bold-duotone' },
] as const satisfies readonly SettingsSection[];

export type SectionSlug = (typeof SECTIONS)[number]['slug'];

/** Xodim faqat o'zida ishlaydigan bo'limlarni ko'radi */
export const sectionsFor = (isAdmin: boolean): (SettingsSection & { slug: SectionSlug })[] => SECTIONS.filter((section) => isAdmin || 'staff' in section);
