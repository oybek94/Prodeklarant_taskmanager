// @vitest-environment jsdom
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import toast from 'react-hot-toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import apiClient from '../../lib/api';
import { setConfirmHandler, type ConfirmRequest } from '../../lib/confirmAction';
import { unnamedControls } from '../../test-controls';
import { CreateInvoiceModal } from '../invoices/CreateInvoiceModal';
import BXMModal from '../tasks/BxmModal';
import DocumentUploadModal from '../tasks/DocumentUploadModal';
import DriverCodeCard from '../tasks/DriverCodeCard';
import EditTaskModal from '../tasks/EditTaskModal';
import ErrorModal from '../tasks/ErrorModal';
import PreviewModal from '../tasks/PreviewModal';
import SendEmailModal from '../tasks/SendEmailModal';
import type { TaskDetail } from '../tasks/types';
import { AddFieldModal } from './AddFieldModal';
import { CargoImportModal } from './CargoImportModal';
import { FssRegionModal } from './FssRegionModal';
import { PdfFontSizeModal } from './PdfFontSizeModal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

let root: Root;
let host: HTMLDivElement;
let asked: ConfirmRequest[];
let answer: boolean;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host);
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  asked = []; answer = false;
  setConfirmHandler(async (request) => { asked.push(request); return answer; });
  vi.mocked(apiClient.get).mockReset().mockResolvedValue({ data: [] });
  vi.mocked(apiClient.patch).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(apiClient.delete).mockReset().mockResolvedValue({ data: {} });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setConfirmHandler(null); vi.restoreAllMocks(); });

const render = (node: React.ReactNode) => act(async () => root.render(node));
const noop = () => {};
const text = (el: Element | undefined) => el?.textContent?.trim();
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => text(b) === label || b.getAttribute('aria-label') === label)!;
const click = (label: string) => act(async () => { button(label).click(); });
const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });

const task = {
  id: 7, title: 'Vazifa', client: { id: 2, name: 'Mijoz' }, branch: { id: 1, name: 'Toshkent' }, stages: [],
  errors: [{ id: 4, taskId: 7, stageName: 'ST', amount: 5, workerId: 3, comment: '', date: '2026-12-27', createdAt: '2026-12-27', createdById: 1 }],
} as unknown as TaskDetail;
const region = (id: number, name: string) => ({ id, name, internalCode: `I${id}`, externalCode: `E${id}` });

const cargo = h(CargoImportModal, {
  text: '', setText: noop, loading: false, rows: [], selectedKeys: new Set<string>(), toggleKey: noop, toggleAll: noop, edits: {}, editValue: noop, revertValue: noop,
  hasInvalidEdits: false, analyze: noop, applyCargo: noop, onClose: noop,
});
const regions = h(FssRegionModal, {
  regionCodes: [region(1, 'Zangiota'), region(2, 'Quva')] as never, regionCodesLoading: false, regionSearch: '', setRegionSearch: noop, currentRegionName: 'Quva', currentRegionInternalCode: 'I2',
  onSelect: noop, onClose: noop, onReload: noop,
});
const fonts = h(PdfFontSizeModal, { pdfFontSizes: {}, setPdfFontSizes: noop, canEdit: true, onClose: noop });
const addField = h(AddFieldModal, { newFieldLabel: 'x', setNewFieldLabel: noop, onClose: noop, onAdd: noop });
const bxm = (bxmUzs: number | null) => h(BXMModal, { show: true, bxmMultiplier: '1.5', setBxmMultiplier: noop, afterHoursDeclaration: false, setAfterHoursDeclaration: noop, bxmUzs, onConfirm: noop, onClose: noop });
const email = h(SendEmailModal, {
  show: true, selectedTask: task, sendEmailForm: { subject: '', body: '', recipients: '', cc: '', bcc: '' }, setSendEmailForm: noop, sendingEmail: false, sendEmailError: null, setSendEmailError: noop,
  taskDocuments: [], onClose: noop, onSubmit: noop,
});
const edit = h(EditTaskModal, {
  show: true, editForm: { title: 'x', clientId: '2', branchId: '1', comments: '', hasPsr: false, afterHoursPayer: 'CLIENT', driverPhone: '', contractId: '' }, setEditForm: noop, clients: [], branches: [],
  hasInvoice: false, initialClientId: '2', onClose: noop, onSubmit: noop,
});
const upload = (uploading: boolean) => h(DocumentUploadModal, {
  show: true, uploadFiles: [new File(['x'], 'a.pdf')], setUploadFiles: noop, documentNames: [''], setDocumentNames: noop, documentDescriptions: [''], setDocumentDescriptions: noop,
  selectedStageForReminder: null, setSelectedStageForReminder: noop, onClose: noop, onFileSelect: noop, onUpload: noop, uploading, uploadProgress: 10,
});
const preview = h(PreviewModal, { previewDocument: { url: 'blob:x', type: 'application/pdf', name: 'ST-1.pdf' }, onClose: noop });
const Errors = () => {
  const [form, setForm] = useState({ workerId: '3', stageName: 'ST', amount: '5', comment: '', date: '2026-12-27' });
  const [editing, setEditing] = useState<number | null>(null);
  return h(ErrorModal, {
    show: true, selectedTask: task, workers: [{ id: 3, name: 'Vali', role: 'DEKLARANT' }], user: { id: 1, role: 'ADMIN' }, errorForm: form, setErrorForm: setForm,
    editingErrorId: editing, setEditingErrorId: setEditing, onClose: noop, setSelectedTask: noop,
  });
};

