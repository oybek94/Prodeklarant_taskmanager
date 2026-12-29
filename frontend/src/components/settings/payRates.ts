import { STAGE_PRICE_DEFAULTS, type KpiConfig } from '../../types/settings';
import { splitByDate } from './priceFormat';

export interface StageRate {
  stageName: string;
  price: number;
  /** null — hali kiritilmagan: server birinchi hisobda shu odatiy narxni oladi */
  since: string | null;
  previous: number | null;
}

/** Vazifadagi 8 ta bosqich doim ko'rinadi; ro'yxatda yo'q eski nomlar oxirida turadi, ular bilan ham ish haqi hisoblanishi mumkin */
export function stageRates(history: KpiConfig[], now = Date.now()): { rates: StageRate[]; planned: KpiConfig[] } {
  const { planned, past } = splitByDate(history, now);
  const names = new Set([...STAGE_PRICE_DEFAULTS.map(({ stageName }) => stageName), ...past.map(({ stageName }) => stageName)]);
  const rates = [...names].map((stageName) => {
    const [current, ...older] = past.filter((config) => config.stageName === stageName);
    const price = Number(current?.price ?? STAGE_PRICE_DEFAULTS.find((stage) => stage.stageName === stageName)?.price ?? 0);
    // Ilgari hamma bosqich birga saqlanardi: narxi o'zgarmagan yozuvlar o'tkazib yuboriladi
    const different = older.findIndex((config) => Number(config.price) !== price);
    const since = different === -1 ? older[older.length - 1] ?? current : older[different - 1] ?? current;
    return { stageName, price, since: since?.effectiveFrom ?? null, previous: different === -1 ? null : Number(older[different].price) };
  });
  return { rates, planned: [...planned].reverse() };
}
