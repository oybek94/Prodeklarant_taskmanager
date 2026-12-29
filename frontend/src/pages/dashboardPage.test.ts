// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../lib/confirmAction';
import { readableOn } from '../components/dashboard/chartSetup';
import { unnamedControls } from '../test-controls';
import Dashboard from './Dashboard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
let role = 'ADMIN';
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Oybek Karimov', role } }) }));
let live: Record<string, () => void> | null = null;
const socket = { on: (event: string, run: () => void) => { live![event] = run; }, off: () => {} };
vi.mock('../contexts/SocketContext', () => ({ useSocket: () => (live ? socket : null) }));
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
let mobile = false;
vi.mock('../utils/useIsMobile', () => ({ useIsMobile: () => mobile }));
vi.mock('../components/tasks/TaskProcessModal', () => ({ default: ({ taskId }: { taskId: number }) => h('div', { 'data-task': taskId }) }));

/** Diagramma o'rnida: chart.js jsdom'da chizilmaydi, unga berilgan qiymatlar tekshiriladi */
interface ChartProps { data: { labels?: string[]; datasets: { label?: string; data: number[]; hidden?: boolean; backgroundColor?: unknown }[] }; options: any; 'aria-label'?: string; 'aria-hidden'?: boolean }
const charts: Record<string, ChartProps> = {};
vi.mock('react-chartjs-2', () => {
  const stub = (kind: string) => (props: ChartProps & { children?: ReactNode }) => {
    if (!props['aria-hidden']) charts[kind] = props;
    return h('canvas', { role: 'img', 'aria-label': props['aria-label'], 'aria-hidden': props['aria-hidden'] });
  };
  return { Line: stub('line'), Bar: stub('bar'), Pie: stub('pie'), Doughnut: stub('doughnut') };
});

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const card = (count: number, previousCount: number, deltaPercent: number | null) => ({ count, previousCount, deltaPercent, series: { labels: ['a', 'b'], data: [1, 2] } });
const task = (id: number, title: string, days: number) => ({
  id, title, status: 'JARAYONDA', createdAt: ago(days), client: { id: 1, name: 'Mijoz' }, branch: null,
  stages: [{ id, name: 'Invoys', status: 'BOSHLANMAGAN', stageOrder: 0 }],
});
const worker = (userId: number, name: string, completedStages: number) => ({ userId, name, completedStages, invoiceCount: 10, errorCount: 1 });
const taskError = (id: number, over = {}) => ({
  id, taskId: 70 + id, task: { id: 70 + id, title: `Ish-${id}` }, stageName: 'Deklaratsiya', amount: '150000', date: '2026-12-20', comment: 'Kod notoʻgʻri',
  createdBy: { id: 2, name: 'Topgan' }, worker: { id: 3, name: 'Qilgan' }, ...over,
});
const note = (id: number, over = {}) => ({
  id, content: `Vazifa ${id}`, isCompleted: false, completedAt: null, createdBy: { id: 1, name: 'Oybek' }, assignedTo: null, completedBy: null, xpReward: null, bountyReward: null, createdAt: ago(0), ...over,
});

