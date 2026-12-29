import React from 'react';
import type { ViewTab, FssFilePrefix } from './types';
import { Icon } from '@iconify/react';
import { MenuButton } from '../common/MenuButton';
import { InvoiceTabs } from './InvoiceTabs';
import type { TaskStageSummary } from './hooks/useInvoiceStages';

interface InvoiceToolbarProps {
  /** Task hozir qaysi bosqichda turgani — `null` bo'lsa chip chiqmaydi */
  stageSummary: TaskStageSummary | null;
  invoysStageReady: boolean;
  markingReady: boolean;
  taskId: string | undefined;
  /** Saqlanmagan o'zgarish bo'lsa avval saqlaydi, keyin «Invoys» bosqichini yopadi */
  onMarkReady: () => void;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  viewTab: ViewTab;
  setViewTab: (tab: ViewTab) => void;
  templatesDisabled: boolean;
  task: any;
  form: any;
  navigate: (to: any, options?: any) => void;
  // Download/generation functions
  generateSmrExcel: () => void;
  generateCmrDoc: () => void;
  generateOriginInfoDoc: () => void;
  generatePowerOfAttorneyDoc: () => void;
  generateTirExcel: () => void;
  generateST1GoodsExcel: () => void;
  generateCommodityEkExcel: () => void;
  generateInvoiceExcel: () => void;
  generatePdf: (withStamp: boolean) => void;
  generatePdfEn: () => void;
  openFssRegionSelector: () => void;
  openFssRegionPicker: (type: FssFilePrefix) => void;
  onOpenTaskModal: () => void;
  onOpenCargoImport: () => void;
  onOpenPdfFontSizes: () => void;
  canEditEffective: boolean;
  /** Shartnoma yoki mijoz eslatmasi mavjudmi */
  hasReminder: boolean;
  /** Eslatma paneli hozir ochiqmi */
  reminderOpen: boolean;
  /** Eslatmani ko'rsatish/yashirish, eslatma bo'lmasa — qo'shish */
  onToggleReminder: () => void;
  /** Shartnoma tanlanmagan bo'lsa tugma umuman chiqmaydi */
  reminderAvailable: boolean;
}

/**
 * Panel uslublari bitta joyda saqlanadi.
 *
 * Ilgari har bir tugma o'z rangida edi (emerald, sky, amber, indigo, kulrang) va
 * bu ranglar HECH QANDAY ma'no tashimasdi — nega TIR-SMR yashil, Invoys esa
 * moviy ekani tushunarsiz edi. Endi rang faqat ma'no tashiydigan ikki joyda:
 * bosqich holati (`Tayyor` chipi / `Tayyor qilish` tugmasi) va bitta asosiy
 * amal (`Jarayonlar`). Qolgan hammasi neytral.
 */
const ACTION_BTN =
  'inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';

const PRIMARY_BTN =
  'inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40';

const READY_BTN =
  'inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40';

const ENGLISH_PDF_LABEL = {
  invoice: 'Inglizcha invoys (AI)',
  spec: 'Inglizcha spetsifikatsiya (AI)',
  packing: 'Inglizcha upakovochniy list (AI)',
};

/** Tugma guruhlarini ajratuvchi ingichka chiziq */
const Sep: React.FC = () => (
  <span className="mx-0.5 hidden h-5 w-px bg-gray-200 sm:block" aria-hidden="true" />
);

