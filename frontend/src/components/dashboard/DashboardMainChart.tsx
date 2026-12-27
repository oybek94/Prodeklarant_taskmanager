import React, { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import type { ScriptableContext } from 'chart.js';
import { useTheme } from '../../contexts/ThemeContext';
import type { ChartData } from '../../types/dashboard';
import { formatCount } from '../../lib/formatCount';
import { CardError, CardLoading, DashboardCard } from './DashboardCard';
import { PeriodSwitch, type Period } from './PeriodSwitch';
import { LABEL_FONT, TOOLTIP_STYLE, chartTheme } from './chartSetup';

/** "YYYY-MM-DD" → qismlar (month 0-11) */
const parseKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month: month - 1, day };
};

/** 0 = dushanba ... 6 = yakshanba */
const weekdayMon0 = (key: string) => {
  const { year, month, day } = parseKey(key);
  return (new Date(Date.UTC(year, month, day)).getUTCDay() + 6) % 7;
};

const dayKeysBetween = (startKey: string, endKey: string) => {
  const keys: string[] = [];
  const start = parseKey(startKey);
  for (let t = Date.UTC(start.year, start.month, start.day); ; t += 24 * 60 * 60 * 1000) {
    const key = new Date(t).toISOString().slice(0, 10);
    if (key > endKey) break;
    keys.push(key);
  }
  return keys;
};

const PERIOD_NAMES: Record<Period, { current: string; previous: string }> = {
  weekly: { current: 'Shu hafta', previous: "O'tgan hafta" },
  monthly: { current: 'Shu oy', previous: "O'tgan oy" },
  yearly: { current: 'Shu yil', previous: "O'tgan yil" },
};

const areaFill = ({ chart: { ctx, chartArea } }: ScriptableContext<'line'>) => {
  if (!chartArea) return 'transparent';
  const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  gradient.addColorStop(0, 'rgba(59, 130, 246, 0.25)');
  gradient.addColorStop(1, 'rgba(59, 130, 246, 0)');
  return gradient;
};
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

interface DashboardMainChartProps {
  /** Tanlangan davrning ma'lumoti; hali kelmagan bo'lsa null */
  chartData: ChartData | null;
  error: boolean;
  onRetry: () => void;
  period: Period;
  setPeriod: (period: Period) => void;
}

