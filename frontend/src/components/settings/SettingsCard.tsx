import { useId, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { CARD, DANGER, MUTED, SECONDARY } from '../common/ui';
import type { Resource } from '../common/useResource';

interface Props<T> {
  title: string;
  hint?: ReactNode;
  /** Ma'lumot kelmaguncha chiqmaydi: bo'sh forma ochilib, bori ustidan yozilib ketmasin */
  action?: ReactNode;
  resource: Resource<T>;
  children: (data: T) => ReactNode;
}

/** Sozlamalar bo'limidagi bitta karta: sarlavha, amal, yuklanish va xato hamma joyda bir xil */
export function SettingsCard<T>({ title, hint, action, resource: { data, status, reload }, children }: Props<T>) {
  const id = useId();
  const loaded = status !== 'error' && data !== undefined;
  return (
    <section aria-labelledby={id} className={CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <h2 id={id} className="m-0 text-base font-bold">{title}</h2>
          {hint && <p className={`m-0 mt-0.5 text-sm ${MUTED}`}>{hint}</p>}
        </div>
        {loaded && action}
      </div>
      <div aria-busy={status === 'loading'} className={`mt-4 transition-opacity ${status === 'loading' && loaded ? 'opacity-60' : ''}`}>
        {loaded ? children(data) : status === 'error' ? (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <Icon icon="solar:danger-circle-bold-duotone" className={`h-6 w-6 shrink-0 ${DANGER}`} aria-hidden="true" />
            <p className="m-0 min-w-0 flex-1 text-sm">Ma'lumotni yuklab bo'lmadi. Internet aloqasini tekshiring.</p>
            <button type="button" onClick={reload} aria-label={`Qayta urinish: ${title}`} className={SECONDARY}>Qayta urinish</button>
          </div>
        ) : (
          <div role="status" aria-label="Yuklanmoqda" className="flex justify-center py-6"><Icon icon="solar:refresh-bold-duotone" className={`h-6 w-6 animate-spin ${MUTED}`} /></div>
        )}
      </div>
    </section>
  );
}
