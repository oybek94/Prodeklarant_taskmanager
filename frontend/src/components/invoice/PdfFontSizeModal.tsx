import { Icon } from '@iconify/react';
import {
  PDF_FONT_SECTIONS,
  PDF_FONT_MIN,
  PDF_FONT_MAX,
  type PdfFontSizes,
  type PdfSectionKey,
} from './pdf/pdfFontSizes';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface PdfFontSizeModalProps {
  pdfFontSizes: PdfFontSizes;
  setPdfFontSizes: (sizes: PdfFontSizes) => void;
  canEdit: boolean;
  onClose: () => void;
}

const SIZE_OPTIONS = Array.from(
  { length: PDF_FONT_MAX - PDF_FONT_MIN + 1 },
  (_, i) => PDF_FONT_MIN + i
);

/**
 * PDF bo'limlarining shrift o'lchamini tanlash.
 *
 * "Avto" — hozirgi xatti-harakat: shrift sahifadagi ma'lumot miqdoriga qarab
 * avtomatik tanlanadi. Aniq o'lcham tanlansa u QAT'IY bo'ladi va auto-fit unga
 * tegmaydi (qarang: `pdf/pdfFontSizes.ts`).
 */
export function PdfFontSizeModal({
  pdfFontSizes,
  setPdfFontSizes,
  canEdit,
  onClose,
}: PdfFontSizeModalProps) {
  const setSize = (key: PdfSectionKey, value: string) => {
    const next = { ...pdfFontSizes };
    if (value === '') delete next[key];
    else next[key] = Number(value);
    setPdfFontSizes(next);
  };

  const hasOverrides = Object.keys(pdfFontSizes).length > 0;

  return (
    <Modal
      title="PDF shrift o'lchamlari"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={() => setPdfFontSizes({})} disabled={!canEdit || !hasOverrides}>
            Hammasini avtoga qaytarish
          </Button>
          <Button type="button" onClick={onClose}>Yopish</Button>
        </>
      }
    >
      <p className="mt-0 mb-4 text-sm text-gray-600">
        &laquo;Avto&raquo; &mdash; shrift sahifadagi ma&apos;lumot miqdoriga qarab tanlanadi.
        Aniq o&apos;lcham tanlansa PDF&apos;da aynan shu o&apos;lcham ishlatiladi.
      </p>

      <div className="space-y-3">
        {PDF_FONT_SECTIONS.map((section) => (
          <div key={section.key} className="flex items-center justify-between gap-3">
            <label
              htmlFor={`pdf-font-${section.key}`}
              className="text-sm text-gray-700"
            >
              {section.label}
            </label>
            <select
              id={`pdf-font-${section.key}`}
              value={pdfFontSizes[section.key] ?? ''}
              onChange={(e) => setSize(section.key, e.target.value)}
              disabled={!canEdit}
              className="w-28 shrink-0 px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <option value="">Avto</option>
              {SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>{size} pt</option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {/* Jadvalda kenglik FIZIK cheklov — ustunlar sig'masa shrift baribir
          kichrayadi (qarang: PdfItemsTable.fitTable). Foydalanuvchi 12pt
          tanlab, PDF'da 8pt ko'rganda buni tushunishi kerak. */}
      {pdfFontSizes.itemsTable !== undefined && (
        <p className="mt-4 flex items-start gap-1.5 text-xs text-amber-700">
          <Icon icon="solar:info-circle-linear" className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Jadval uchun tanlangan o&apos;lcham ustunlar kengligiga sig&apos;masa
            avtomatik kichrayadi.
          </span>
        </p>
      )}

      {canEdit && (
        <p className="mt-4 mb-0 text-xs text-gray-600">
          Tanlangan o&apos;lchamlar invoys bilan birga saqlanadi: Ctrl+S yoki sahifadagi &laquo;Saqlash&raquo;.
        </p>
      )}
    </Modal>
  );
}
