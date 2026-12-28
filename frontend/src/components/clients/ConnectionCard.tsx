import type { ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { CARD, DANGER, MUTED, SECONDARY } from '../common/ui';

interface Props {
  title: string;
  icon: string;
  /** Hozirgi holat bir qatorda: ulanganmi yoki yo'qmi */
  status: ReactNode;
  /** O'ngdagi tugmalar */
  actions?: ReactNode;
  state: 'loading' | 'failed' | 'ready';
  onRetry: () => void;
  children?: ReactNode;
}

/** "Ulanishlar" bo'limidagi kartalarning yagona ramkasi. Yuklanmasa karta yo'qolmaydi, qayta urinish chiqadi. */
export default function ConnectionCard({ title, icon, status, actions, state, onRetry, children }: Props) {
  return (
    <section className={CARD} aria-busy={state === 'loading'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 flex items-center gap-2 text-[15px] font-bold">
            <Icon icon={icon} className="h-5 w-5 shrink-0 text-[#004E98] dark:text-[#A9CEF5]" aria-hidden="true" />
            {title}
          </h3>
          {state === 'failed'
            ? <p role="alert" className={`m-0 mt-1 text-sm ${DANGER}`}>Holatini bilib bo'lmadi. Internet aloqasini tekshiring.</p>
            : <p className={`m-0 mt-1 text-sm ${MUTED}`}>{state === 'loading' ? 'Yuklanmoqda…' : status}</p>}
        </div>
        {state === 'failed' && <button type="button" onClick={onRetry} className={SECONDARY}>Qayta urinish</button>}
        {state === 'ready' && actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {state === 'ready' && children}
    </section>
  );
}

/** Bir marta ko'rinadigan parol yoki kod */
export function SecretBox({ message, children }: { message: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-800 dark:bg-emerald-900/20">
      <p className="m-0 mb-2 font-medium text-emerald-800 dark:text-emerald-200">{message}</p>
      {children}
    </div>
  );
}