let data: Record<string, unknown>;
const reset = () => {
  data = {
    '/dashboard/stats': {
      workerCompletionRanking: { weekly: Array.from({ length: 7 }, (_, i) => worker(i + 1, `Xodim${i + 1}`, 50 - i)), monthly: [], yearly: [worker(1, 'Xodim1', 500)] },
      tasksByBranch: [{ branchId: 1, branchName: 'Toshkent', count: 30 }, { branchId: 2, branchName: 'Olot', count: 10 }],
      yearlyGoalTarget: 2000,
    },
    '/dashboard/premium-stats': {
      topClients: Array.from({ length: 7 }, (_, i) => ({ clientId: i + 1, name: `Mijoz${i + 1}`, count: 20 - i })),
      activeTasks: [{ name: 'Aziz', total: 45, stages: [{ name: 'Invoys', count: 20 }, { name: 'TIR', count: 10 }, { name: 'Fito', count: 5 }] }],
      githubActivity: [{ date: new Date(Date.now() + 5 * 3_600_000 - 2 * DAY).toISOString().slice(0, 10), count: 18 }],
      processTimes: [{ name: 'Invoys', averageMinutes: 200 }],
      averageTaskTotalMinutes: 150,
    },
    '/dashboard/completed-summary': { today: card(3, 10, null), week: card(12, 8, 50), month: card(1240, 1300, -4.6), year: card(1250, 0, null) },
    '/dashboard/charts': {
      period: 'monthly', dateRange: { start: '', end: '', startKey: '2026-12-01', endKey: '2026-12-03' },
      tasksCompleted: [{ date: '2026-12-01', count: 4 }, { date: '2026-12-03', count: 5 }], previousTasksCompleted: [{ date: '2026-11-02', count: 7 }],
    },
    '/dashboard/unfinished-tasks': { tasks: [task(1, 'Eski-1', 9), task(2, 'Eski-2', 4), task(3, 'Yangi-1', 0)], total: 3, overdue: 2, oldest: { id: 1, title: 'Eski-1', createdAt: ago(9), client: null } },
    '/medals/all': [], '/workers': [], '/tasks/errors/unrated': [], '/tasks/errors/pending-delete': [],
    '/dashboard-notes': [note(1)],
    '/fumigation-reminders': [{ id: 5, truckNumber: '01A777AA', remindAt: ago(-0.1), sentAt: null, createdAt: ago(0), createdBy: { id: 1, name: 'Oybek' } }],
  };
};

