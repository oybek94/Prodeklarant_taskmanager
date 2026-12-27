import { Icon } from '@iconify/react';
import { validateEditedValue } from './useCargoImport';
import type { CargoPreviewRow } from './useCargoImport';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';

interface CargoImportModalProps {
  text: string;
  setText: (v: string) => void;
  loading: boolean;
  rows: CargoPreviewRow[];
  selectedKeys: Set<string>;
  toggleKey: (key: string) => void;
  toggleAll: (checked: boolean) => void;
  /** Qo'lda tahrirlangan qiymatlar (qator kaliti → matn) */
  edits: Record<string, string>;
  editValue: (key: string, value: string) => void;
  revertValue: (key: string) => void;
  /** Belgilangan qatorlardan birida noto'g'ri qiymat bor — qo'llash bloklanadi */
  hasInvalidEdits: boolean;
  analyze: () => void;
  applyCargo: () => void;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full mt-1 px-2 py-1 border rounded-lg text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 transition-all';

/** Qator qiymatini tahrirlash maydoni — turi qatorga qarab (son, sana, valyuta, ko'p qatorli matn) */
function RowValueInput({
  row,
  value,
  errorId,
  onChange,
}: {
  row: CargoPreviewRow;
  value: string;
  /** Qiymat noto'g'ri bo'lsa — sababi yozilgan elementning id si */
  errorId?: string;
  onChange: (value: string) => void;
}) {
  const className = `${INPUT_CLASS} ${
    errorId
      ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
      : 'border-gray-200 focus:ring-indigo-500/20 focus:border-indigo-500'
  }`;

  const a11y = { 'aria-label': row.label, 'aria-invalid': errorId ? true : undefined, 'aria-describedby': errorId };

  if (row.input === 'multiline') {
    return (
      <textarea
        {...a11y}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={Math.min(Math.max(value.split('\n').length, 2), 6)}
        className={`${className} leading-snug resize-y`}
      />
    );
  }
  if (row.input === 'currency') {
    return (
      <select {...a11y} value={value} onChange={(e) => onChange(e.target.value)} className={className}>
        <option value="USD">USD</option>
        <option value="UZS">UZS</option>
      </select>
    );
  }
  return (
    <input
      {...a11y}
      type={row.input === 'date' ? 'date' : 'text'}
      inputMode={row.input === 'number' ? 'decimal' : undefined}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    />
  );
}

const PLACEHOLDER = `Mijoz yuborgan matnni shu yerga qo'ying, masalan:

Номер инвойса: PIN-98
Номер ТС: 40906MCA/405284BA
Год урожая: 2026
...`;

/**
 * "Matndan to'ldirish" modali — mijozning Telegram xabarini AI orqali tahlil qilib,
 * invoys maydonlariga moslashtirilgan ko'rinishda taqdim etadi.
 *
 * Ikki bosqich: (1) matn kiritish, (2) "maydon ← qiymat" ro'yxatini tasdiqlash.
 */
export function CargoImportModal({
  text,
  setText,
  loading,
  rows,
  selectedKeys,
  toggleKey,
  toggleAll,
  edits,
  editValue,
  revertValue,
  hasInvalidEdits,
  analyze,
  applyCargo,
  onClose,
}: CargoImportModalProps) {
  const hasPreview = rows.length > 0;
  const allSelected = hasPreview && rows.every((r) => selectedKeys.has(r.key));

  return (
    <Modal
      title="Matndan to'ldirish"
      subtitle={hasPreview
        ? "Matnni sun'iy intellekt o'qidi. Har bir qiymatni tekshiring, xatosini shu yerda tuzatish mumkin."
        : "Matnni sun'iy intellekt o'qiydi va maydonlarga ajratadi. Qo'llashdan oldin natijani tekshirasiz."}
      icon="solar:document-add-bold-duotone"
      size="lg"
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>Bekor qilish</Button>
          {!hasPreview ? (
            <Button type="button" onClick={analyze} isLoading={loading} disabled={loading || !text.trim()}>
              {loading ? 'Tahlil qilinmoqda...' : 'Tahlil qilish'}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={applyCargo}
              disabled={selectedKeys.size === 0 || hasInvalidEdits}
              title={hasInvalidEdits ? 'Qizil belgilangan qiymatlarni tuzating' : undefined}
            >
              Qo&apos;llash ({selectedKeys.size})
            </Button>
          )}
        </>
      }
    >
      {!hasPreview ? (
        <>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Mijoz yuborgan matn"
          placeholder={PLACEHOLDER}
          rows={14}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
        />
        <p className="mt-2 mb-0 text-xs text-gray-600">Отправитель, Изготовитель va Клиент qatorlari e&apos;tiborga olinmaydi.</p>
        </>
      ) : (
        <div className="space-y-2">
          <label className="flex items-center gap-2 pb-2 border-b border-gray-100 cursor-pointer">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={(e) => toggleAll(e.target.checked)}
              className="w-4 h-4 accent-indigo-600"
            />
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Barchasi ({rows.length})
            </span>
          </label>

          {rows.map((row) => {
            const checked = selectedKeys.has(row.key);
            const edited = row.key in edits;
            const value = edited ? edits[row.key] : row.newValue;
            const error = edited && checked ? validateEditedValue(row, value) : null;
            return (
              <div
                key={row.key}
                className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all ${
                  checked ? 'bg-indigo-50/50 border-indigo-200' : 'bg-white border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleKey(row.key)}
                  aria-label={row.label}
                  className="w-4 h-4 mt-0.5 accent-indigo-600 shrink-0 cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleKey(row.key)}
                      className="text-xs font-medium text-gray-500 leading-tight text-left cursor-pointer"
                    >
                      {row.label}
                    </button>
                    {edited && (
                      <>
                        <span className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">
                          tahrirlandi
                        </span>
                        <button
                          type="button"
                          onClick={() => revertValue(row.key)}
                          title={`Asl qiymatga qaytarish: ${row.newValue}`}
                          className="ml-auto text-gray-400 hover:text-indigo-600 transition-colors"
                        >
                          <Icon icon="solar:undo-left-round-bold-duotone" className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                  {row.clear ? (
                    <div className="text-sm leading-snug mt-0.5 text-rose-600 italic">
                      Matnda bo&apos;sh — maydon tozalanadi
                    </div>
                  ) : (
                    <RowValueInput
                      row={row}
                      value={value}
                      errorId={error !== null ? `cargo-${row.key}-error` : undefined}
                      onChange={(next) => editValue(row.key, next)}
                    />
                  )}
                  {error && <div id={`cargo-${row.key}-error`} className="text-[11px] text-rose-600 mt-0.5">{error}</div>}
                  {row.currentValue && row.currentValue !== value && (
                    <div className="text-[11px] text-amber-600 mt-0.5 break-words">
                      {row.clear
                        ? `O'chiriladigan eski qiymat: ${row.currentValue}`
                        : `Hozirgi qiymat almashtiriladi: ${row.currentValue}`}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