export const DashboardMainChart: React.FC<DashboardMainChartProps> = ({ chartData, error, onRetry, period, setPeriod }) => {
  const theme = chartTheme(useTheme().theme === 'dark');
  const names = PERIOD_NAMES[period];
  const chartDataWithLabels = useMemo(() => {
    if (!chartData?.tasksCompleted || !chartData?.dateRange) {
      return { labels: [], current: [], previous: [] };
    }

    // Backend kunlarni Toshkent vaqti bilan "YYYY-MM-DD" kalit sifatida beradi — brauzer
    // vaqt zonasidan qat'i nazar kalitlar bilan ishlaymiz (new Date(key) UTC deb o'qiladi)
    const startKey = chartData.dateRange.startKey ?? chartData.dateRange.start.slice(0, 10);
    const endKey = chartData.dateRange.endKey ?? chartData.dateRange.end.slice(0, 10);
    const previousTasks = chartData.previousTasksCompleted || [];

    const labels: string[] = [];
    const current: number[] = [];
    const previous: number[] = [];

    if (period === 'weekly') {
      const weekDays = ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Yak'];
      const currentByWeekday = Array.from({ length: 7 }, () => 0);
      const previousByWeekday = Array.from({ length: 7 }, () => 0);

      chartData.tasksCompleted.forEach((item) => {
        currentByWeekday[weekdayMon0(item.date)] += item.count;
      });
      previousTasks.forEach((item) => {
        previousByWeekday[weekdayMon0(item.date)] += item.count;
      });

      for (const key of dayKeysBetween(startKey, endKey)) {
        const dayIndex = weekdayMon0(key);
        labels.push(weekDays[dayIndex]);
        current.push(currentByWeekday[dayIndex]);
        previous.push(previousByWeekday[dayIndex]);
      }
    } else if (period === 'monthly') {
      const monthShort = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
      const currentByKey = new Map(chartData.tasksCompleted.map((item) => [item.date, item.count]));
      const previousByDay = new Map<number, number>();
      previousTasks.forEach((item) => {
        const day = parseKey(item.date).day;
        previousByDay.set(day, (previousByDay.get(day) || 0) + item.count);
      });

      for (const key of dayKeysBetween(startKey, endKey)) {
        const { month, day } = parseKey(key);
        labels.push(`${day}-${monthShort[month]}`);
        current.push(currentByKey.get(key) || 0);
        previous.push(previousByDay.get(day) || 0);
      }
    } else if (period === 'yearly') {
      const monthNames = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
      const targetYear = parseKey(startKey).year;
      const endMonth = parseKey(endKey).month;
      const currentByMonth = Array.from({ length: 12 }, () => 0);
      const previousByMonth = Array.from({ length: 12 }, () => 0);

      chartData.tasksCompleted.forEach((item) => {
        const { year, month } = parseKey(item.date);
        if (year === targetYear) currentByMonth[month] += item.count;
      });
      previousTasks.forEach((item) => {
        previousByMonth[parseKey(item.date).month] += item.count;
      });

      for (let month = 0; month <= endMonth; month++) {
        labels.push(monthNames[month]);
        current.push(currentByMonth[month]);
        previous.push(previousByMonth[month]);
      }
    }

    return { labels, current, previous };
  }, [chartData, period]);

  const { labels, current, previous } = chartDataWithLabels;
  const summary = `${names.current} ${formatCount(sum(current))} ta, ${names.previous.toLowerCase()} shu kungacha ${formatCount(sum(previous))} ta`;

  return (
    <DashboardCard
      title="Yangi ishlar"
      subtitle="Ish ochilgan kuni bo'yicha"
      icon="solar:graph-up-bold-duotone"
      action={<PeriodSwitch label="Grafik davri" value={period} onChange={setPeriod} labels={{ weekly: 'Hafta', monthly: 'Oy', yearly: 'Yil' }} />}
    >
      {error && !chartData ? (
        <CardError onRetry={onRetry} />
      ) : !chartData ? (
        <CardLoading className="min-h-[280px]" />
      ) : (
        <>
          <p className="m-0 text-sm text-gray-600 dark:text-gray-300">{summary}</p>
          <div className="relative min-h-[280px] w-full flex-1">
            <div className="absolute inset-0">
              <Line
                aria-label={`Yangi ishlar. ${summary}`}
                data={{
                  labels,
                  datasets: [
                    {
                      label: names.current,
                      data: current,
                      borderColor: '#3b82f6',
                      backgroundColor: areaFill,
                      borderWidth: 3,
                      fill: true,
                      tension: 0.3,
                      pointRadius: labels.length > 14 ? 2 : 4,
                      pointHoverRadius: 6,
                      pointBackgroundColor: '#3b82f6',
                    },
                    {
                      label: names.previous,
                      data: previous,
                      borderColor: theme.axis,
                      backgroundColor: 'transparent',
                      borderWidth: 2,
                      borderDash: [5, 5],
                      tension: 0.3,
                      pointRadius: 0,
                      pointHoverRadius: 4,
                      pointBackgroundColor: theme.axis,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  interaction: { mode: 'index', intersect: false },
                  plugins: {
                    // Profile.tsx datalabels'ni global yoqadi — aks holda har nuqtada raqam chiqadi
                    datalabels: { display: false },
                    legend: { position: 'top', align: 'start', labels: { color: theme.legend, font: LABEL_FONT, usePointStyle: true, pointStyle: 'line', boxWidth: 24, padding: 16 } },
                    tooltip: { ...TOOLTIP_STYLE, mode: 'index', intersect: false },
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      border: { display: false },
                      grid: { color: theme.grid, drawTicks: false },
                      ticks: { precision: 0, maxTicksLimit: 7, font: LABEL_FONT, color: theme.axis, padding: 8 },
                    },
                    x: {
                      border: { display: false },
                      grid: { display: false },
                      ticks: { maxRotation: 0, autoSkipPadding: 12, font: LABEL_FONT, color: theme.axis, padding: 8 },
                    },
                  },
                }}
              />
            </div>
          </div>
        </>
      )}
    </DashboardCard>
  );
};
