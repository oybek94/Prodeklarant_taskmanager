/** "192854.37" → "192 854.37". Satr ustida ishlaydi: katta summa number'da aniqligini yo'qotmasin */
export const formatMoney = (value: string): string => {
  const [whole, fraction] = value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
};

export const isZeroMoney = (value: string): boolean => /^-?0*(\.0*)?$/.test(value);

/** "2026-07-08" → "08.07.2026" */
export const formatDay = (value: string | null): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '';
};

/** Har doim Toshkent vaqtida: telefon boshqa mintaqada bo'lishi mumkin */
export const formatMoment = (iso: string): string =>
  new Date(iso).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
