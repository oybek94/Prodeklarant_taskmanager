import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { twMerge } from 'tailwind-merge';

interface DashboardCardProps {
  title: string;
  /** Qaysi davr va nima sanalgani — raqam noto'g'ri tushunilmasligi uchun */
  subtitle?: ReactNode;
  /** Belgi (solar:*-bold-duotone) */
  icon: string;
  /** Sarlavha yonidagi son yoki tugma */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Dashboard bloklarining yagona ramkasi: bir xil burchak, sarlavha va belgi */
export function DashboardCard({ title, subtitle, icon, action, className, children }: DashboardCardProps) {
  return (
    <section
      aria-label={title}
      tabIndex={-1}
      className={twMerge('flex h-full min-w-0 flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 outline-none dark:border-white/10 dark:bg-gray-800 sm:p-5', className)}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
          <Icon icon={icon} className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="m-0 text-lg font-bold leading-tight tracking-tight text-gray-900 dark:text-white">{title}</h2>
          {subtitle && <p className="mb-0 mt-0.5 text-xs leading-snug text-gray-500 dark:text-gray-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Ma'lumot kelguncha: blok o'z balandligini saqlaydi, sahifa sakramaydi */
export function CardLoading({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Yuklanmoqda" className={twMerge('flex min-h-[200px] flex-1 animate-pulse flex-col justify-center gap-3', className)}>
      {['w-full', 'w-5/6', 'w-2/3'].map((width) => <div key={width} className={`h-6 rounded-lg bg-gray-100 dark:bg-gray-700 ${width}`} />)}
    </div>
  );
}

/** Yuklanmadi — "ma'lumot yo'q" bilan adashtirilmasin */
export function CardError({ onRetry, className }: { onRetry: () => void; className?: string }) {
  return (
    <div role="alert" className={twMerge('flex min-h-[160px] flex-1 flex-col items-center justify-center gap-2 text-center', className)}>
      <Icon icon="solar:danger-circle-bold-duotone" className="h-9 w-9 text-red-600 dark:text-red-400" aria-hidden="true" />
      <p className="m-0 text-sm font-semibold text-gray-800 dark:text-gray-200">Yuklab bo'lmadi</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-9 rounded-lg px-3 text-sm font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
      >
        Qayta urinish
      </button>
    </div>
  );
}

export function CardEmpty({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[160px] flex-1 flex-col items-center justify-center gap-2 text-center text-gray-500 dark:text-gray-400">
      <Icon icon={icon} className="h-9 w-9 opacity-50" aria-hidden="true" />
      <p className="m-0 text-sm font-medium">{children}</p>
    </div>
  );
}