describe('oynalar bir oila', () => {
  it.each([
    ["Matndan to'ldirish", cargo, 'Bekor qilish', 'Tahlil qilish'],
    ['Tumanni tanlang', regions, 'Qayta yuklash', 'Bekor qilish'],
    ["PDF shrift o'lchamlari", fonts, 'Hammasini avtoga qaytarish', 'Yopish'],
    ["Yangi maydon qo'shish", addField, 'Bekor qilish', "Qo'shish"],
    ["Deklaratsiya to'lovi", bxm(412000), 'Bekor qilish', 'Tasdiqlash'],
    ['Hujjatlarni email orqali yuborish', email, 'Bekor qilish', 'Yuborish (Ctrl+Enter)'],
    ['Vazifani tahrirlash', edit, 'Bekor qilish', 'Saqlash'],
    ['Hujjat yuklash', upload(false), 'Bekor qilish', 'Yuklash (1 fayl)'],
    ['ST-1.pdf', preview, 'Yopish', 'Yuklab olish'],
    ['Xatolar', h(Errors), 'Bekor qilish', 'Saqlash'],
  ])('%s: sarlavha, yopish belgisi, asosiy amal eng o‘ngda', async (title, node, secondary, primary) => {
    await render(node);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-label')).toBe(title);
    expect(dialog.querySelector('h2')!.textContent).toBe(title);
    const actions = [...dialog.querySelectorAll('button, a[download]')];
    expect(actions[0].getAttribute('aria-label')).toBe('Yopish');
    expect([text(actions.at(-2)), text(actions.at(-1))]).toEqual([secondary, primary]);
    expect(actions.at(-1)!.closest('.overflow-y-auto')).toBeNull();
    expect(unnamedControls()).toEqual([]);
  });
});

