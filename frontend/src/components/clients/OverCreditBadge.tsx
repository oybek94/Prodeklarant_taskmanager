import { Icon } from '@iconify/react';

/** Faqat belgi: limitdan oshgan mijozga ish ochish to'xtatilmaydi */
export default function OverCreditBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FDECEA] px-2 py-0.5 text-xs font-semibold text-[#8F1D13] dark:bg-red-900/40 dark:text-red-200">
      <Icon icon="solar:danger-triangle-bold-duotone" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Nasiya limitidan oshgan
    </span>
  );
}