let root: Root;
let host: HTMLDivElement;
const Where = () => h('output', { title: useLocation().pathname });
const path = () => document.querySelector('output')!.title;
const render = async () => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(h(MemoryRouter, { initialEntries: ['/dashboard'] }, h(Dashboard), h(Where))));
};
beforeEach(() => {
  reset(); role = 'ADMIN'; mobile = false; live = null;
  Object.keys(charts).forEach((k) => delete charts[k]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  setConfirmHandler(async () => true);
  vi.mocked(apiClient.get).mockImplementation(async (url: string) => {
    const value = data[url];
    if (value instanceof Error) throw value;
    return { status: 200, data: value };
  });
  for (const m of ['post', 'put', 'delete'] as const) vi.mocked(apiClient[m]).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const section = (title: string) => {
  const found = [...document.querySelectorAll('section')].find((s) => s.getAttribute('aria-label') === title);
  if (!found) throw new Error(`Blok topilmadi: ${title}`);
  return found;
};
const button = (scope: ParentNode, name: string | RegExp) => {
  const found = [...scope.querySelectorAll('button')].find((b) => {
    const label = b.getAttribute('aria-label') ?? b.textContent!.trim();
    return typeof name === 'string' ? label === name : name.test(label);
  });
  if (!found) throw new Error(`Tugma topilmadi: ${name}`);
  return found;
};
const click = (el: HTMLElement) => act(async () => el.click());
const type = (input: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const offline = () => Object.assign(new Error('Network Error'), { request: {} });

describe('raqam nimani sanashini yozuv to‘g‘ri aytadi', () => {
  it('yillik maqsad: bu tugagan ishlar emas, kelgan invoyslar', async () => {
    await render();
    const text = section('Yillik maqsad').textContent!;
    expect(text).toContain('Kelgan invoyslar');
    expect(text).not.toContain('Yakunlangan');
    expect(text).toMatch(/62[.,]5%/);
  });

  it('filiallar: barcha davr va hamma ishlar ekani yozilgan', async () => {
    await render();
    const text = section('Filiallar ulushi').textContent!;
    expect(text).toContain('Barcha davr');
    expect(text).not.toContain('Bajarilgan');
    expect(text).not.toContain('task');
  });

  it('reytingda «Yil» emas, 1-maydan boshlangan mavsum', async () => {
    await render();
    const box = section('Peshqadamlar');
    await click(button(box, 'Mavsum'));
    expect(box.textContent).toContain('1-maydan');
    expect(button(box, 'Mavsum').getAttribute('aria-pressed')).toBe('true');
  });

  it('bosqichlar: 3 tasidan tashqarisi ham «Boshqa bosqichlar» bo‘lib qo‘shiladi, jami ko‘rinadi', async () => {
    await render();
    const { datasets, labels } = charts.bar.data;
    expect(datasets.at(-1)).toMatchObject({ label: 'Boshqa bosqichlar', data: [10] });
    expect(datasets.reduce((sum, d) => sum + d.data[0], 0)).toBe(45);
    expect(labels![0]).toContain('45');
  });

  it('kartalar: foiz nimaga nisbatan ekani yozilgan, bugun uchun foiz yo‘q, «0%» deb aldamaydi', async () => {
    await render();
    const text = section('Kelgan invoyslar').textContent!;
    expect(text).toContain('Kecha: 10');
    expect(text).toContain("O'tgan hafta shu kungacha: 8");
    expect(text).toContain('+50');
    expect(text).not.toContain('0,0%');
    expect(text).not.toContain("o'zgarmagan"); // foiz hisoblanmagan ≠ o'zgarmagan
    expect(text).not.toMatch(/(^|\D)0%/);
  });

  it('asosiy grafik ish ochilgan kunni sanaydi; o‘tgan davr ham ko‘rinib turadi', async () => {
    await render();
    const box = section('Yangi ishlar');
    expect(box.textContent).toContain('ochilgan kuni');
    expect(charts.line.data.datasets.map((d) => [d.label, d.hidden ?? false, d.data])).toEqual([['Shu oy', false, [4, 0, 5]], ["O'tgan oy", false, [0, 7, 0]]]);
    expect(charts.line.options.scales.y.ticks.stepSize).toBeUndefined();
  });
});

describe('yuklanmasa buni ochiq aytadi va qayta urinish beradi', () => {
  it.each([
    ['/dashboard-notes', "Qilinishi kerak bo'lgan ishlar", "ishlar yo'q"],
    ['/fumigation-reminders', 'Fumigatsiya eslatmalari', "Eslatmalar yo'q"],
    ['/dashboard/premium-stats', 'Umumiy faollik', null],
    ['/dashboard/premium-stats', 'Jarayonga sarflangan vaqt', null],
    ['/dashboard/premium-stats', 'Eng faol mijozlar', null],
    ['/dashboard/premium-stats', "Kim qaysi ishni ko'proq bajaryapti", null],
    ['/dashboard/completed-summary', 'Kelgan invoyslar', null],
    ['/dashboard/completed-summary', 'Yillik maqsad', null],
    ['/dashboard/charts', 'Yangi ishlar', "Ma'lumotlar yo'q"],
    ['/dashboard/stats', 'Peshqadamlar', 'topilmadi'],
    ['/dashboard/stats', 'Filiallar ulushi', 'topilmadi'],
    ['/dashboard/stats', 'Yillik maqsad', '2 000'],
  ])('%s → «%s»', async (url, title, wrong) => {
    const good = data[url];
    data[url] = offline();
    await render();
    const box = section(title);
    expect(box.textContent).toContain("Yuklab bo'lmadi");
    if (wrong) expect(box.textContent).not.toContain(wrong);
    expect(box.querySelector('[role="status"]')).toBeNull();
    data[url] = good;
    await click(button(box, 'Qayta urinish'));
    expect(section(title).textContent).not.toContain("Yuklab bo'lmadi");
  });

  it('davr almashganda eski davr raqamlari yangi davr nomi bilan chizilmaydi', async () => {
    await render();
    let release = (_: unknown) => {};
    vi.mocked(apiClient.get).mockImplementation(() => new Promise((done) => { release = done; }));
    const box = section('Yangi ishlar');
    await click(button(box, 'Yil'));
    expect(box.querySelector('canvas')).toBeNull();
    expect(box.querySelector('[role="status"]')).not.toBeNull();
    await act(async () => release({ data: { ...(data['/dashboard/charts'] as object), period: 'yearly' } }));
    expect(section('Yangi ishlar').querySelector('canvas')).not.toBeNull();
  });
});

describe('xatoni baholash', () => {
  const open = async () => { await render(); await click(button(document, 'Baholash')); return document.querySelector<HTMLElement>('[role="dialog"]')!; };
  beforeEach(() => { data['/tasks/errors/unrated'] = [taskError(1), taskError(2)]; });

  it('summa so‘mda; baho oldindan to‘ldirilmagan; mukofot va jarima saqlashdan oldin ko‘rinadi', async () => {
    const dialog = await open();
    expect(dialog.textContent).toMatch(/UZS 150.000/);
    expect(dialog.textContent).not.toContain('$');
    await click(button(dialog, /Xatoni baholash/));
    const input = dialog.querySelector<HTMLInputElement>('input')!;
    expect(input.value).toBe('');
    expect(button(dialog, 'Saqlash').disabled).toBe(true);
    await type(input, '4');
    expect(dialog.textContent).toMatch(/20.000 so'm/);
    expect(dialog.textContent).toContain('Topgan');
    expect(dialog.textContent).toMatch(/Qilgan.*4 XP/);
    await type(input, '11');
    expect(button(dialog, 'Saqlash').disabled).toBe(true);
  });

  it('bahodan keyin oyna yopilmaydi: keyingi xato shu yerda turadi', async () => {
    const dialog = await open();
    await click(button(dialog, /Xatoni baholash/));
    await type(dialog.querySelector<HTMLInputElement>('input')!, '4');
    data['/tasks/errors/unrated'] = [taskError(2)];
    await click(button(dialog, 'Saqlash'));
    expect(apiClient.put).toHaveBeenCalledWith('/tasks/71/errors/1/rate', { rating: 4 });
    const after = document.querySelector('[role="dialog"]')!;
    expect(after.textContent).toContain('Ish-2');
    expect(after.textContent).not.toContain('Ish-1');
  });
});

describe("o'chirish so'rovi", () => {
  beforeEach(() => { data['/tasks/errors/pending-delete'] = [taskError(1)]; });

  it('bosqich, summa va izoh ko‘rinadi; tugmalar nima qilishini aytadi', async () => {
    await render();
    const text = document.body.textContent!;
    expect(text).toContain('Deklaratsiya');
    expect(text).toMatch(/150.000/);
    expect(text).toContain('Kod notoʻgʻri');
    await click(button(document, /^Rad etish/));
    expect(apiClient.post).toHaveBeenCalledWith('/tasks/71/errors/1/reject-delete');
  });

  it('javob kelguncha ikkinchi marta bosib bo‘lmaydi', async () => {
    await render();
    vi.mocked(apiClient.post).mockReturnValue(new Promise(() => {}));
    await click(button(document, /^Xatoni o'chirish/));
    expect(button(document, /^Xatoni o'chirish/).disabled).toBe(true);
    expect(button(document, /^Rad etish/).disabled).toBe(true);
  });
});

describe('fumigatsiya', () => {
  it('eslatma so‘ralmasdan o‘chmaydi, o‘chmasa xabar chiqadi', async () => {
    await render();
    const asked: ConfirmRequest[] = [];
    setConfirmHandler(async (r) => { asked.push(r); return false; });
    const remove = () => click(button(section('Fumigatsiya eslatmalari'), /01A777AA/));
    await remove();
    expect(asked[0].message).toContain('01A777AA');
    expect(apiClient.delete).not.toHaveBeenCalled();
    setConfirmHandler(async () => true);
    vi.mocked(apiClient.delete).mockRejectedValue(offline());
    const error = vi.spyOn(toast, 'error').mockReturnValue('');
    await remove();
    expect(error).toHaveBeenCalledOnce();
    expect(section('Fumigatsiya eslatmalari').textContent).toContain('01A777AA');
  });
});

it('grafik: fondagi eski davr javobi kech kelsa, tanlangan davr o‘chib ketmaydi', async () => {
  vi.useFakeTimers();
  try {
    live = {};
    await render();
    const answers: ((value: unknown) => void)[] = [];
    vi.mocked(apiClient.get).mockImplementation((url: string, config?: { params?: unknown }) => (
      url === '/dashboard/charts' && (config?.params as { period?: string } | undefined)?.period === 'monthly'
        ? new Promise((done) => { answers.push(done); })
        : Promise.resolve({ data: url === '/dashboard/charts' ? { ...(data[url] as object), period: 'weekly' } : data[url] })
    ));
    await act(async () => { live!['task:updated'](); vi.advanceTimersByTime(2000); });
    expect(answers).toHaveLength(1);
    const box = section('Yangi ishlar');
    await click(button(box, 'Hafta'));
    await act(async () => answers[0]({ data: data['/dashboard/charts'] }));
    expect(box.querySelector('[role="status"]')).toBeNull();
    expect(box.querySelector('canvas')).not.toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

describe('vazifalar (eslatmalar)', () => {
  it('begona vazifada tahrirlash va o‘chirish tugmasi yo‘q, o‘zinikida bor', async () => {
    role = 'DEKLARANT';
    data['/dashboard-notes'] = [note(1), note(2, { createdBy: { id: 9, name: 'Boshqa' } })];
    await render();
    const rows = section("Qilinishi kerak bo'lgan ishlar").querySelectorAll('li');
    expect(rows[0].querySelector('[aria-label^="O\'chirish"]')).not.toBeNull();
    expect(rows[1].querySelector('[aria-label^="O\'chirish"], [aria-label^="O\'zgartirish"]')).toBeNull();
  });

  it('belgilanganda ro‘yxat o‘rniga aylanma chiqmaydi (joyingiz yo‘qolmaydi)', async () => {
    await render();
    vi.mocked(apiClient.get).mockReturnValue(new Promise(() => {}));
    const box = section("Qilinishi kerak bo'lgan ishlar");
    await click(button(box, /Bajarildi deb belgilash/));
    expect(box.querySelector('[role="status"]')).toBeNull();
    expect(box.textContent).toContain('Vazifa 1');
  });

  it('arxiv tez ochib-yopilsa, kech kelgan arxiv javobi faol ro‘yxatni bosib ketmaydi', async () => {
    await render();
    const box = section("Qilinishi kerak bo'lgan ishlar");
    let answer = (_: unknown) => {};
    vi.mocked(apiClient.get).mockImplementation((url: string) => (url.endsWith('/archive') ? new Promise((done) => { answer = done; }) : Promise.resolve({ data: data[url] })));
    await click(button(box, 'Arxiv'));
    await click(button(box, 'Faollar'));
    await act(async () => answer({ data: [] }));
    expect(box.textContent).toContain('Vazifa 1');
    expect(box.querySelector('[role="status"]')).toBeNull();
  });

  it('tahrirlashdan Escape bilan chiqiladi', async () => {
    await render();
    const box = section("Qilinishi kerak bo'lgan ishlar");
    await click(button(box, /^O'zgartirish/));
    const input = box.querySelector<HTMLInputElement>('li input')!;
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(box.querySelector('li input')).toBeNull();
    expect(apiClient.put).not.toHaveBeenCalled();
  });
});

describe('shoshilinch ish birinchi', () => {
  const titles = () => [...section('Tugallanmagan ishlar').querySelectorAll('button p.font-bold')].map((p) => p.textContent);

  it('salomlashuvdagi «Kechikkan» bosilsa, ro‘yxatda faqat kechikkanlar qoladi va fokus o‘sha yerga o‘tadi', async () => {
    await render();
    expect(titles()).toEqual(['Eski-1', 'Eski-2', 'Yangi-1']);
    await click(button(document, /Kechikkan.*2|2.*Kechikkan/));
    expect(titles()).toEqual(['Eski-1', 'Eski-2']);
    expect(document.activeElement).toBe(section('Tugallanmagan ishlar'));
    await click(button(section('Tugallanmagan ishlar'), /^Yangi/));
    expect(titles()).toEqual(['Yangi-1']);
  });

  it('uzun ro‘yxat bo‘lib-bo‘lib ochiladi, ichida alohida aylanmaydi', async () => {
    data['/dashboard/unfinished-tasks'] = { tasks: Array.from({ length: 30 }, (_, i) => task(i + 1, `Ish ${i}`, 5)), total: 30, overdue: 30, oldest: null };
    await render();
    const box = section('Tugallanmagan ishlar');
    const before = titles().length;
    expect(before).toBeLessThan(15);
    await click(button(box, /ko'rsatish/));
    expect(titles().length).toBeGreaterThan(before);
    expect(box.querySelector('[class*="overflow-y-auto"]')).toBeNull();
  });

  it('telefonda bu ro‘yxat salomlashuvdan keyin darrov keladi, kompyuterda uchta blokdan keyin', async () => {
    const order = () => [...document.querySelectorAll('section')].map((s) => s.getAttribute('aria-label'));
    mobile = true;
    await render();
    expect(order().filter((name) => name === 'Tugallanmagan ishlar')).toHaveLength(1);
    expect(order().indexOf('Tugallanmagan ishlar')).toBeLessThan(order().indexOf('Fumigatsiya eslatmalari'));
    await act(async () => root.unmount()); host.remove();
    mobile = false;
    await render();
    expect(order().indexOf('Tugallanmagan ishlar')).toBeGreaterThan(order().indexOf("Qilinishi kerak bo'lgan ishlar"));
  });

  it('salomlashuv yo‘q rejani bor deb aytmaydi', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 8, 0), toFake: ['Date'] });
    await render();
    vi.useRealTimers();
    expect(document.body.textContent).toContain('Xayrli tong');
    expect(document.body.textContent).not.toContain('reja');
  });
});

describe('o‘qilishi va ekran o‘quvchi', () => {
  it('har bir diagramma matn bilan tasvirlangan, bezak mini-grafiklar yashirin', async () => {
    await render();
    const canvases = [...document.querySelectorAll('canvas')];
    expect(canvases.length).toBeGreaterThan(6);
    expect(canvases.filter((c) => c.getAttribute('aria-hidden') !== 'true' && !/\d/.test(c.getAttribute('aria-label') ?? ''))).toEqual([]);
    const heatmap = section('Umumiy faollik').querySelector('[role="slider"]')!;
    expect(heatmap.getAttribute('aria-valuetext')).toContain('18');
  });

  it('nomsiz tugma yoki maydon yo‘q', async () => {
    data['/tasks/errors/unrated'] = [taskError(1)]; data['/tasks/errors/pending-delete'] = [taskError(2)];
    await render();
    expect(unnamedControls(document.body)).toEqual([]);
  });

  it('diagramma ustidagi raqam o‘z rangi ustida o‘qiladi (4.5:1)', async () => {
    await render();
    const luminance = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const { STAGE_COLORS, CLIENT_COLORS, OTHER_COLOR, chartTheme } = await import('../components/dashboard/chartSetup');
    for (const color of [...STAGE_COLORS, ...CLIENT_COLORS, OTHER_COLOR]) expect(contrast(readableOn(color), color), color).toBeGreaterThanOrEqual(4.5);
    expect(contrast(chartTheme(false).axis, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(chartTheme(true).axis, '#1e1e1e')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(chartTheme(true).legend, '#1e1e1e')).toBeGreaterThanOrEqual(4.5);
    expect(charts.line.options.scales.y.ticks.color).toBe(chartTheme(false).axis);
    expect(charts.line.options.plugins.legend.labels.color).toBe(chartTheme(false).legend);
    expect(charts.bar.options.plugins.datalabels.color({ dataset: charts.bar.data.datasets[0] })).toBe(readableOn(STAGE_COLORS[0]));
  });

  it('reyting: avval 5 kishi, qolgani tugma bilan; doimiy miltillash yo‘q', async () => {
    await render();
    const box = section('Peshqadamlar');
    expect(box.textContent).not.toContain('Xodim6');
    expect(box.innerHTML).not.toMatch(/infinite|overflow-y-auto/);
    await click(button(box, /Hammasi/));
    expect(box.textContent).toContain('Xodim7');
  });

  it('salomlashuvdagi raqamlar bosiladi: «Bugun kelgan» invoyslarga olib boradi', async () => {
    await render();
    await click(button(document, /Bugun kelgan/));
    expect(path()).toBe('/invoices');
  });
});