export const InvoiceToolbar: React.FC<InvoiceToolbarProps> = React.memo(({
  stageSummary,
  invoysStageReady,
  markingReady,
  taskId,
  onMarkReady,
  dirty,
  saving,
  onSave,
  viewTab,
  setViewTab,
  templatesDisabled,
  task,
  form,
  navigate,
  generateSmrExcel,
  generateCmrDoc,
  generateOriginInfoDoc,
  generatePowerOfAttorneyDoc,
  generateTirExcel,
  generateST1GoodsExcel,
  generateCommodityEkExcel,
  generateInvoiceExcel,
  generatePdf,
  generatePdfEn,
  openFssRegionSelector,
  openFssRegionPicker,
  onOpenTaskModal,
  onOpenCargoImport,
  onOpenPdfFontSizes,
  canEditEffective,
  hasReminder,
  reminderOpen,
  onToggleReminder,
  reminderAvailable,
}) => {
  const invoiceNumber = form?.invoiceNumber ? String(form.invoiceNumber).trim() : '';

  // Faqat "invoice" tabida ma'noga ega bo'lgan blankalar
  const isInvoiceTab = viewTab === 'invoice';

  // ST-1 / Ichki / Tashqi va Deklaratsiya faqat tuman tanlangan yoki filialning
  // o'z tumani (Sozlamalar > Filial va hududlarda belgilangan) bo'lganda ma'noga ega
  const hasBranchDefaultRegion = Boolean(task?.branch?.defaultRegionCode);
  const hasRegionSelected = Boolean(form.fssRegionInternalCode) || Boolean(form.fssRegionName);
  const hasRegionContext = hasBranchDefaultRegion || hasRegionSelected;

  return (
    <div className="mb-4">
      {/* Hujjat nomi + amallar */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700"
          title="Orqaga"
          aria-label="Orqaga"
        >
          <Icon icon="solar:arrow-left-linear" className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 items-baseline gap-1.5">
          <h1 className="truncate text-base font-semibold tracking-tight text-gray-900 sm:text-lg">
            Invoys
          </h1>
          {invoiceNumber && (
            <span className="truncate text-base font-semibold tabular-nums text-gray-400 sm:text-lg">
              №{invoiceNumber}
            </span>
          )}
        </div>

        {/* Task hozir qaysi bosqichda turgani — TAYYOR bo'lmagan birinchi
            bosqich nomi (mas. "Sertifikat olib chiqish"). Ilgari bu yerda
            "Tayyor" so'zi qattiq yozilgan edi va u faqat "Invoys" bosqichiga
            tegishli bo'lgani uchun deyarli har doim bir xil chiqardi. */}
        {stageSummary && (
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
              stageSummary.done ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
            }`}
            title={stageSummary.done ? 'Barcha bosqichlar tayyor' : 'Vazifa shu bosqichda turibdi'}
          >
            <Icon
              icon={stageSummary.done ? 'solar:check-circle-linear' : 'solar:clock-circle-linear'}
              className="h-3.5 w-3.5"
              aria-hidden="true"
            />
            {stageSummary.label}
          </span>
        )}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
          {/* Matndan to'ldirish — faqat invoys "Tayyor" bo'lgunicha: keyin
              maydonlarni AI bilan qayta yozishning ma'nosi yo'q */}
          {!invoysStageReady && (
            <button
              type="button"
              onClick={onOpenCargoImport}
              disabled={!canEditEffective}
              className={ACTION_BTN}
              title="Mijozning matnli xabaridan invoys maydonlarini avtomatik to'ldirish"
            >
              <Icon icon="solar:document-add-linear" className="h-4 w-4" />
              <span className="hidden sm:inline">Matndan to&apos;ldirish</span>
            </button>
          )}

          {/* TIR-SMR */}
          {invoysStageReady && isInvoiceTab && (
            <MenuButton
              label="TIR-SMR"
              icon="solar:tram-linear"
              title="TIR yoki SMR (CMR) blankasini yuklab olish"
              disabled={templatesDisabled}
              className={ACTION_BTN}
              items={[
                { label: 'SMR (CMR) — Excel', icon: 'solar:table-linear', onSelect: generateSmrExcel },
                { label: 'SMR (CMR) — Word', icon: 'solar:document-text-linear', onSelect: generateCmrDoc },
                { label: 'TIR — Excel', icon: 'solar:routing-linear', onSelect: generateTirExcel, separated: true },
              ]}
            />
          )}

          {/* Tuman */}
          {invoysStageReady && isInvoiceTab && (
            <button
              type="button"
              onClick={openFssRegionSelector}
              disabled={templatesDisabled}
              className={ACTION_BTN}
              title="Tuman tanlashni o'zgartirish"
            >
              <Icon icon="solar:map-point-linear" className="h-4 w-4" />
              Tuman
            </button>
          )}

          {/* Sertifikatlar */}
          {invoysStageReady && isInvoiceTab && hasRegionContext && (
            <MenuButton
              label="Sertifikatlar"
              icon="solar:diploma-linear"
              title="Sertifikatlar va blankalarni yuklab olish"
              disabled={templatesDisabled}
              className={ACTION_BTN}
              items={[
                { label: 'Tashqi', icon: 'solar:shield-check-linear', onSelect: () => openFssRegionPicker('Tashqi') },
                { label: 'ST-1 tovarlar', icon: 'solar:box-linear', title: "ST-1 dasturiga tovarlarni import qilish uchun ro'yxat", onSelect: generateST1GoodsExcel },
                { label: 'Kelib chiqish xati', icon: 'solar:letter-linear', title: 'Информация о происхождении товара (ПКМ № 994) — PDF', onSelect: generateOriginInfoDoc },
                { label: 'Ishonchnoma (haydovchi)', icon: 'solar:user-id-linear', title: 'Haydovchiga ishonchnoma (firma blankasida, imzo va muhr bilan) — PDF', onSelect: generatePowerOfAttorneyDoc },
              ]}
            />
          )}

          {/* Invoys yuklab olish */}
          {invoysStageReady && (
            <MenuButton
              label="Invoys"
              icon="solar:file-download-linear"
              title="Invoysni Excel yoki PDF formatida yuklab olish"
              disabled={templatesDisabled}
              className={ACTION_BTN}
              items={[
                { label: 'Invoys Excel', icon: 'solar:table-linear', onSelect: generateInvoiceExcel },
                { label: 'Pechatsiz PDF', icon: 'solar:file-text-linear', onSelect: () => generatePdf(false) },
                { label: 'Pechatli PDF', icon: 'solar:verified-check-linear', onSelect: () => generatePdf(true) },
                // Prays-list rasmga aylantirilib chiziladi (html2canvas) — inglizcha varianti yo'q
                ...(viewTab === 'pricelist' ? [] : [{
                  label: ENGLISH_PDF_LABEL[viewTab],
                  icon: 'solar:translation-linear',
                  title: "Matnni sun'iy intellekt tarjima qiladi: yuborishdan oldin tekshiring",
                  onSelect: generatePdfEn,
                  separated: true,
                }]),
              ]}
            />
          )}

          {/* Deklaratsiya */}
          {invoysStageReady && isInvoiceTab && hasRegionContext && (
            <button
              type="button"
              onClick={generateCommodityEkExcel}
              disabled={templatesDisabled}
              className={ACTION_BTN}
              title="Deklaratsiya (CommodityEk) shabloniga invoys ma'lumotlarini yozib Excel yuklab olish"
            >
              <Icon icon="solar:document-text-linear" className="h-4 w-4" />
              Deklaratsiya
            </button>
          )}

          {/* PDF shrift o'lchamlari — `Invoys ▾` menyusiga qo'yilmagan: u faqat
              invoys tayyor bo'lgandan keyin ko'rinadi, o'lchamni esa undan oldin
              ham belgilash kerak bo'lishi mumkin. Narx ro'yxati tabining layouti
              boshqacha — u yerda bu sozlama ishlamaydi. */}
          {viewTab !== 'pricelist' && (
            <button
              type="button"
              onClick={onOpenPdfFontSizes}
              className={`${ACTION_BTN} px-2`}
              title="PDF bo'limlari uchun shrift o'lchamini tanlash"
              aria-label="PDF shrift o'lchamlari"
            >
              <Icon icon="solar:text-field-linear" className="h-4 w-4" />
            </button>
          )}

          {/* Eslatma — shartnoma bo'yicha eslatmani qo'shish yoki ko'rsatish.
              Faqat ikonka: shrift o'lchami tugmasi bilan bir guruhda turadi.
              Eslatma mavjud bo'lsa tugma amber rangda va burchagida nuqta
              turadi; panel 15 soniyadan keyin o'zi yashirinadi, shundan keyin
              uni faqat shu tugma qaytaradi. */}
          {reminderAvailable && (
            <button
              type="button"
              onClick={onToggleReminder}
              className={`${ACTION_BTN} relative px-2${
                hasReminder ? ' border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100' : ''
              }${hasReminder && reminderOpen ? ' ring-2 ring-amber-400/40' : ''}`}
              title={
                hasReminder
                  ? reminderOpen
                    ? 'Eslatmani yashirish'
                    : 'Eslatmani ko‘rsatish'
                  : 'Shartnoma uchun eslatma qo‘shish — u shu shartnomadagi barcha invoyslarda chiqadi'
              }
              aria-label={hasReminder ? 'Eslatma' : 'Eslatma qo‘shish'}
              aria-pressed={hasReminder ? reminderOpen : undefined}
            >
              <Icon
                icon={hasReminder ? 'solar:notes-bold-duotone' : 'solar:notes-minimalistic-linear'}
                className="h-4 w-4"
              />
              {hasReminder && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              )}
            </button>
          )}

          <Sep />

          {!invoysStageReady && (
            <button
              type="button"
              onClick={onMarkReady}
              disabled={markingReady || saving || !taskId}
              className={READY_BTN}
              title={!taskId ? 'Avval invoysni saqlang' : dirty ? "Invoysni saqlaydi va «Invoys» bosqichini yopadi" : "«Invoys» bosqichini yopadi"}
            >
              <Icon icon="solar:check-circle-linear" className="h-4 w-4" />
              {markingReady ? 'Jarayon...' : 'Tayyor'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenTaskModal}
            disabled={!taskId}
            className={PRIMARY_BTN}
            title="Vazifa jarayonlarini ko'rish va o'zgartirish"
          >
            <Icon icon="solar:layers-linear" className="h-4 w-4" />
            Jarayonlar
          </button>
        </div>
      </div>

      <InvoiceTabs
        viewTab={viewTab}
        setViewTab={setViewTab}
        trailing={
          <div role="status" className="flex items-center gap-1 text-sm text-gray-600">
            {dirty && (
              <>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                <span>
                  Saqlanmagan o&apos;zgarishlar
                  {invoysStageReady && templatesDisabled && <span className="max-sm:sr-only">, hujjatlar saqlangach ochiladi</span>}
                </span>
                <button
                  type="button"
                  onClick={onSave}
                  disabled={saving}
                  className="rounded-lg px-2 py-1.5 font-semibold text-indigo-600 transition-colors hover:bg-gray-100 disabled:opacity-60"
                >
                  {saving ? 'Saqlanmoqda…' : 'Saqlash'}
                </button>
              </>
            )}
          </div>
        }
      />
    </div>
  );
});
