export interface HeatmapDay { date: string; count: number }
export interface Heatmap {
  /** Ustunlar: dushanbadan yakshanbagacha; oxirgi hafta bugun bilan tugaydi */
  weeks: HeatmapDay[][];
  /** Oy nomi qaysi ustundan boshlanadi */
  months: { label: string; column: number }[];
  total: number;
  busiest: HeatmapDay | null;
}

const DAY_MS = 86_400_000;
const DAYS = 180;
export const MONTHS = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
export const MONTHS_FULL = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];

/** "2026-03-12" → "12-mart" */
export const dayLabel = (key: string) => `${Number(key.slice(8))}-${MONTHS_FULL[Number(key.slice(5, 7)) - 1]}`;

/** So'nggi 180 kun, haftalarga bo'lingan. Kunlar — server bilan bir xil Toshkent kuni ("YYYY-MM-DD"). */
export const buildHeatmap = (activity: HeatmapDay[], nowMs: number): Heatmap => {
  const counts = new Map(activity.map((item) => [item.date, item.count]));
  const today = Math.floor((nowMs + 5 * 3_600_000) / DAY_MS) * DAY_MS;
  const first = today - DAYS * DAY_MS;
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY_MS;

  const weeks: HeatmapDay[][] = [];
  const months: Heatmap['months'] = [];
  let total = 0;
  let busiest: HeatmapDay | null = null;
  for (let time = start; time <= today; time += DAY_MS) {
    const date = new Date(time).toISOString().slice(0, 10);
    const day = { date, count: counts.get(date) ?? 0 };
    if ((time - start) % (7 * DAY_MS) === 0) {
      weeks.push([]);
      const label = MONTHS[Number(date.slice(5, 7)) - 1];
      const last = months.at(-1);
      // Chetdagi chala oy nomi keyingisining ustiga tushmasin: kamida 3 ustun oraliq
      if (last?.label !== label) {
        if (last && weeks.length - 1 - last.column < 3) months.pop();
        months.push({ label, column: weeks.length - 1 });
      }
    }
    weeks.at(-1)!.push(day);
    total += day.count;
    if (day.count > (busiest?.count ?? 0)) busiest = day;
  }
  return { weeks, months, total, busiest };
};
