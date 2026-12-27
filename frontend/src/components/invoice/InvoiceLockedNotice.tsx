import { Icon } from '@iconify/react';

interface InvoiceLockedNoticeProps {
  /** Berilsa: sertifikat olingani sababli yopiq, xatolik qo'shilsa ochiladi. Berilmasa: tahrirlash huquqi yo'q. */
  onReportError?: () => void;
}

/** Invoys nega o'zgartirilmayotganini va uni qanday ochishni aytadigan bitta qator */
export function InvoiceLockedNotice({ onReportError }: InvoiceLockedNoticeProps) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-600">
      <span className="flex min-w-0 items-center gap-1.5">
        <Icon icon="solar:lock-keyhole-minimalistic-bold-duotone" className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
        {onReportError
          ? "Sertifikat olingani uchun invoys yopiq. O'zgartirish uchun avval xatolikni yozing."
          : "Invoysni faqat ko'rish mumkin: tahrirlash huquqi yo'q."}
      </span>
      {onReportError && (
        <button
          type="button"
          onClick={onReportError}
          className="inline-flex min-h-8 items-center rounded-lg border border-gray-200 bg-white px-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          Xatolik qo&apos;shish
        </button>
      )}
    </div>
  );
}