describe('oynalarning o‘zi', () => {
  it('tuman oynasi: kursor qidiruvda, hozirgi tuman belgilangan', async () => {
    await render(regions);
    expect(document.activeElement?.tagName).toBe('INPUT');
    const current = [...document.querySelectorAll('[aria-current="true"]')];
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain('Quva');
  });

  it("tuman oynasi: serverdan kelgan tartib saqlanadi va ro'yxat tepasidan ochiladi", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    await render(regions);
    const names = [...document.querySelectorAll('[role="dialog"] .divide-y button')].map((b) => text(b));
    expect(names).toEqual([expect.stringContaining('Zangiota'), expect.stringContaining('Quva')]);
    expect(scroll).not.toHaveBeenCalled();
  });

  it('xatoni baholash: baho bo‘sh, mukofot va jarima saqlashdan oldin yozib qo‘yilgan', async () => {
    await render(h(Errors));
    const rate = [...document.querySelectorAll('button')].find((b) => text(b)?.startsWith('Baholash'))!;
    await act(async () => rate.click());
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input[inputmode="numeric"]')!;
    expect(input.value).toBe('');
    expect(input.closest('form')!.querySelector<HTMLButtonElement>('[type="submit"]')!.disabled).toBe(true);
    expect(input.closest('form')!.textContent).toMatch(/5.000 so'm/);
    expect(input.closest('form')!.parentElement!.closest('form')).toBeNull();
  });

  it('yangi maydon oynasi: kursor maydonda', async () => {
    await render(addField);
    expect(document.activeElement?.tagName).toBe('INPUT');
  });

  it('PDF shrifti: invoysni saqlash kerakligi yozilgan', async () => {
    await render(fonts);
    expect(document.body.textContent).toContain('Ctrl+S');
  });

  it("«Matndan to'ldirish» AI ishlatishini va tekshirish kerakligini aytadi", async () => {
    await render(cargo);
    expect(document.body.textContent).toMatch(/sun'iy intellekt[\s\S]*tekshir/i);
  });

  it("BXM yuklanmasa eski summa ko'rsatilmaydi, sababi yozilgan", async () => {
    await render(bxm(400000));
    expect(document.querySelector('select')!.textContent).toMatch(/600.000/);
    await render(bxm(null));
    expect(document.querySelector('select')!.textContent).not.toMatch(/\d{3}.\d{3}/);
    expect(document.querySelector('[role="status"]')!.textContent).toContain('yuklanmadi');
  });

  it('fayl yuklanayotganda bekor qilib bo‘lmaydi', async () => {
    await render(upload(true));
    expect([button('Bekor qilish').disabled, button('Yopish').disabled]).toEqual([true, true]);
  });

  it("hujjatni ko'rish oynasidan asl nomi bilan yuklab olinadi", async () => {
    await render(preview);
    const link = document.querySelector<HTMLAnchorElement>('a[download]')!;
    expect([link.getAttribute('href'), link.download]).toEqual(['blob:x', 'ST-1.pdf']);
  });

  it("xatoni tahrirlash: forma buni aytadi, xabarda «qo'shildi» emas, «yangilandi»", async () => {
    const success = vi.spyOn(toast, 'success').mockReturnValue('');
    vi.mocked(apiClient.get).mockResolvedValue({ data: task });
    await render(h(Errors));
    expect(document.querySelector('h3')!.textContent).toBe('Yangi xato');
    await click('Xatoni tahrirlash');
    expect(document.querySelector('h3')!.textContent).toBe('Xatoni tahrirlash');
    await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(vi.mocked(apiClient.patch).mock.calls[0][0]).toBe('/tasks/7/errors/4');
    expect(success.mock.calls.map(([message]) => message)).toEqual(['Xato yozuvi yangilandi']);
  });

  it("haydovchi kodini o'chirish oldin so'raydi", async () => {
    vi.spyOn(toast, 'success').mockReturnValue('');
    vi.mocked(apiClient.get).mockResolvedValue({ data: { exists: true, code: 'AB12CD', status: 'ACTIVE', driverBound: true } });
    await render(h(DriverCodeCard, { taskId: 7 }));
    await click("O'chirish");
    expect(asked[0].message).toMatch(/haydovchi/i);
    expect(apiClient.delete).not.toHaveBeenCalled();
    answer = true;
    await click("O'chirish");
    expect(apiClient.delete).toHaveBeenCalledWith('/tasks/7/driver-code');
  });

  it("yangi invoys: mijoz tanlangan bo'lsa tasodifan yopilmaydi", async () => {
    const onClose = vi.fn();
    const create = (selectedClientId: string) => h(CreateInvoiceModal, {
      open: true, copySource: null, selectedClientId, setSelectedClientId: noop, selectedContractId: '', setSelectedContractId: noop, clients: [{ id: 2, name: 'Mijoz' }] as never, contracts: [],
      lists: { clients: 'ready', branches: 'ready', contracts: 'ready' }, onRetryList: noop, branches: [], createTaskForm: { branchId: '', hasPsr: false, driverPhone: '', comments: '' }, setCreateTaskForm: noop, creatingTask: false, onSubmit: noop, onClose, onOpenClientProfile: noop,
    });
    await render(create(''));
    await press('Escape');
    expect(onClose).toHaveBeenCalledTimes(1);
    await render(create('2'));
    await press('Escape');
    expect(asked).toHaveLength(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    answer = true;
    await press('Escape');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
